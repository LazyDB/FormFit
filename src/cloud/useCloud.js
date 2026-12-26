import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {AppState, Linking} from 'react-native';
import {requireOptionalNativeModule} from 'expo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FS from 'expo-file-system/legacy';
import {openCloud} from './native';
const E = require('../engine');
const R = require('./records');
const S = require('./sync');
const P = require('./profiles');
const T = require('../connect/training');
const {errorKind:connectErrorKind} = require('../connect/api');

const ticketKey = Symbol.for('athlune.cloud.persistence');
const backupKey = (account,id) => `athlune.migration.v1.${account}.${id}`;

export function useLocalCloudBridge(store, setStore, restore, writer, ready, setSaveError) {
  const latest = useRef(null);
  const writes = useRef(Promise.resolve());
  const processed = useRef(null);
  useLayoutEffect(() => {
    if (!store || !ready) return;
    latest.current = store;
    const ticket = store[ticketKey];
    const save = writer.save(JSON.stringify(store));
    save.then(() => setSaveError('')).catch(error => setSaveError(String(error.message)));
    if (ticket && processed.current !== ticket) {
      processed.current = ticket;
      writer.flush().then(ticket.resolve,ticket.reject);
    }
  },[store,ready,writer,setSaveError]);
  const [bridge] = useState(() => ({
    read:() => latest.current,
    flush:writer.flush,
    write(fn) {
      const result = writes.current.then(() => new Promise((resolve,reject) => {
        if (!latest.current) return reject(new Error('Local storage unavailable'));
        const ticket = {resolve,reject};
        setStore(raw => {
          const before = restore(raw);
          // Keep the existing React transaction and snapshot writer as the sole local authority.
          try {
            return {...fn(before), [ticketKey]:ticket};
          } catch (error) {
            ticket.reject(error);
            return before;
          }
        });
      }));
      writes.current = result.catch(() => {});
      return result;
    },
  }));
  return bridge;
}

function friendly(error) {
  const code = error?.code;
  if (error?.status === 429 || ['over_email_send_rate_limit','over_request_rate_limit'].includes(code)) {
    return 'Too many requests. Wait before trying again.';
  }
  if (code === 'PGRST202') return 'This Supabase project needs the Athlune V3.0.1 migration.';
  if (code === 'athlune_schema_required') return 'Prepare the Athlune database on this development Supabase project before creating an account.';
  if (code === 'email_address_invalid') return 'Check that the email address is spelled correctly.';
  if (code === 'email_not_confirmed') return 'Verify your email before signing in.';
  if (code === 'athlune_confirmation_required') return 'This build requires email confirmation on its Supabase project.';
  if (code === 'athlune_signup_incomplete') return 'Supabase did not return a sign-up session or require email verification. Try signing in before registering again.';
  if (code === 'invalid_credentials') return 'Check your email and password.';
  if (code === 'weak_password') return 'The account service requires a stronger password. Check the requirements and try a different password.';
  if (code === 'user_already_exists') return 'Registration could not finish. You can sign in or reset your password.';
  return '';
}

async function allRows(api, valid, id) {
  let cursor = 0;
  const rows = [];
  while (valid()) {
    const page = await api.pull(id,cursor,100);
    rows.push(...page);
    if (page.length) cursor = page.at(-1).revision;
    if (page.length < 100) return {rows,cursor};
  }
  throw Error('Cloud session changed');
}

