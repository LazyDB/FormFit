import {Image, Platform} from 'react-native';
import {isRunningInExpoGo,requireOptionalNativeModule} from 'expo';
import * as FS from 'expo-file-system/legacy';
import {File} from 'expo-file-system';
import Constants from 'expo-constants';
const {AUTH_ROOT, AUTH_DEV_ROOT, PENDING, configFor, callbackFor, secureStorage} = require('./authProtocol');

const {authTransient, offlineGrant, verifiedUser, RESEND_WAIT, passwordPolicy, legalConfig, registrationReceipt,
  isDevelopmentProject, emailAuthMode} = require('./access');

const RECOVERY = 'athlune.password-reset.v1';
const PHOTO_LIMIT = 4194304;

function check(response) {
  if (response.error) throw response.error;
  return response.data;
}

async function boundedFetch(input, init) {
  const controller = new AbortController();
  const external = init?.signal;
  const cancel = () => controller.abort();
  if (external?.aborted) cancel();
  external?.addEventListener('abort',cancel);
  const timer = setTimeout(cancel, 18000);
  try {
    return await fetch(input, {...init, signal:controller.signal});
  } finally {
    clearTimeout(timer);
    external?.removeEventListener('abort',cancel);
  }
}

function enablePkce(Crypto) {
  if (!globalThis.TextEncoder) {
    globalThis.TextEncoder = class {
      encode(value) {
        const bytes = unescape(encodeURIComponent(value));
        return Uint8Array.from(bytes, character => character.charCodeAt(0));
      }
    };
  }
  const api = globalThis.crypto ?? (globalThis.crypto = {});
  if (!api.getRandomValues) api.getRandomValues = values => Crypto.getRandomValues(values);
  if (!api.subtle) {
    api.subtle = {digest:(algorithm, data) => {
      if (algorithm !== 'SHA-256') return Promise.reject(new Error('Unsupported digest'));
      return Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data);
    }};
  }
  if (!globalThis.btoa) {
    globalThis.btoa = value => {
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
      let encoded = '';
      for (let index = 0; index < value.length; index += 3) {
        const a = value.charCodeAt(index);
        const b = value.charCodeAt(index+1) || 0;
        const c = value.charCodeAt(index+2) || 0;
        if ((a | b | c) > 255) throw new TypeError('Expected binary string');
        encoded += alphabet[a >> 2] + alphabet[((a & 3) << 4) | (b >> 4)];
        encoded += index+1 < value.length ? alphabet[((b & 15) << 2) | (c >> 6)] : '=';
        encoded += index+2 < value.length ? alphabet[c & 63] : '=';
      }
      return encoded;
    };
  }
  if (!api.getRandomValues || !api.subtle?.digest) throw new Error('Secure cloud auth unavailable');
}

