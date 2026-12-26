import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,View} from 'react-native';
import {Button} from '../workouts/ui';
import {GateFrame,GateTitle,GateCopy,GatePanel} from './AccountGate';
const E = require('../engine');
const R = require('./records');
const P = require('./profiles');

export const firstAnswers = {...E.defaultProfile,name:'',age:'',height:'',weight:'',pushups:'0',kneepushups:'0',sex:'unspecified',medical:false};

const localDraft = row => ({origin:row.origin_key,revision:row.revision,step:row.step,answers:row.answers});

export function AccountOnboarding({cloud,bridge,store,ProfileForm}) {
  const who = cloud.identity;
  const [phase,setPhase] = useState('loading');
  const [remote,setRemote] = useState([]);
  const [note,setNote] = useState('');
  const [selected,setSelected] = useState(null);
  const draft = P.details(store,who).draft;
  const legacy = P.legacyProfiles(store);
  const checkpoint = useRef(Promise.resolve());
  const version = useRef(0);
  const current = () => cloud.currentAccount()?.scope === who.scope;
  useEffect(() => () => {version.current++;},[]);

  async function createDraft(api, valid, token) {
    if (!valid() || token!==version.current) return;
    const row = await api.saveDraft(E.uid(),0,0,R.payload('profile',firstAnswers));
    await bridge.write(state=>valid()&&token===version.current?P.editAccount(state,who,{draft:localDraft(row)}):state);
    if (valid()&&token===version.current) setPhase('form');
  }

  async function load(restoreSingle = true) {
    const token = ++version.current;
    setPhase('loading');
    setNote('');
    try {
      const {api,valid} = await cloud.secureScope();
      const profiles = await api.list();
      if (!valid() || token!==version.current) return;
      setRemote(profiles);
      if (profiles.length) {
        if (restoreSingle && profiles.length === 1 && profiles[0].revision > 0 && !P.legacyProfiles(bridge.read()).length) {
          if (await cloud.restore(profiles[0])) return;
          setNote('Could not restore your profile. Retry the restore to keep its existing data.');
        }
        setPhase('choose');
        return;
      }
      let row;
      try {row = await api.draft();} catch {
        if (!valid() || token!==version.current) return;
        setNote('Cloud onboarding could not be loaded. You can retry or select an existing profile on this device.');
        setPhase('legacy-only');
        return;
      }
      if (!valid() || token!==version.current) return;
      if (row && !row.completed_profile) {
        await bridge.write(state => {
          if (!valid() || token!==version.current) return state;
          const here = P.details(state,who).draft;
          if (here?.origin === row.origin_key && here.revision === row.revision) return state;
          return P.editAccount(state,who,{draft:localDraft(row)});
        });
        if (valid() && token===version.current) setPhase('form');
        return;
      }
      if (restoreSingle && who.freshSignup && !row && !P.legacyProfiles(bridge.read()).length) {
        try {
          await createDraft(api,valid,token);
          return;
        } catch {
          if (!valid() || token!==version.current) return;
          setNote('Could not start your fitness setup. Try setting up a new profile.');
        }
      }
      setPhase('choose');
    } catch {
      if (current() && token===version.current) {
        setPhase('failed');
        setNote('Could not check for an existing cloud profile. Reconnect and retry before setting up a profile.');
      }
    }
  }
  useEffect(() => {
    if (who.offline || cloud.connection===false) {
      if (phase==='loading') {
        setNote('Reconnect to find your cloud profile. Saved setup answers are available here.');
        setPhase(draft?'form':'failed');
      }
      return;
    }
    if (phase==='loading' || phase==='failed') void load();
  },[who.offline,cloud.connection]);

  async function begin() {
    const token = ++version.current;
    setPhase('loading');
    setNote('');
    try {
      const {api,valid} = await cloud.secureScope();
      await createDraft(api,valid,token);
    } catch {
      if (current()&&token===version.current) await load(false);
    }
  }
  function saveLocal(answers,step,advance) {
    const values = R.payload('profile',answers);
    void bridge.write(state => {
      const stored = P.details(state,who).draft;
      return current() && stored?.origin===draft?.origin ? P.editAccount(state,who,{draft:{...stored,answers:values,step}}) : state;
    }).catch(() => setNote('The device could not save your answers. Check available storage.'));
    if (!advance || who.offline || cloud.connection===false) return;
    checkpoint.current = checkpoint.current.catch(()=>{}).then(async()=> {
      const {api,valid} = await cloud.secureScope();
      const saved = P.details(bridge.read(),who).draft;
      if (!valid() || saved?.origin !== draft.origin) return;
      const response = await api.saveDraft(saved.origin,saved.revision,step,values);
      await bridge.write(state => {
        const latest = P.details(state,who).draft;
        return valid() && latest?.origin===response.origin_key ? P.editAccount(state,who,
          {draft:{...latest,revision:response.revision}}) : state;
      });
    }).catch(() => {
      if (current()) setNote('Answers are saved on this device. Cloud progress could not be updated. Retry profile lookup if another device made changes.');
    });
  }

  const canCreate = phase==='choose' && remote.length===0 && !who.offline && cloud.connection!==false;
  const canChoose = ['choose','legacy-only'].includes(phase) && !who.offline;
  const recovering = phase==='loading' || !!cloud.busy;
  return <GateFrame>
    {phase==='form' && draft ? <>
      <ProfileForm key={draft.origin} draft={draft} onProgress={saveLocal} busy={!!cloud.busy} onSave={async profile=>{
        await checkpoint.current;
        if (current()) await cloud.finishSetup(P.details(bridge.read(),who).draft,profile);
      }}/>
      <Button label="Retry profile lookup" onPress={()=>{void load(false);}} disabled={recovering||who.offline}/>
    </> : <>
      <GateTitle>Find your fitness profile</GateTitle>
      {phase==='loading' && <><ActivityIndicator accessibilityLabel="Looking up cloud profiles"/>
        <GateCopy>Looking for your Athlune profile…</GateCopy></>}
      {canChoose && !!remote.length && <GatePanel>
        <GateCopy>Restore an existing cloud profile to keep its identity and records.</GateCopy>
        {remote.map(profile => <Button key={profile.id} label={`Restore ${profile.label}`} disabled={recovering||profile.revision===0}
          onPress={()=>{void cloud.restore(profile);}}/>)}
        {remote.some(profile=>profile.revision===0) && <GateCopy>A profile is waiting for its first device to finish backing it up.</GateCopy>}
      </GatePanel>}
      {canChoose && !!legacy.length && <GatePanel>
        <GateCopy>One or more unassigned profiles are stored on this device. Choose only a profile that belongs to you.</GateCopy>
        {legacy.map(person => <Button key={person.id} label={person.profile.name} disabled={recovering}
          onPress={()=>setSelected(person.id)}/>)}
        {selected && <View style={{gap:12}}>
          <GateCopy>Connect this profile to your account on this device. To send eligible fitness records to Supabase, open Cloud &amp; Sync and approve the backup separately.</GateCopy>
          <Button primary label="Use selected profile on this device" disabled={recovering}
            onPress={()=>Alert.alert('Use this profile?', 'The selected local profile will be available only to this account in Athlune.',[
              {text:'Cancel',style:'cancel'},
              {text:'Use profile',onPress:()=>{const person=legacy.find(value=>value.id===selected);if(person)void cloud.claimLocal(person.id);}},
            ])}/>
        </View>}
      </GatePanel>}
      {canCreate && <GatePanel>
        <GateCopy>Athlune saves your setup answers and starting plan to your account so you can resume on another device.</GateCopy>
        <Button primary label="Set up a new profile" disabled={recovering} onPress={()=>{void begin();}}/>
      </GatePanel>}
      {phase!=='loading' && <Button label="Retry profile lookup" onPress={()=>{void load(false);}} disabled={recovering||who.offline}/>}
    </>}
    {!!(note||cloud.notice) && <GateCopy>{note||cloud.notice}</GateCopy>}
    <Button label="Sign out" onPress={()=>{void cloud.signOut();}} disabled={recovering}/>
  </GateFrame>;
}