export function useCloud({store, bridge, ready}) {
  const [identity,setIdentity] = useState(null);
  const [startup,setStartup] = useState(true);
  const [pending,setPending] = useState(null);
  const [authPage,setAuthPage] = useState('welcome');
  const [authConfig,setAuthConfig] = useState(null);
  const [configurationAttempt,setConfigurationAttempt] = useState(0);
  const [unavailable,setUnavailable] = useState('');
  const [reset,setReset] = useState(false);
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState('');
  const [syncing,setSyncing] = useState(false);
  const [syncError,setSyncError] = useState('');
  const [deleting,setDeleting] = useState(false);
  const [foreground,setForeground] = useState(AppState.currentState == null || AppState.currentState === 'active');
  const [connection,setConnection] = useState(null);
  const [photoAvailable,setPhotoAvailable] = useState(false);
  const clientRef = useRef(null);
  const sessionRef = useRef(null);
  const identityRef = useRef(null);
  const checkRef = useRef(null);
  const epoch = useRef(0);
  const action = useRef(false);
  const flight = useRef(null);
  const sessionGate = useRef(false);
  const retry = useRef({failures:0,timer:null});
  function accept(value, {offlineUser,until,freshSignup = false} = {}) {
    const user = value?.user?.email_confirmed_at ? value.user : offlineUser;
    const namespace = clientRef.current?.namespace;
    const scope = user && namespace ? `${namespace}/${user.id}` : null;
    const next = scope ? {id:user.id,email:user.email,scope,offline:!value,until,
      freshSignup:freshSignup || (identityRef.current?.scope === scope && identityRef.current.freshSignup)} : null;
    if (identityRef.current?.scope !== next?.scope || identityRef.current?.offline !== next?.offline) {
      epoch.current++;
      clearTimeout(retry.current.timer);
      retry.current.failures = 0;
      setSyncError('');
    }
    sessionRef.current = value || null;
    identityRef.current = next;
    setIdentity(previous => previous?.scope === next?.scope && previous?.offline === next?.offline &&
      previous?.until === next?.until && previous?.email === next?.email && previous?.freshSignup === next?.freshSignup ? previous : next);
  }
  function hold(value) {
    sessionGate.current = value;
    epoch.current++;
  }

  useEffect(() => {
    if (!ready) return;
    let mounted = true;
    setUnavailable('');
    let service;
    try {
      service = openCloud();
    } catch {
      setUnavailable('Athlune could not open secure account storage. Restart the app or try again.');
      setStartup(false);
      return;
    }
    if (service.unavailable) {
      setUnavailable(service.unavailable);
      setStartup(false);
      return;
    }
    clientRef.current = service;
    setAuthConfig({legal:service.legal,policy:service.policy});
    setPhotoAvailable(service.photoAvailable);
    let connected = null;
    let checkNumber = 0;
    async function checkAccess() {
      const number = ++checkNumber;
      const generation = epoch.current;
      const state = await service.authorize({
        offline:connected === false,
        upgrade:id=>Object.values(S.ledgers(bridge.read())).some(item=>item.accountId===id),
      }).catch(() => ({kind:'unavailable'}));
      if (!mounted || checkNumber !== number || generation !== epoch.current) return;
      setPending(state.pending || null);
      if (state.kind === 'recovery') {
        hold(true);
        setReset(true);
        accept(null);
      } else {
        setReset(false);
        if (state.kind === 'configuration') setUnavailable('This Supabase project needs the Athlune V3.0.1 migration.');
        else if (state.kind === 'confirmation-required') setUnavailable('This build requires email confirmation on its Supabase project.');
        else setUnavailable('');
        if (sessionGate.current) hold(false);
        accept(state.session,{offlineUser:state.kind === 'offline' ? state.user : null,until:state.until});
        if (state.kind === 'revoked' || state.kind === 'unavailable') {
          setAuthPage('login');
          setNotice(state.kind === 'revoked' ? 'Your session has ended. Sign in again.' :
            'Could not verify the session. Reconnect and try again.');
        }
      }
    }
    checkRef.current = checkAccess;
    let handling = false;
    async function handle(url) {
      if (!url?.startsWith(service.callbackRoot) || handling || action.current) return false;
      handling = true;
      action.current = true;
      hold(true);
      setBusy('email');
      try {
        const result = await service.callback(url);
        if (!mounted) return true;
        if (!result) throw new Error('Invalid email link');
        const recovery = result.purpose === 'recover';
        setPending(null);
        setReset(recovery);
        setNotice(recovery ? '' : 'Email verified.');
        if (recovery) accept(null);
        else accept(result.session);
        hold(recovery);
      } catch {
        if (mounted) {
          setNotice('This email link could not be verified. Request a fresh link on the device where you started.');
          await checkAccess();
        }
      } finally {
        handling = false;
        action.current = false;
        if (mounted) setBusy('');
      }
      return true;
    }
    const changes = service.listen((event) => {
      if (!mounted || handling || action.current) return;
      if (event === 'SIGNED_OUT') {
        hold(true);
        accept(null);
        setAuthPage('login');
        setNotice('Your session has ended. Sign in again.');
        void service.forgetAccess().catch(() => {});
      } else if (event === 'TOKEN_REFRESHED' && identityRef.current?.offline) {
        void Promise.resolve().then(() => checkAccess());
      }
    });
    const urls = Linking.addEventListener('url',event => {void handle(event.url);});
    const lifecycle = AppState.addEventListener('change',value => {
      setForeground(value === 'active');
      if (value !== 'active') clearTimeout(retry.current.timer);
      else if (!action.current && !connectedLoading) void checkAccess();
      void service.refresh(value === 'active').catch(() => {});
    });
    let network;
    let networkReady = Promise.resolve();
    let connectedLoading = true;
    if (requireOptionalNativeModule('ExpoNetwork')) {
      const Network = require('expo-network');
      const updateNetwork = state => {
        if (!mounted) return;
        const previous = connected;
        connected = state.isConnected !== false && state.isInternetReachable !== false;
        if (!connected) clearTimeout(retry.current.timer);
        setConnection(connected);
        if (!connectedLoading && previous !== connected && !action.current) void checkAccess();
      };
      network = Network.addNetworkStateListener(updateNetwork);
      networkReady = Network.getNetworkStateAsync().then(updateNetwork).catch(() => {});
    }
    void Promise.all([networkReady,Linking.getInitialURL().catch(() => null)])
      .then(async ([,url]) => {
        if (mounted && !await handle(url)) await checkAccess();
      }).finally(() => {
        connectedLoading = false;
        if (mounted) setStartup(false);
      });
    return () => {
      mounted = false;
      epoch.current++;
      clearTimeout(retry.current.timer);
      changes.unsubscribe();
      urls.remove();
      lifecycle.remove();
      network?.remove();
      void service.refresh(false).catch(() => {});
      clientRef.current = null;
      checkRef.current = null;
    };
  },[ready,configurationAttempt,bridge]);

  useEffect(() => {
    if (!identity?.until) return;
    const timer = setTimeout(() => {
      hold(true);
      accept(null);
      setAuthPage('login');
      setNotice('Reconnect to verify your session.');
    },Math.max(0,identity.until-Date.now()));
    return () => clearTimeout(timer);
  },[identity?.until]);

  const account = identity?.id;
  const selectedPerson = P.selectProfile(store,identity);
  const selection = (state,who) => {
    const person = P.selectProfile(state,who);
    if (!person) return null;
    const value = S.selected({...state,activeId:person.id},who.id,who.scope);
    return !value?.scope || value.scope === who.scope ? value : null;
  };
  const ledger = selection(store,identity);
  const user = ledger && store ? S.ownedUser(store,ledger) : null;
  const counts = useMemo(() => S.status(ledger,user),[ledger,user]);
  const holds = store?.cloud?.deletionHold;
  const down = !!account && !!(holds?.[identity.scope] ?? holds?.[account]);

  const sync = useCallback(async (manual = false) => {
    const service = clientRef.current;
    const token = sessionRef.current;
    const latest = bridge.read();
    const accountId = token?.user.id;
    const active = latest && accountId && selection(latest,identityRef.current);
    if (!service || !active || sessionGate.current || action.current || flight.current || (latest.cloud.deletionHold?.[identityRef.current.scope] ?? latest.cloud.deletionHold?.[accountId])) return;
    if (!manual && (!active.auto || !foreground || connection === false)) return;
    clearTimeout(retry.current.timer);
    const generation = epoch.current;
    const valid = () => epoch.current === generation && sessionRef.current?.user.id === accountId &&
      !sessionGate.current && selection(bridge.read(),identityRef.current)?.cloudId === active.cloudId;
    const job = {};
    flight.current = job;
    setSyncing(true);
    setSyncError('');
    try {
      const state = await service.session();
      if (!valid() || state.reset || state.session?.user.id !== accountId) return;
      const api = service.scoped(state.session.access_token);
      if (manual && Object.keys(active.failed).length) {
        await bridge.write(current => {
          const selected = selection(current,identityRef.current);
          return valid() && selected?.cloudId === active.cloudId ? S.put(current,{...selected,failed:{}}) : current;
        });
      }
      await S.createRunner({bridge,api,uuid:service.uuid,photoIO:api.photoIO,
        current:{valid,accountId,cloudId:active.cloudId,select:state=>selection(state,identityRef.current)}})();
      if (valid()) {
        const person = P.selectProfile(bridge.read(),identityRef.current);
        const acknowledged = [];
        for (const id of T.completionQueue(person)) {
          if (!valid()) break;
          const result = await api.training('complete',{id,fitness_profile:active.cloudId}).catch(()=>null);
          if (!result || ['rate_limited','training_unavailable'].includes(result.error)) break;
          if (result.ok || ['training_changed','training_closed','outside_session'].includes(result.error)) acknowledged.push(id);
        }
        if (acknowledged.length && valid()) await bridge.write(store=>{
          if (!valid()) return store;
          return {...store,users:store.users.map(record=>record.id===person.id ? {...record,
            trainingPending:Object.fromEntries(Object.entries(record.trainingPending||{}).filter(([id])=>!acknowledged.includes(id))),
          } : record)};
        });
      }
      retry.current.failures = 0;
    } catch (error) {
      if (!valid()) return;
      retry.current.failures++;
      if (error?.code === '42501' || error?.status === 401) {
        setSyncError('Cloud access is paused. Check account status or sign in again.');
      } else {
        setSyncError('Sync could not finish. Local changes are saved.');
        if (active.auto && foreground && connection !== false) {
          const delay = Math.min(180000, 3000 * 2 ** Math.min(6,retry.current.failures - 1));
          retry.current.timer = setTimeout(() => {if (valid()) void sync();},delay);
        }
      }
    } finally {
      if (flight.current === job) {
        flight.current = null;
        setSyncing(false);
      }
    }
  },[bridge,connection,foreground]);

  useEffect(() => {
    if (!ledger?.auto || !foreground || connection === false || identity?.offline !== false || reset || down) return;
    const id = setTimeout(() => {void sync();},1200);
    return () => clearTimeout(id);
  },[account,identity?.offline,ledger?.cloudId,ledger?.auto,ledger?.photos,foreground,connection,reset,down,sync]);

  useEffect(() => {
    if (!ledger?.auto || !foreground || connection === false || identity?.offline !== false || reset || down || syncing ||
        !counts.pending || retry.current.failures) return;
    const id = setTimeout(() => {void sync();},1200);
    return () => clearTimeout(id);
  },[account,identity?.offline,ledger?.cloudId,ledger?.auto,counts.pending,user,foreground,connection,reset,down,syncing,sync]);

  async function verifiedScope() {
    const service = clientRef.current;
    const value = sessionRef.current;
    const who = identityRef.current;
    const original = epoch.current;
    const valid = () => epoch.current === original && sessionRef.current?.user.id === value?.user.id &&
      !sessionGate.current;
    if (!service || !value || !valid()) throw new Error('Sign in again to manage cloud data.');
    if (!await service.verified(value.user.id) || !valid()) {
      if (valid()) void checkRef.current?.();
      throw new Error('Sign in again to manage cloud data.');
    }
    const state = await service.session();
    if (state.reset || !valid() || state.session?.user.id !== value.user.id) throw new Error('Cloud session changed');
    return {api:service.scoped(state.session.access_token),service,id:value.user.id,who,valid};
  }

  const socialRequest = useCallback(async (serviceName,name,params) => {
    const service = clientRef.current;
    const who = identityRef.current;
    const generation = epoch.current;
    const valid = () => who && !who.offline && !sessionGate.current && epoch.current === generation &&
      identityRef.current?.scope === who.scope;
    const expired = () => Object.assign(new Error('Connect session ended'),{code:'auth_expired'});
    if (who?.offline) throw Object.assign(new Error('Connect requires a connection'),{code:'connection_required'});
    try {
      if (!service || !valid()) throw expired();
      const state = await service.session();
      if (!valid() || state.reset || state.session?.user.id !== who.id) throw expired();
      const result = await service.scoped(state.session.access_token)[serviceName](name,params);
      if (!valid()) throw expired();
      return result;
    } catch (error) {
      if (valid() && connectErrorKind(error)==='auth_expired') void checkRef.current?.();
      throw error;
    }
  },[]);
  const connect = useCallback((name,params)=>socialRequest('connect',name,params),[socialRequest]);
  const training = useCallback((name,params)=>socialRequest('training',name,params),[socialRequest]);

  async function perform(name, task, failure) {
    if (action.current || !clientRef.current) return null;
    action.current = true;
    setBusy(name);
    setNotice('');
    try {
      return await task(clientRef.current);
    } catch (error) {
      setNotice(friendly(error) || failure);
      return null;
    } finally {
      action.current = false;
      setBusy('');
    }
  }
  function startAuth(name,email,password,acknowledged) {
    const trimmed = email.trim().toLowerCase();
    return perform(name,async service => {
      if (name === 'login') {
        const value = await service.login(trimmed,password);
        hold(false);
        setPending(null);
        accept(value);
        return true;
      }
      const result = await service.requestLink(name === 'register' ? 'confirm' : 'recover',trimmed,password,acknowledged);
      if (result.session) {
        hold(false);
        setPending(null);
        accept(result.session,{freshSignup:true});
        return true;
      }
      setPending(result.pending);
      setNotice(name === 'register' ? 'If registration can proceed, a verification link will arrive by email. Open it on this device.' :
        'If the account exists, a recovery link will arrive by email. Open it on this device.');
      return true;
    },'The request could not be completed. Check your connection and try again.');
  }
  const resetPassword = password => perform('reset',async service => {
    await service.reset(password);
    accept(null);
    hold(false);
    setReset(false);
    setAuthPage('login');
    setNotice('Password updated. Sign in with your new password.');
    return true;
  },'Password reset could not finish. Request a new recovery link if this one has expired.');

  const signOut = () => perform('logout',async service => {
    hold(true);
    accept(null);
    setAuthPage('login');
    setPending(null);
    setReset(false);
    await service.signOut();
    hold(false);
    setNotice('Signed out. Sign in to open your fitness records.');
    return true;
  },'Secure sign-out could not finish. Try again.');

  const resend = () => perform('resend',async service => {
    setPending(await service.resend());
    setNotice('If eligible, a fresh link will arrive by email.');
    return true;
  },'The email could not be sent. Wait a moment and try again.');
  const cancelPending = () => perform('cancel-email',async service => {
    await service.clearPending();
    setPending(null);
    return true;
  },'Could not clear the email request. Try again.');

  const list = () => perform('profiles',async () => {
    const {api,valid} = await verifiedScope();
    const profiles = await api.list();
    return valid() ? profiles : null;
  },'Cloud profiles could not be loaded. Check your account and connection.');

  const claimLocal = localId => perform('claim-profile',async () => {
    const {who,valid} = await verifiedScope();
    await bridge.write(current => valid() && P.legacyProfiles(current).some(person=>person.id===localId) ?
      P.assignProfile(current,who,localId) : current);
    const assigned = valid() && P.isOwned(bridge.read(),localId,who);
    if (assigned) setNotice('This profile is connected on this device. Cloud backup requires separate approval.');
    return assigned;
  },'Reconnect and verify your account before connecting this profile.');

  const link = localId => perform('migration',async () => {
    const {api,id,who,valid} = await verifiedScope();
    const latest = bridge.read();
    const person = latest?.users.find(profile => profile.id === localId);
    if (!person || !P.isOwned(latest,localId,who) || Object.values(S.ledgers(latest)).some(item => item.localId === localId)) {
      setNotice('This local profile already has a cloud connection. Select another local profile.');
      return false;
    }
    await bridge.flush();
    const key = backupKey(id,localId);
    const saved = await AsyncStorage.getItem(key);
    const snapshot = saved || JSON.stringify({version:1,profile:{...person,photos:[]},createdAt:Date.now()});
    if (!saved) await AsyncStorage.setItem(key,snapshot);
    if (await AsyncStorage.getItem(key) !== snapshot || JSON.parse(snapshot)?.profile?.id !== localId || !valid()) {
      throw Error('Local backup verification failed');
    }
    const cloud = await api.create(localId,person.profile.name.trim().slice(0,200));
    if (cloud.revision !== 0) {
      setNotice('A cloud copy of this profile already has records. Restore that copy as a separate local profile.');
      return false;
    }
    await bridge.write(current => valid() && current.users.some(value => value.id === localId) ?
      S.put(P.assignProfile(current,who,localId),S.initial(id,cloud.id,localId,{scope:who.scope,migration:{backup:key,
        localCount:Object.keys(R.project(person)).length,cloudCount:null,verified:false}})) : current);
    if (!valid()) return false;
    setNotice('Local backup verified. Sync will begin with the selected profile.');
    return true;
  },'Backup setup could not finish. Your local profile is still available.');

  const restore = cloud => perform('restore',async () => {
    const {api,id,who,valid} = await verifiedScope();
    const connections = S.ledgers(bridge.read());
    const existing = connections[S.bindingKey(id,cloud.id,who.scope)] || connections[S.bindingKey(id,cloud.id)];
    if (existing && P.isOwned(bridge.read(),existing.localId,who)) {
      await bridge.write(current => valid() ? P.assignProfile(current,who,existing.localId) : current);
      return true;
    }
    const remote = await allRows(api,valid,cloud.id);
    const summary = await api.summary(cloud.id);
    if (!valid() || summary.revision !== remote.cursor || summary.active !== remote.rows.filter(row => !row.deleted).length) throw Error('Cloud copy changed');
    if (!remote.rows.some(row => row.kind === 'profile' && !row.deleted)) throw Error('Cloud profile is empty');
    const origin = cloud.origin_key;
    const current = bridge.read();
    const localId = typeof origin === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(origin) &&
      !current.users.some(person => person.id === origin) ? origin : E.uid();
    const restored = S.mergeRemote(S.initial(id,cloud.id,localId,{scope:who.scope,cursor:remote.cursor}),R.emptyUser(localId),remote.rows,{},true);
    await bridge.write(current => valid() ? S.put(P.addProfile(current,who,restored.user),restored.ledger) : current);
    return valid();
  },'The cloud profile could not be verified. Try again once the first device finishes syncing.');

  const finishSetup = (draft,profile) => perform('finish-onboarding',async () => {
    const {api,service,id,who,valid} = await verifiedScope();
    const user = {...E.makeUser(profile),id:draft.origin};
    const records = Object.values(R.project(user)).sort(R.sortRows);
    const prepared = await api.saveDraft(draft.origin,draft.revision,2,R.payload('profile',profile));
    if (!valid()) return false;
    await bridge.write(current => valid() ? P.editAccount(current,who,{draft:{origin:prepared.origin_key,
      revision:prepared.revision,step:2,answers:prepared.answers}}) : current);
    const changes = records.map(row => ({...row,operation_id:service.uuid(),base_revision:0}));
    if (!valid()) return false;
    const cloud = await api.finishDraft(draft.origin,prepared.revision,profile.name.slice(0,200),changes);
    const remote = await allRows(api,valid,cloud.id);
    const summary = await api.summary(cloud.id);
    if (!valid() || summary.revision !== remote.cursor || summary.active !== remote.rows.filter(row=>!row.deleted).length ||
        !remote.rows.some(row=>row.kind==='profile'&&!row.deleted)) throw new Error('Completed profile could not be verified');
    const stub = {...R.emptyUser(draft.origin),skills:user.skills};
    const data = S.mergeRemote(S.initial(id,cloud.id,draft.origin,{scope:who.scope,cursor:remote.cursor}),stub,remote.rows,{},true);
    await bridge.write(current => valid() ? S.put(P.addProfile(current,who,data.user,
      {draft:null,healthStep:draft.origin}),data.ledger) : current);
    return valid();
  },'The plan could not be verified in the cloud. Your answers are saved. Retry profile lookup or create the plan again.');

  const recoverBackup = () => perform('backup',async () => {
    const who = identityRef.current;
    const active = selection(bridge.read(),who);
    if (!active?.migration?.backup) return false;
    const saved = JSON.parse(await AsyncStorage.getItem(active.migration.backup));
    if (saved?.version !== 1 || saved.profile?.id !== active.localId) throw Error('Invalid local backup');
    await bridge.write(current => who === identityRef.current ? P.addProfile(current,who,{...saved.profile,id:E.uid(),healthMovement:undefined}) : current);
    setNotice('A separate local profile was restored from the migration backup.');
    return true;
  },'The local migration backup could not be read.');

  const change = patch => bridge.write(current => {
    const token = sessionRef.current;
    const active = current && token && selection(current,identityRef.current);
    return active && !flight.current && !sessionGate.current ? S.put(current,{...active,...patch}) : current;
  });

  const resolve = (key,choice) => perform('conflict',async () => {
    if (flight.current) return false;
    const {api,id,valid} = await verifiedScope();
    const current = selection(bridge.read(),identityRef.current);
    if (!current?.conflicts[key]) return false;
    const row = current.known[key];
    const uri = row?.kind === 'photo' && !row.deleted && choice === 'cloud' ?
      await api.photoIO.download(current,row.record_id) : null;
    await bridge.write(store => {
      const active = selection(store,identityRef.current);
      if (!valid() || active?.cloudId !== current.cloudId) return store;
      const result = S.resolve(active,S.ownedUser(store,active),key,choice,uri);
      return S.put(store,result.ledger,result.user);
    });
    return true;
  },'The conflict could not be resolved. Your current local record is still available.');

  const exportData = () => perform('export',async () => {
    const {api,valid} = await verifiedScope();
    const profiles = [];
    for (const cloud of await api.list()) {
      const {rows,cursor} = await allRows(api,valid,cloud.id);
      const {revision,active} = await api.summary(cloud.id);
      const records = rows.filter(row => !row.deleted);
      if (revision !== cursor || active !== records.length) throw Error('Cloud records changed');
      profiles.push({id:cloud.id,label:cloud.label,records:records.map(({kind,record_id,parent_id,payload}) =>
        ({kind,record_id,parent_id,payload}))});
    }
    let social;
    let sharedTraining;
    try {
      social = (await api.connect('export'))?.connect;
    } catch (error) {
      if (error.code !== 'PGRST202') throw error;
    }
    try {
      sharedTraining = (await api.training('export'))?.training;
    } catch (error) {
      if (error.code !== 'PGRST202') throw error;
    }
    if (!valid() || !FS.cacheDirectory || !requireOptionalNativeModule('ExpoSharing')) throw Error('Export is unavailable');
    const Sharing = require('expo-sharing');
    const uri = `${FS.cacheDirectory}athlune-account-${Date.now()}.json`;
    await FS.writeAsStringAsync(uri,JSON.stringify({format:'athlune-account-v1',exportedAt:new Date().toISOString(),profiles,
      ...(social && {connect:social}),...(sharedTraining && {sharedTraining})}));
    try {
      if (!valid()) return false;
      await Sharing.shareAsync(uri,{mimeType:'application/json',dialogTitle:'Export Athlune cloud data'});
      return true;
    } finally {
      await FS.deleteAsync(uri,{idempotent:true}).catch(() => {});
    }
  },'The verified export could not be shared. Check your connection and try again.');

  async function setHold(scope,value) {
    await bridge.write(current => ({...current,cloud:{...current.cloud,
      deletionHold:{...current.cloud?.deletionHold,[scope]:value}}}));
  }
  const deleteAccount = password => perform('delete',async service => {
    const {api,id,who} = await verifiedScope();
    setDeleting(true);
    epoch.current++;
    clearTimeout(retry.current.timer);
    try {
      await setHold(who.scope,true);
      await api.deleteAccount(password);
      await bridge.write(current => {
        const who = identityRef.current;
        const saved = P.accountProfiles(current,who).reduce((value,person) =>
          P.assignProfile(value,who,person.id),current);
        return S.detach(saved,id,who.scope);
      });
      try {await service.signOut();} catch {hold(true);}
      accept(null);
      setNotice('Your cloud account was deleted. Local profiles and photos remain on this device.');
      return true;
    } catch (error) {
      const state = await api.account().catch(() => undefined);
      if (state === null || state?.deleting === false) await setHold(who.scope,false);
      setNotice(state?.deleting ? 'Cloud deletion is in progress. Sync is paused. Enter your password to retry deletion.' :
        state === undefined ? 'Deletion status could not be confirmed. Sync is paused until the cloud account can be checked.' :
        error?.code === 'athlune_deletion_unavailable' ? 'Account deletion is unavailable on this cloud project.' :
        'Cloud deletion did not start. Check your password and try again.');
      return false;
    } finally {
      setDeleting(false);
    }
  },'Account deletion could not start. Verify your session and try again.');

  const refreshStatus = () => perform('status',async () => {
    const {api,who,valid} = await verifiedScope();
    const state = await api.account();
    if (valid()) await setHold(who.scope,!!state?.deleting);
    return true;
  },'Account status could not be confirmed.');

  const used = ledger ? Object.values(ledger.known).reduce((bytes,row) =>
    row.kind === 'photo' && !row.deleted ? bytes + (row.payload.bytes || 0) : bytes,0) : 0;

  return {identity,selectedPerson,startup,authConfig,authPage,pending,resend,cancelPending,
    retryAuth:() => unavailable ? (setStartup(true),setConfigurationAttempt(x=>x+1)) : checkRef.current?.(),
    currentAccount:() => identityRef.current, secureScope:verifiedScope,
    ledger, counts, reset, unavailable, notice, busy, syncing, syncError, deleting:deleting||down,
    used, photoAvailable, connection, connect, training, startAuth, resetPassword, signOut, list, claimLocal, link, restore, recoverBackup, finishSetup,
    change, resolve, exportData, deleteAccount, refreshStatus, sync};
}