export function openCloud() {
  const flags = Constants.expoConfig?.extra?.athluneCloud;
  const config = configFor(flags?.url, flags?.publishableKey);
  if (!config) return {unavailable:'Athlune needs a valid Supabase configuration to sign in.'};
  if (Platform.OS === 'web' || isRunningInExpoGo() || !requireOptionalNativeModule('ExpoSecureStore') || !requireOptionalNativeModule('ExpoCrypto')) {
    return {unavailable:'Cloud accounts require an Athlune build with native secure storage.'};
  }

  require('react-native-url-polyfill/auto');
  const SecureStore = require('expo-secure-store');
  const Crypto = require('expo-crypto');
  const {createClient} = require('@supabase/supabase-js');
  enablePkce(Crypto);
  const namespace = config.url.slice('https://'.length).toLowerCase();
  const sessionKey = `athlune-supabase-session.${namespace}`;
  const accessKey = `athlune.device-access.v1.${namespace}`;
  let authGeneration = 0;
  const pendingKey = `${PENDING}.${namespace}`;
  const recoveryKey = `${RECOVERY}.${namespace}`;
  const options = {keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
  const storage = secureStorage({
    get:key => SecureStore.getItemAsync(key,options),
    set:(key,value) => SecureStore.setItemAsync(key,value,options),
    remove:key => SecureStore.deleteItemAsync(key,options),
  }, Crypto.randomUUID);
  const client = createClient(config.url,config.key,{
    global:{fetch:boundedFetch},
    auth:{storageKey:sessionKey, storage, persistSession:true, autoRefreshToken:true,
      detectSessionInUrl:false, flowType:'pkce'},
  });
  const photoAvailable = !!requireOptionalNativeModule('ExpoImageManipulator');
  const callbackRoot = Constants.expoConfig?.android?.package === 'com.formfit.fitness.dev' ? AUTH_DEV_ROOT : AUTH_ROOT;

  async function readState(key) {
    const value = await storage.getItem(key);
    return value ? JSON.parse(value) : null;
  }
  async function setState(key, value) {
    if (value) await storage.setItem(key,JSON.stringify(value));
    else await storage.removeItem(key);
  }
  async function pendingLink() {
    const pending = await readState(pendingKey);
    return pending?.expires > Date.now() ? pending : null;
  }
  // Bind bundle-provided document URLs to the authenticated manifest's backend.
  const bundleBackend = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const build = {backend:config.url,bundleBackend,development:__DEV__,packageName:Constants.expoConfig?.android?.package};
  const developmentProject = isDevelopmentProject(build);
  const legal = legalConfig({
    ...build,
    privacy:process.env.EXPO_PUBLIC_ATHLUNE_PRIVACY_URL,
    terms:process.env.EXPO_PUBLIC_ATHLUNE_TERMS_URL,
    deletion:process.env.EXPO_PUBLIC_ATHLUNE_ACCOUNT_DELETION_URL,
    privacyVersion:process.env.EXPO_PUBLIC_ATHLUNE_PRIVACY_VERSION,
    termsVersion:process.env.EXPO_PUBLIC_ATHLUNE_TERMS_VERSION,
  });
  const matchingBackend = bundleBackend?.replace(/\/$/,'')===config.url;
  const policy = matchingBackend ? passwordPolicy(process.env.EXPO_PUBLIC_ATHLUNE_PASSWORD_MIN_LENGTH,
    process.env.EXPO_PUBLIC_ATHLUNE_PASSWORD_REQUIREMENTS) : passwordPolicy();

  async function authMode() {
    const response = await boundedFetch(config.url+'/auth/v1/settings',{headers:{apikey:config.key},redirect:'error'});
    if (!response.ok) throw Object.assign(Error('Account settings are unavailable'),{status:response.status});
    return emailAuthMode(await response.json(),developmentProject);
  }

  async function activeSession(value, email, mode) {
    const generation = authGeneration;
    const user = verifiedUser(value);
    if (!user || user.email?.toLowerCase() !== email || !value.access_token || !value.refresh_token ||
        !await scoped(value.access_token).sessionActive() || !await recognise(value,generation,mode)) {
      throw new Error('Account session ended');
    }
    return value;
  }

  async function requestLink(purpose, email, password, acknowledged) {
    const now = Date.now();
    const data = purpose === 'confirm' ? registrationReceipt(legal,acknowledged,now) : undefined;
    const mode = purpose === 'confirm' ? await authMode() : null;
    if (purpose === 'confirm' && !mode) throw Object.assign(Error('Email confirmation required'),{code:'athlune_confirmation_required'});
    if (purpose === 'confirm' && developmentProject) {
      // Missing schema is distinct from the expected denial of anonymous receipt reads.
      const {error} = await client.from('athlune_legal_acceptances').select('owner_id').limit(0);
      if (error?.code === 'PGRST205') throw Object.assign(Error('Development account schema missing'),{code:'athlune_schema_required'});
    }
    const pending = {purpose,email,expires:now+(purpose==='confirm' ? 86400000 : 3600000),resendAt:now+RESEND_WAIT};
    if (purpose === 'confirm') await forgetAccess();
    await setState(pendingKey,mode === 'development' ? null : pending);
    try {
      const redirect = callbackRoot + purpose;
      if (purpose === 'confirm') {
        // Supabase only supports immediate sign-up with the implicit flow. Keep
        // this client in memory and adopt its real tokens in secure storage.
        const signup = mode === 'development' ? createClient(config.url,config.key,{
          global:{fetch:boundedFetch},
          auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'implicit'},
        }) : client;
        const {session:value,user} = check(await signup.auth.signUp({email,password,options:{emailRedirectTo:redirect,data}}));
        if (value) {
          if (!developmentProject) throw Object.assign(Error('Email confirmation required'),{code:'athlune_confirmation_required'});
          if (!value.access_token || !value.refresh_token || value.user?.email?.toLowerCase() !== email) throw Error('Invalid sign-up session');
          const stored = signup === client ? value : check(await client.auth.setSession({
            access_token:value.access_token,refresh_token:value.refresh_token,
          })).session;
          await activeSession(stored,email,'development');
          await setState(pendingKey,null);
          return {session:stored};
        }
        if (!user?.id || (mode === 'development' && await authMode() !== 'confirmation')) {
          throw Object.assign(Error('Sign-up did not return a session or require an email link'),{code:'athlune_signup_incomplete'});
        }
        if (mode === 'development') {
          // If the provider was switched to confirmation while signing up,
          // replace the implicit link with one this app can open via PKCE.
          await setState(pendingKey,pending);
          check(await client.auth.resend({type:'signup',email,options:{emailRedirectTo:redirect}}));
        }
      } else {
        check(await client.auth.resetPasswordForEmail(email,{redirectTo:redirect}));
      }
      return {pending};
    } catch (error) {
      if (purpose === 'confirm') await signOut();
      else await setState(pendingKey,null);
      throw error;
    }
  }
  async function resend() {
    const pending = await pendingLink();
    const now = Date.now();
    if (!pending || pending.resendAt > now) throw new Error('Email request is not ready');
    if (pending.purpose === 'confirm') {
      check(await client.auth.resend({type:'signup',email:pending.email,options:{emailRedirectTo:callbackRoot+'confirm'}}));
    } else {
      check(await client.auth.resetPasswordForEmail(pending.email,{redirectTo:callbackRoot+'recover'}));
    }
    const next = {...pending,expires:now+(pending.purpose==='confirm'?86400000:3600000),resendAt:now+RESEND_WAIT};
    await setState(pendingKey,next);
    return next;
  }
  async function callback(url) {
    const pending = await readState(pendingKey);
    const link = callbackFor(url,pending,Date.now(),callbackRoot);
    if (!link) return null;
    if (link.invalid) throw new Error('Invalid email link');
    const before = check(await client.auth.getSession()).session;
    if (before) throw new Error('Sign out before opening an email link');
    // Close the account gate before the SDK emits a sign-in event for the recovery session.
    if (link.purpose === 'recover') await forgetAccess();
    if (link.purpose === 'recover') await setState(recoveryKey,{phase:'exchanging',expires:pending.expires});
    try {
      const data = check(await client.auth.exchangeCodeForSession(link.code));
      const isRecovery = data.redirectType === 'recovery';
      if (data.session.user.email?.toLowerCase() !== pending.email || !data.session.user.email_confirmed_at ||
          isRecovery !== (link.purpose === 'recover')) {
        await client.auth.signOut({scope:'local'});
        throw new Error('Email link did not match');
      }
      if (!isRecovery) {
        if (!await scoped(data.session.access_token).sessionActive()) throw new Error('Account session ended');
        await recognise(data.session);
      }
      if (isRecovery) await setState(recoveryKey,{phase:'reset',accountId:data.user.id,expires:pending.expires});
      await setState(pendingKey,null);
      return {session:data.session,purpose:link.purpose};
    } catch (error) {
      if (link.purpose === 'recover') {
        await client.auth.signOut({scope:'local'}).catch(() => {});
        await setState(recoveryKey,null);
      }
      throw error;
    }
  }
  async function session() {
    const {session:value} = check(await client.auth.getSession());
    const recovery = await readState(recoveryKey);
    if (!recovery) return {session:value, reset:false};
    if (recovery.phase === 'reset' && recovery.accountId === value?.user.id && recovery.expires > Date.now()) {
      return {session:value, reset:true};
    }
    if (value) await client.auth.signOut({scope:'local'});
    await setState(recoveryKey,null);
    return {session:null, reset:false};
  }
  async function forgetAccess() {
    authGeneration++;
    await setState(accessKey,{blocked:true});
  }
  async function recognise(value, generation = authGeneration, mode) {
    const user = verifiedUser(value);
    if (!user || generation !== authGeneration) return false;
    await setState(accessKey,{id:user.id,checkedAt:Date.now(),development:mode==='development'});
    return generation === authGeneration;
  }
  async function authorize({offline = false, upgrade = () => false} = {}) {
    const generation = authGeneration;
    const [grant,recovery,cached,pending] = await Promise.all([
      readState(accessKey),readState(recoveryKey),readState(sessionKey),pendingLink(),
    ]);
    const signedOut = {kind:'signed-out',pending};
    if (generation !== authGeneration) return signedOut;
    if (recovery) {
      if (recovery.phase === 'reset' && recovery.accountId === cached?.user?.id && recovery.expires > Date.now()) {
        return {kind:'recovery'};
      }
      await signOut();
      return signedOut;
    }
    if (grant?.blocked || grant?.development && !developmentProject || !verifiedUser(cached)) return signedOut;
    function local() {
      const proof = offlineGrant(cached,grant,Date.now(),upgrade(cached.user.id),developmentProject);
      if (!proof || generation !== authGeneration) return {kind:'unavailable',pending};
      return {kind:'offline',user:proof.user,until:proof.until};
    }
    if (offline) return local();
    try {
      const value = (await session()).session;
      if (generation !== authGeneration) return signedOut;
      if (!verifiedUser(value)) {
        await forgetAccess();
        return {kind:'revoked'};
      }
      const {user} = check(await client.auth.getUser(value.access_token));
      if (!user?.email_confirmed_at || user.id !== value.user.id ||
          (grant && grant.id !== user.id) || !await scoped(value.access_token).sessionActive()) {
        await forgetAccess();
        return {kind:'revoked'};
      }
      const mode = await authMode();
      if (!mode) {
        if (generation !== authGeneration) return signedOut;
        await forgetAccess();
        return {kind:'confirmation-required'};
      }
      if (!await recognise(value,generation,grant?.development ? 'development' : mode)) return signedOut;
      return {kind:'verified',session:value,user};
    } catch (error) {
      if (generation !== authGeneration) return signedOut;
      if (authTransient(error)) return local();
      if (error?.code === 'PGRST202') return {kind:'configuration',pending};
      if (error?.status === 401 || error?.status === 403 ||
          ['session_not_found','refresh_token_not_found','refresh_token_already_used','user_not_found','bad_jwt','user_banned'].includes(error?.code) ||
          error?.name === 'AuthSessionMissingError') {
        await forgetAccess();
        return {kind:'revoked'};
      }
      return {kind:'unavailable',pending};
    }
  }
  async function signOut() {
    const invalidate = forgetAccess();
    try {
      await invalidate;
      await Promise.all([setState(pendingKey,null),setState(recoveryKey,null)]);
    } finally {
      // Local sign-out removes the SDK session even when its revocation request cannot reach Auth.
      await client.auth.signOut({scope:'local'}).catch(() => {});
      if (await storage.getItem(sessionKey)) await storage.removeItem(sessionKey);
    }
  }

  function scoped(token) {
    const remote = createClient(config.url,config.key,{global:{fetch:boundedFetch},accessToken:async () => token});
    const bucket = remote.storage.from('athlune-progress');
    const path = async (ledger,id) => `${ledger.accountId}/${ledger.cloudId}/${await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,id)}.jpg`;
    async function social(name,action,params) {
      const result = await remote.rpc(name,{action,params});
      if (result.error) throw Object.assign(result.error,{status:result.status});
      return result.data;
    }
    return {
      sessionActive:async () => check(await remote.rpc('athlune_session_active')),
      account:async () => check(await remote.from('athlune_accounts').select('deleting').maybeSingle()),
      async list() {
        const profiles = [];
        for (let offset = 0; ; offset += 100) {
          const rows = check(await remote.from('athlune_profiles').select('id,label,revision,origin_key')
            .order('created_at').order('id').range(offset,offset+99));
          profiles.push(...rows);
          if (rows.length < 100) return profiles;
        }
      },
      draft:async () => check(await remote.from('athlune_onboarding')
        .select('origin_key,step,answers,revision,completed_profile').maybeSingle()),
      saveDraft:async (origin,expected,next_step,draft) => check(await remote.rpc('athlune_save_onboarding',
        {origin,expected,next_step,draft})),
      finishDraft:async (origin,expected,title,changes) => check(await remote.rpc('athlune_finish_onboarding',
        {origin,expected,title,changes})),
      create:async (origin, title) => check(await remote.rpc('athlune_create_profile',{origin,title})),
      pull:async (target, after_revision, page_size) => check(await remote.rpc('athlune_pull',{target,after_revision,page_size})),
      push:async (target, changes) => check(await remote.rpc('athlune_push',{target,changes})),
      connect:(action,params = {}) => social('athlune_connect',action,params),
      training:(action,params = {}) => social('athlune_training',action,params),
      async summary(target) {
        const {revision} = check(await remote.from('athlune_profiles').select('revision').eq('id',target).single());
        const result = await remote.from('athlune_records').select('record_id',{count:'exact',head:true}).eq('profile_id',target).eq('deleted',false);
        if (result.error || result.count == null) throw result.error || new Error('Cloud count unavailable');
        return {revision, active:result.count};
      },
      async deleteAccount(password) {
        const response = await remote.functions.invoke('delete-athlune-account',{body:{password}});
        if (response.error?.context?.status === 404) {
          throw Object.assign(new Error('Cloud account deletion is unavailable'),{code:'athlune_deletion_unavailable'});
        }
        const result = check(response);
        if (result?.result !== 'deleted') throw new Error('Cloud account deletion was not confirmed');
      },
      photoIO:photoAvailable ? {
        async upload(ledger, photo) {
          const {ImageManipulator, SaveFormat} = require('expo-image-manipulator');
          const {width,height} = await new Promise((resolve,reject) =>
            Image.getSize(photo.uri,(width,height) => resolve({width,height}),reject));
          const editor = ImageManipulator.manipulate(photo.uri);
          if (Math.max(width,height) > 1600) editor.resize(width >= height ? {width:1600} : {height:1600});
          const image = await editor.renderAsync();
          const processed = await image.saveAsync({compress:0.82,format:SaveFormat.JPEG});
          try {
            const jpeg = await new File(processed.uri).arrayBuffer();
            if (!jpeg.byteLength || jpeg.byteLength > PHOTO_LIMIT) throw Error('The prepared photo exceeds the storage limit');
            check(await bucket.upload(await path(ledger,photo.id),jpeg,{contentType:'image/jpeg',cacheControl:'0',upsert:true}));
            return jpeg.byteLength;
          } finally {
            await FS.deleteAsync(processed.uri,{idempotent:true}).catch(() => {});
          }
        },
        async download(ledger, id) {
          const object = await path(ledger,id);
          const {signedUrl} = check(await bucket.createSignedUrl(object,60));
          if (!signedUrl?.startsWith('https://')) throw new Error('Private photo download requires HTTPS');
          const folder = `${FS.documentDirectory}formfit-photos/cloud/${ledger.accountId}/${ledger.cloudId}`;
          if (!FS.documentDirectory) throw new Error('Private photo storage unavailable');
          await FS.makeDirectoryAsync(folder,{intermediates:true});
          const destination = `${folder}/${object.split('/').at(-1)}`;
          const partial = `${destination}.${Crypto.randomUUID()}.part`;
          try {
            const result = await FS.downloadAsync(signedUrl,partial);
            const info = await FS.getInfoAsync(partial);
            if (result.status !== 200 || !info.exists || !info.size || info.size > PHOTO_LIMIT) throw new Error('Photo download failed');
            await FS.deleteAsync(destination,{idempotent:true});
            await FS.moveAsync({from:partial,to:destination});
            return destination;
          } finally {
            await FS.deleteAsync(partial,{idempotent:true}).catch(() => {});
          }
        },
        async remove(ledger, id) {
          check(await bucket.remove([await path(ledger,id)]));
        },
      } : null,
    };
  }
  return {
    session, authorize, forgetAccess, pendingLink, callback, callbackRoot, requestLink, resend, signOut, scoped, photoAvailable,
    clearPending:() => setState(pendingKey,null), namespace, legal, policy,
    uuid:Crypto.randomUUID,
    listen:onSession => client.auth.onAuthStateChange((event,value) => onSession(event,value)).data.subscription,
    refresh:active => active ? client.auth.startAutoRefresh() : client.auth.stopAutoRefresh(),
    async login(email,password) {
      await forgetAccess();
      await setState(pendingKey,null);
      await setState(recoveryKey,null);
      const mode = await authMode();
      if (!mode) throw Object.assign(Error('Email confirmation required'),{code:'athlune_confirmation_required'});
      const {session:value} = check(await client.auth.signInWithPassword({email,password}));
      try {
        return await activeSession(value,email,mode);
      } catch (error) {
        await signOut();
        throw error;
      }
    },
    async reset(password) {
      const state = await session();
      if (!state.reset) throw Error('Password recovery link required');
      check(await client.auth.updateUser({password}));
      await signOut();
    },
    async verified(id) {
      const {user} = check(await client.auth.getUser());
      if (user.id!==id || !user.email_confirmed_at) return false;
      const value=(await session()).session;
      return value?.user.id===id && await scoped(value.access_token).sessionActive();
    },
  };
}
