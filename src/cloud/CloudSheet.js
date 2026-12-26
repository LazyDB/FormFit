import React, {useState} from 'react';
import {ActivityIndicator,Alert,Linking,StyleSheet,Switch,View} from 'react-native';
import {Text,TextInput} from '../design/Text';
import {useTheme,themedStyles} from '../design/theme';
import {Disclosure} from '../design/Disclosure';
import {Button,Sheet} from '../workouts/ui';
const {spacing,typography,radii} = require('../design/tokens');
const R = require('./records');

const titles = {settings:'Cloud & Sync',profiles:'Choose a profile',confirm:'Back up a local profile',
  restore:'Restore a cloud profile',delete:'Delete cloud account'};

function Panel({children}) {
  const s = useStyles();
  return <View style={s.panel}>{children}</View>;
}
function Heading({children}) {
  const s = useStyles();
  return <Text accessibilityRole="header" style={s.heading}>{children}</Text>;
}
function Copy({children}) {
  const s = useStyles();
  return <Text style={s.copy}>{children}</Text>;
}
function Toggle({label,value,disabled,onChange}) {
  const s = useStyles();
  const {colors} = useTheme();
  return <View style={s.row}>
    <Text style={[s.text,s.flex]}>{label}</Text>
    <Switch accessibilityLabel={label} value={value} disabled={disabled} onValueChange={onChange}
      trackColor={{false:colors.line,true:colors.selected}} thumbColor={value ? colors.accent : colors.outline} />
  </View>;
}
function Summary({label,children}) {
  const s = useStyles();
  return <View style={s.row}><Text style={[s.copy,s.flex]}>{label}</Text><Text style={[s.text,s.value]}>{children}</Text></View>;
}
function Credential({label,value,change,email,newPassword,disabled}) {
  const s = useStyles();
  return <View style={s.field}>
    <Text style={s.copy}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={change} autoCapitalize="none" autoCorrect={false}
      secureTextEntry={!email} keyboardType={email?'email-address':'default'} autoComplete={email?'email':newPassword?'new-password':'current-password'}
      maxLength={email?254:128} editable={!disabled} style={s.input}/>
  </View>;
}
function recordText(row) {
  if (!row || row.deleted) return 'Deleted';
  const p = row.payload;
  return [p.name || p.exercise || p.pose || p.note, p.date, p.reps !== undefined ? `${p.reps} reps` : '',
    p.weight !== undefined ? `${p.weight} kg` : '', p.qty !== undefined ? `Quantity ${p.qty}` : '',
    p.amount !== undefined ? `Amount ${p.amount}` : '', p.steps != null ? `${p.steps} steps` : '',
  ].filter(Boolean).join(' · ') || Object.entries(p).slice(0,5).map(([key,value]) => `${key} ${value}`).join(' · ') || 'Present';
}

export function CloudSheet({cloud,profiles,unassigned,activeId,close}) {
  const s = useStyles();
  const [title,setPage] = useState('settings');
  const [password,setPassword] = useState('');
  const [remote,setRemote] = useState([]);
  const [target,setTarget] = useState(null);
  const ledger = cloud.ledger;
  const selected = profiles.find(person => person.id === target);
  const disabled = !!cloud.busy;
  function choose(next) {
    setPassword('');
    setPage(next);
  }
  async function loadProfiles() {
    const available = await cloud.list();
    if (available) {
      setRemote(available);
      choose('profiles');
    }
  }
  const status = cloud.deleting ? 'Cloud deletion paused sync' : cloud.syncing ? 'Synchronising' :
    cloud.identity.offline || cloud.connection === false ? 'Offline' : cloud.syncError ? 'Sync interrupted' :
    cloud.counts.conflicts ? 'Review conflicts' : cloud.counts.failed ? 'Changes need attention' :
    cloud.counts.pending ? 'Changes pending' : ledger?.lastSuccess ? 'Up to date' : 'Ready to sync';
  return <Sheet title={titles[title]} close={close}>
    {cloud.busy && <View style={s.row}><ActivityIndicator accessibilityLabel="Cloud request in progress"/><Copy>Working…</Copy></View>}
    {!!cloud.notice && <Text accessibilityLiveRegion="polite" style={s.notice}>{cloud.notice}</Text>}
    {title === 'settings' && <>
      <Panel>
        <Heading>Cloud account</Heading>
        <Text style={s.text}>{cloud.identity.email}</Text>
        <Button label="Manage profiles" icon="people-outline" onPress={() => {void loadProfiles();}} disabled={disabled||cloud.deleting}/>
      </Panel>
      {ledger && <Panel>
        <Heading>{profiles.find(person => person.id === ledger.localId)?.profile.name || 'Fitness profile'}</Heading>
        <Summary label="Sync status">{status}</Summary>
        <Summary label="Last successful sync">{ledger.lastSuccess ? new Date(ledger.lastSuccess).toLocaleString() : 'None yet'}</Summary>
        <Summary label="Pending changes">{cloud.counts.pending}</Summary>
        <Summary label="Failed changes">{cloud.counts.failed}</Summary>
        <Summary label="Conflicts">{cloud.counts.conflicts}</Summary>
        <Summary label="Cloud photos for this profile">{(cloud.used/1048576).toFixed(2)} MB</Summary>
        {!!cloud.syncError && <Copy>{cloud.syncError}</Copy>}
        <Toggle label="Automatic synchronisation" value={ledger.auto} disabled={disabled||cloud.syncing||cloud.deleting}
          onChange={value => {void cloud.change({auto:value});}}/>
        <Toggle label="Progress photo backup" value={ledger.photos} disabled={disabled||cloud.syncing||cloud.deleting||!cloud.photoAvailable} onChange={value => {
          if (!value) {void cloud.change({photos:false}); return;}
          Alert.alert('Back up private progress photos?', 'Athlune will upload resized copies for this profile to private cloud storage and download them on devices where you enable photo backup. You can turn backup off at any time.', [
            {text:'Cancel',style:'cancel'},{text:'Enable photo backup',onPress:() => {void cloud.change({photos:true});}},
          ]);
        }}/>
        <Button primary label={cloud.syncing?'Synchronising…':'Sync now'} icon="sync-outline"
          onPress={() => {void cloud.sync(true);}} disabled={cloud.syncing||disabled||cloud.deleting}/>
      </Panel>}
      {!ledger && <Copy>{cloud.deleting?'Cloud sync is paused during account deletion.':'This device profile has no cloud connection. Choose a local profile to back up or restore a separate cloud profile.'}</Copy>}
      {!!ledger?.migration && <Panel>
        <Heading>Migration</Heading>
        <Summary label="Eligible records at setup">{ledger.migration.localCount}</Summary>
        <Summary label="Cloud records verified">{ledger.migration.verified?ledger.migration.cloudCount:'Verification pending'}</Summary>
        <Copy>Imported health, reward history and progress photos without separate consent are excluded.</Copy>
        <Button label="Restore local migration backup as a copy" onPress={() => {void cloud.recoverBackup();}} disabled={disabled}/>
      </Panel>}
      {!!ledger && cloud.counts.failed > 0 && <Disclosure title="Rejected changes" detail="Review these local records, then try Sync now">
        {Object.values(ledger.failed).map(row => <Copy key={R.keyOf(row)}>{R.name(row.kind)} · {recordText(row)}</Copy>)}
      </Disclosure>}
      {!!ledger && Object.entries(ledger.conflicts).map(([key,conflict]) => {
        const local = profiles.find(person => person.id === ledger.localId);
        const row = local && R.project(local,ledger.photos?ledger.photoBytes:null)[key];
        const kind = row?.kind || conflict.row?.kind || key.split(':')[0];
        return <Disclosure key={key} title={`Review ${R.name(kind).toLowerCase()} conflict`} detail={recordText(row || conflict.row)}>
          <Copy>On this device · {recordText(row)}</Copy>
          <Copy>In the cloud · {recordText(conflict.row)}</Copy>
          <Copy>Your choice may also apply to records attached to this workout or routine.</Copy>
          {['device','cloud'].map(choice => <Button key={choice} label={choice==='device'?'Keep this device’s version':'Use cloud version'}
            disabled={disabled||cloud.syncing||cloud.deleting} onPress={() => Alert.alert('Resolve this conflict?',
              choice === 'device'?'Sync this device’s record and related changes.':'Replace this device’s record and related changes with the cloud version.', [
                {text:'Cancel',style:'cancel'},{text:'Confirm',onPress:() => {void cloud.resolve(key,choice);}},
              ])}/>)}
        </Disclosure>;
      })}
      <Disclosure title="Privacy and account data" detail="Cloud storage, exports and account controls">
        <Copy>Imported Samsung Health and Health Connect data stays on this device. Cloud stores the selected profile’s eligible fitness records. Photo backup requires separate consent.</Copy>
        <Copy>Account export contains fitness records and photo metadata. Exported files are private data. Choose a destination you trust.</Copy>
        <Button label="Export cloud account data" icon="share-outline" onPress={() => {void cloud.exportData();}} disabled={disabled||cloud.deleting}/>
        {cloud.authConfig?.legal?.deletion && <Button label="Account deletion information" icon="open-outline" onPress={() => {
          void Linking.openURL(cloud.authConfig.legal.deletion).catch(() => Alert.alert('The deletion page could not be opened.'));
        }}/>}
      </Disclosure>
      {cloud.deleting && <Button label="Refresh deletion status" onPress={() => {void cloud.refreshStatus();}} disabled={disabled}/>}
      <Button label="Sign out" onPress={() => {void cloud.signOut();}} disabled={disabled}/>
      <Button label={cloud.deleting?'Retry cloud account deletion':'Delete cloud account'} danger onPress={() => choose('delete')} disabled={disabled}/>
    </>}
    {title === 'profiles' && <>
      {!!unassigned.length && <Panel>
        <Heading>Connect an unassigned local profile</Heading>
        <Copy>Choose a profile that belongs to you. Cloud backup requires separate approval.</Copy>
        {unassigned.map(person => <Button key={person.id} label={`Connect ${person.profile.name}`}
          disabled={disabled||cloud.identity.offline} onPress={()=>Alert.alert('Use this profile?',
            'The selected local profile will be available only to this account in Athlune.',[
              {text:'Cancel',style:'cancel'},
              {text:'Use profile',onPress:async()=>{if(await cloud.claimLocal(person.id))choose('settings');}},
            ])}/>)}
      </Panel>}
      <Panel>
        <Heading>Back up from this device</Heading>
        <Copy>Select one local profile. Each backup remains separate from your other profiles.</Copy>
        {profiles.map(person => <Button key={person.id} label={person.profile.name + (person.id===activeId?' · active':'')}
          onPress={() => {setTarget(person.id);choose('confirm');}}/>)}
        {!profiles.length && <Copy>Create a local fitness profile first, or restore one below.</Copy>}
      </Panel>
      <Panel>
        <Heading>Profiles in this cloud account</Heading>
        {!remote.length && <Copy>No cloud profiles yet.</Copy>}
        {remote.filter(value => value.revision > 0).map(value => <Button key={value.id} label={value.label}
          onPress={() => {setTarget(value.id);choose('restore');}}/>)}
        {remote.some(value => value.revision === 0) && <Copy>A backup with no synced records is waiting for its first device.</Copy>}
      </Panel>
      <Button label="Back to Cloud & Sync" onPress={() => choose('settings')}/>
    </>}
    {title === 'confirm' && selected && <Panel>
      <Heading>{selected.profile.name}</Heading>
      <Copy>A recoverable copy of this profile’s records will be saved on this device. Photo files stay in the original profile. Athlune will then back up this profile’s routines, completed workouts, food diary, manual steps and hydration, measurements and selected preferences.</Copy>
      <Copy>Imported health, active workouts, game rewards and photo files are excluded from this migration.</Copy>
      {!!remote.length && <Copy>Your account already has cloud profiles. This device profile will be backed up separately.</Copy>}
      <Button primary label="I agree · Back up this profile" disabled={disabled} onPress={async () => {
        if (await cloud.link(selected.id)) choose('settings');
      }}/>
      <Button label="Choose another profile" onPress={() => choose('profiles')}/>
    </Panel>}
    {title === 'restore' && <Panel>
      <Heading>{remote.find(value => value.id === target)?.label}</Heading>
      <Copy>Athlune will verify this cloud profile and open its local copy. A first restore creates a separate profile on this device.</Copy>
      <Button primary label="Restore cloud profile" disabled={disabled} onPress={async () => {
        const value = remote.find(item => item.id === target);
        if (value && await cloud.restore(value)) choose('settings');
      }}/>
      <Button label="Back to profiles" onPress={() => choose('profiles')}/>
    </Panel>}
    {title === 'delete' && <Panel>
      <Heading>Permanently delete your cloud account</Heading>
      <Copy>Confirm your password to delete your account, cloud profiles and private cloud photo copies. Local fitness records and photos will stay on this device.</Copy>
      <Credential label="Current password" value={password} change={setPassword} disabled={disabled}/>
      <Button danger label="Confirm permanent cloud deletion" disabled={disabled||!password} onPress={() => {
        const submitted = password;
        setPassword('');
        void cloud.deleteAccount(submitted);
      }}/>
      <Button label="Cancel" onPress={() => choose('settings')} disabled={disabled}/>
    </Panel>}
  </Sheet>;
}

const useStyles = themedStyles(C => StyleSheet.create({
  brand:{alignItems:'flex-start',gap:spacing.lg,paddingVertical:spacing.md},
  panel:{backgroundColor:C.surface,borderWidth:1,borderColor:C.divider,borderRadius:radii.panel,padding:spacing.lg,gap:spacing.md},
  heading:{fontSize:typography.heading,color:C.text,fontWeight:'800',lineHeight:27},
  text:{fontSize:typography.body,color:C.text,lineHeight:22},
  copy:{fontSize:typography.body,color:C.secondary,lineHeight:22},
  notice:{fontSize:typography.caption,color:C.text,backgroundColor:C.raised,borderRadius:radii.control,padding:spacing.md,lineHeight:20},
  field:{gap:spacing.xs},
  row:{minHeight:40,flexDirection:'row',alignItems:'center',gap:spacing.md},
  flex:{flex:1},
  value:{flexShrink:1,maxWidth:'62%',textAlign:'right',fontVariant:['tabular-nums']},
  input:{minHeight:48,backgroundColor:C.field,borderColor:C.outline,borderWidth:1,borderRadius:radii.field,
    paddingHorizontal:spacing.md,paddingVertical:spacing.sm,color:C.text,fontSize:typography.body},
}));
