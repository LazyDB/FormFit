import React, {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,AppState,Share,StyleSheet,Switch,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text,TextInput} from '../design/Text';
import {useTheme,themedStyles} from '../design/theme';
import {Button,Sheet} from '../workouts/ui';
import {TrainingScreens,trainingPages} from './TrainingScreens';
const {spacing,typography,radii,minimumTarget} = require('../design/tokens');
const {interests,avatars,achievementLabels,reportReasons,username,validUsername,validInvite,
  message,diagnostic,accountRecovery,call} = require('./api');

const pages = {
  ...trainingPages,
  home:'Athlune Connect', join:'Create a social profile', edit:'My social profile', friends:'Friends',
  search:'Search users', incoming:'Incoming requests', outgoing:'Outgoing requests', invite:'Invite friends',
  person:'Social profile', privacy:'Social privacy', blocked:'Blocked users', report:'Report a user',
};
const lists = {
  friends:'Accepted friends will appear here.', incoming:'No incoming requests.',
  outgoing:'No outgoing requests.', blocked:'Nobody is blocked.',
};
const settings = [
  ['discoverable','Discoverable by username'], ['requests','Accept friend requests'],
  ['show_achievements','Show selected achievements'], ['show_consistency','Show workout consistency'],
  ['activity_sharing','Allow future activity sharing'],
];

function Panel({children,style}) {
  const s = useStyles();
  return <View style={[s.panel,style]}>{children}</View>;
}

function Heading({children,title}) {
  const s = useStyles();
  return <Text accessibilityRole="header" style={title?s.title:s.heading}>{children}</Text>;
}

function Copy({children,status}) {
  const s = useStyles();
  return <Text accessibilityLiveRegion={status?'polite':undefined} style={status?s.status:s.copy}>{children}</Text>;
}

function Field({label,value,onChange,maxLength,multiline,usernameField}) {
  const s = useStyles();
  const {colors} = useTheme();
  const [focused,setFocused] = useState(false);
  return <View style={s.field}>
    <Text style={s.label}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} maxLength={maxLength} multiline={multiline}
      autoCapitalize={usernameField?'none':'sentences'} autoCorrect={!usernameField} spellCheck={!usernameField}
      onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)} placeholderTextColor={colors.secondary}
      style={[s.input,multiline&&s.multiline,focused&&s.focused]}/>
  </View>;
}

function Toggle({label,value,onChange}) {
  const s = useStyles();
  const {colors} = useTheme();
  return <View style={s.toggle}>
    <Text style={[s.label,s.flex]}>{label}</Text>
    <Switch accessibilityLabel={label} value={!!value} onValueChange={onChange}
      trackColor={{false:colors.line,true:colors.selected}} thumbColor={value?colors.accent:colors.outline}/>
  </View>;
}

function Avatar({avatar,large}) {
  const s = useStyles();
  const {colors} = useTheme();
  return <View style={[s.avatar,large&&s.avatarLarge]}>
    <Ionicons accessibilityElementsHidden importantForAccessibility="no" name={avatars[avatar]||'person-outline'}
      size={large?31:22} color={colors.accent}/>
  </View>;
}

function Person({person,large}) {
  const s = useStyles();
  return <View style={s.person}><Avatar avatar={person.avatar} large={large}/>
    <View style={s.flex}><Heading title={large}>{person.display_name}</Heading><Copy>@{person.username}</Copy></View>
  </View>;
}

function Notice({busy,error,onRetry,openCloud}) {
  const {colors} = useTheme();
  return <>
    {busy&&<ActivityIndicator accessibilityLabel="Loading Connect" color={colors.accent}/>}
    {!!error&&<Copy status>{message(error)}</Copy>}
    {__DEV__&&!!error&&<Copy>Development diagnostic · {diagnostic(error)}</Copy>}
    {!!error&&onRetry&&<Button label="Try again" onPress={onRetry}/>}
    {!!error&&accountRecovery(error)&&openCloud&&<Button label="Open Cloud & Sync" icon="cloud-outline" onPress={openCloud}/>}
  </>;
}

function confirm(title, body, label, action, destructive = true) {
  Alert.alert(title,body,[{text:'Cancel',style:'cancel'},
    {text:label,style:destructive?'destructive':'default',onPress:action}]);
}

function useAction(api) {
  const running = useRef(false);
  const mounted = useRef(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState(null);
  useEffect(()=>{
    mounted.current = true;
    return ()=>{mounted.current = false;};
  },[]);
  async function run(action,params,apply) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      const data = await call(api,action,params);
      if (mounted.current) apply?.(data);
    } catch (failure) {
      if (mounted.current) setError(failure);
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return {run,busy,error};
}

function ProfileEditor({profile,api,saved}) {
  const s = useStyles();
  const {run,busy,error} = useAction(api);
  const [form,setForm] = useState(()=>({username:profile?.username||'',display_name:profile?.display_name||'',
    avatar:profile?.avatar||null,bio:profile?.bio||'',interests:profile?.interests||[]}));
  const update = (key,value)=>setForm(previous=>({...previous,[key]:value}));
  return <>
    {!profile&&<Panel><Copy>Choose the name you want people to see. Your profile starts private. Only accepted friends can see your bio and interests.</Copy></Panel>}
    <Panel>
      <Field label="Username" value={form.username} onChange={value=>update('username',value)} usernameField maxLength={24}/>
      <Copy>Start with a letter. Use 3–24 letters, numbers or underscores.</Copy>
      <Field label="Display name" value={form.display_name} onChange={value=>update('display_name',value)} maxLength={48}/>
      <Field label="Short biography" value={form.bio} onChange={value=>update('bio',value)} multiline maxLength={160}/>
      <Heading>Avatar</Heading>
      <View style={s.chips}>
        <Button compact label="None" selected={!form.avatar} onPress={()=>update('avatar',null)}/>
        {Object.entries(avatars).map(([id,icon])=><Button key={id} compact label={id[0].toUpperCase()+id.slice(1)}
          icon={icon} selected={form.avatar===id} onPress={()=>update('avatar',id)}/>)}
      </View>
      <Heading>Fitness interests</Heading>
      <Copy>Choose up to five.</Copy>
      <View style={s.chips}>{interests.map(item=><Button key={item} compact label={item}
        selected={form.interests.includes(item)} disabled={form.interests.length>=5&&!form.interests.includes(item)}
        onPress={()=>update('interests',form.interests.includes(item)?form.interests.filter(tag=>tag!==item):[...form.interests,item])}/>)}</View>
    </Panel>
    <Notice busy={busy} error={error}/>
    <Button primary label={profile?'Save social profile':'Create social profile'} disabled={busy||!validUsername(form.username)||!form.display_name.trim()}
      onPress={()=>{void run('save_profile',{...form,username:username(form.username)},data=>saved(data.profile));}}/>
  </>;
}

function Privacy({profile,fitnessProfile,api,saved,left}) {
  const {run,busy,error} = useAction(api);
  const [form,setForm] = useState(()=>Object.fromEntries(settings.map(([name])=>[name,!!profile[name]])));
  const [selected,setSelected] = useState(profile.achievements||[]);
  return <>
    <Panel><Heading>Discovery and requests</Heading>
      <Copy>Discovery shows your username, display name and avatar. Bio and interests are visible to accepted friends.</Copy>
      {settings.slice(0,2).map(([key,label])=><Toggle key={key} label={label} value={form[key]}
        onChange={value=>setForm(previous=>({...previous,[key]:value}))}/>)}
    </Panel>
    <Panel><Heading>Sharing with friends</Heading>
      <Copy>Publish a snapshot of completed Athlune workouts and earned workout milestones from the active synced fitness profile. Health Connect data and Adventure XP stay on your device.</Copy>
      {!fitnessProfile&&<Copy>Open a synced fitness profile to publish a new workout snapshot.</Copy>}
      {settings.slice(2).map(([key,label])=><React.Fragment key={key}>
        <Toggle label={label} value={form[key]} onChange={value=>setForm(previous=>({...previous,[key]:value}))}/>
        {key==='show_achievements'&&form[key]&&Object.entries(achievementLabels).map(([id,title])=><Toggle key={id}
          label={title} value={selected.includes(id)} onChange={value=>setSelected(previous=>value?[...previous,id]:previous.filter(item=>item!==id))}/>)}
      </React.Fragment>)}
      <Copy>Activity sharing lets you review and publish individual workouts to friends.</Copy>
    </Panel>
    <Notice busy={busy} error={error}/>
    <Button primary label="Save privacy settings" disabled={busy}
      onPress={()=>{void run('save_privacy',{...form,achievements:selected,fitness_profile:fitnessProfile||null},data=>saved(data.profile));}}/>
    <Button danger label="Leave Athlune Connect" disabled={busy} onPress={()=>confirm('Leave Athlune Connect?',
      'This removes your social profile, friendships and invitations. Your private fitness account stays available.',
      'Leave Connect',()=>{void run('leave',{},left);})}/>
  </>;
}

function Feed({api,action,query,exact,open}) {
  const s = useStyles();
  const [rows,setRows] = useState([]);
  const [cursor,setCursor] = useState(null);
  const [loading,setLoading] = useState(action!=='search'||!!query);
  const [error,setError] = useState(null);
  const [reload,setReload] = useState(0);
  const serial = useRef(0);
  const inFlight = useRef(false);
  async function load(after,version) {
    inFlight.current = true;
    setLoading(true);
    setError(null);
    try {
      const result = await call(api,action,action==='search'?{query,exact,after}:{after});
      if (version !== serial.current) return;
      setRows(previous=>after?[...previous,...result.items.filter(next=>!previous.some(item=>item.id===next.id))]:result.items);
      setCursor(result.next);
    } catch (failure) {
      if (version === serial.current) setError(failure);
    } finally {
      if (version === serial.current) {
        inFlight.current = false;
        setLoading(false);
      }
    }
  }
  useEffect(()=>{
    const version = ++serial.current;
    setRows([]);
    setCursor(null);
    setError(null);
    inFlight.current = false;
    if (action==='search'&&!query) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = setTimeout(()=>{void load(null,version);},action==='search'?380:0);
    return ()=>{clearTimeout(timer);serial.current++;};
  },[api,action,query,exact,reload]);
  const mutation = useAction(api);
  return <>
    <Notice busy={loading||mutation.busy} error={error||mutation.error} onRetry={()=>setReload(value=>value+1)}/>
    {!loading&&!error&&!rows.length&&<Panel><Copy>{action==='search'?
      query?'No discoverable users matched.':'Enter at least three username characters.':lists[action]}</Copy></Panel>}
    {rows.map(person=><Panel key={person.id} style={s.rowPanel}>
      <Person person={person}/>
      <Button compact label={action==='blocked'?'Unblock':'View profile'} accessibilityLabel={
        action==='blocked'?`Unblock ${person.username}`:`View profile for ${person.username}`}
        onPress={()=>action==='blocked'?void mutation.run('unblock',{id:person.id},()=>setReload(value=>value+1)):open(person.id)}/>
    </Panel>)}
    {cursor&&<Button label="Load more" disabled={loading} onPress={()=>{if (!inFlight.current) void load(cursor,serial.current);}}/>}
    {action!=='search'&&!error&&<Button label="Refresh" disabled={loading} onPress={()=>setReload(value=>value+1)}/>}
  </>;
}

function UserSearch({api,open}) {
  const [value,setValue] = useState('');
  const [exact,setExact] = useState(false);
  return <>
    <Panel><Field label="Search by username" value={value} onChange={setValue} usernameField maxLength={24}/>
      <Toggle label="Exact username only" value={exact} onChange={setExact}/></Panel>
    <Feed key={`${username(value)}:${exact}`} api={api} action="search"
      query={validUsername(value)?username(value):''} exact={exact} open={open}/>
  </>;
}

function OtherProfile({api,id,changed,report}) {
  const s = useStyles();
  const [person,setPerson] = useState(null);
  const [reload,setReload] = useState(0);
  const lookup = useAction(api);
  const change = useAction(api);
  useEffect(()=>{
    void lookup.run('profile',{id},data=>setPerson(data.profile));
  },[id,reload]);
  const actions = {
    friend:[['remove','Remove friend']],
    incoming:[['accept','Accept request'],['decline','Decline request']],
    outgoing:[['cancel','Cancel request']],
    none:person?.requests?[['send','Send friend request']]:[],
  };
  return <>
    <Notice busy={lookup.busy||change.busy} error={lookup.error||change.error}
      onRetry={()=>{setPerson(null);setReload(value=>value+1);}}/>
    {person&&<>
      <Panel><Person person={person} large/>
        {person.relationship==='friend'&&<Copy>Friends</Copy>}
        {!!person.bio&&<Copy>{person.bio}</Copy>}
        {!!person.interests?.length&&<Copy>{person.interests.join(' · ')}</Copy>}
        {!!person.achievements?.length&&<><Heading>Shared achievements</Heading>
          {person.achievements.map(id=><Copy key={id}>{achievementLabels[id]}</Copy>)}</>}
        {person.workouts_28d!=null&&<><Heading>Workout consistency</Heading>
          <Copy>{person.workouts_28d} completed workouts in the 28 days before publishing.</Copy>
          {!!person.published_at&&<Copy>Published {new Date(person.published_at).toLocaleDateString()}</Copy>}</>}
      </Panel>
      <View style={s.actions}>
        {actions[person.relationship]?.map(([action,label])=><Button key={action} primary={['send','accept'].includes(action)}
          disabled={change.busy||lookup.busy} label={label} onPress={()=>{
            const submit = ()=>{void change.run(action,{id},()=>{setPerson(null);setReload(value=>value+1);});};
            if (action==='remove') confirm('Remove this friend?','Friends-only profile details will become private.',label,submit);
            else submit();
          }}/>)}
        <Button label="Report user" disabled={change.busy} onPress={()=>report(person)}/>
        <Button danger label="Block user" disabled={change.busy} onPress={()=>confirm('Block this account?',
          'Blocking removes the friendship and any pending requests. It also prevents future contact through Connect.',
          'Block user',()=>{void change.run('block',{id},changed);})}/>
      </View>
    </>}
  </>;
}

function InvitePage({api,allowRequests,openPrivacy}) {
  const [invites,setInvites] = useState([]);
  const [created,setCreated] = useState(null);
  const [code,setCode] = useState('');
  const [sent,setSent] = useState(false);
  const loading = useAction(api);
  const changes = useAction(api);
  function refresh() {void loading.run('invites',{},data=>setInvites(data.invites));}
  useEffect(refresh,[]);
  return <>
    <Panel><Heading>Create an invitation</Heading>
      <Copy>Share a single-use code that expires after 24 hours. You still choose whether to accept the friend request.</Copy>
      {!allowRequests&&<Button label="Open social privacy" onPress={openPrivacy}/>}
      <Button primary label="Create invitation" disabled={!allowRequests||changes.busy} onPress={()=>{
        void changes.run('create_invite',{},data=>{setCreated(data);refresh();});
      }}/>
      {!!created&&<>
        <Text selectable style={inviteCodeStyle}>{created.code}</Text>
        <Button label="Share invitation code" icon="share-outline" onPress={()=>{
          void Share.share({message:`Open Athlune Connect → Invite friends and enter this code: ${created.code}`})
            .catch(()=>Alert.alert('Unable to share invitation'));
        }}/>
      </>}
    </Panel>
    <Panel><Heading>Redeem a code</Heading>
      <Field label="Invitation code" value={code} onChange={setCode} maxLength={32} usernameField/>
      <Button label="Send friend request from invite" disabled={changes.busy||!validInvite(code)} onPress={()=>{
        void changes.run('redeem_invite',{code:code.trim()},()=>{setCode('');setSent(true);});
      }}/>
      {sent&&<Copy status>Friend request sent. You can review it under Outgoing requests.</Copy>}
    </Panel>
    <Notice busy={loading.busy||changes.busy} error={loading.error||changes.error} onRetry={refresh}/>
    {!!invites.length&&<Panel><Heading>Active invitations</Heading>{invites.map((invite,index)=><View key={invite.id}>
      <Copy>Expires {new Date(invite.expires_at).toLocaleString()}</Copy>
      <Button compact label={`Revoke invitation ${index+1}`} disabled={changes.busy} onPress={()=>{
        void changes.run('revoke_invite',{id:invite.id},()=>{
          if (created?.id===invite.id) setCreated(null);
          refresh();
        });
      }}/>
    </View>)}</Panel>}
  </>;
}
const inviteCodeStyle = {fontSize:16,letterSpacing:0.4,fontVariant:['tabular-nums']};

function ReportPage({api,person}) {
  const s = useStyles();
  const {run,busy,error} = useAction(api);
  const [reason,setReason] = useState('');
  const [note,setNote] = useState('');
  const [receipt,setReceipt] = useState(null);
  return <Panel>
    <Heading>Report @{person.username}</Heading>
    {receipt?<Copy status>Report stored. Receipt {receipt}. Athlune has no live moderation queue.</Copy>:<>
      <Copy>Choose a reason. Include only the details needed for this report.</Copy>
      <View style={s.chips}>{Object.entries(reportReasons).map(([id,title])=><Button key={id} label={title} compact
        selected={reason===id} onPress={()=>setReason(id)}/>)}</View>
      <Field label="Report details" value={note} onChange={setNote} maxLength={500} multiline/>
      <Notice busy={busy} error={error}/>
      <Button primary label="Submit report" disabled={!reason||busy} onPress={()=>{
        void run('report',{id:person.id,reason,note},data=>setReceipt(data.receipt));
      }}/>
    </>}
  </Panel>;
}

function ConnectContent({api,fitnessProfile,close,openCloud,training,user,initial,summary,refreshSummary,importRoutine,start,toggleReminders}) {
  const [route,setRoute] = useState(initial||{page:'home'});
  const [profile,setProfile] = useState(undefined);
  const {run,busy,error} = useAction(api);
  const page = route.page;
  function load() {void run('me',{},data=>setProfile(data.profile));}
  useEffect(load,[api]);
  const go = (next,extra = {})=>setRoute({page:next,...extra,from:extra.from||page});
  const home = ()=>setRoute({page:'home'});
  const saved = value=>{
    setProfile(value);
    if (route.resume) setRoute(route.resume);
    else if (profile!==null) home();
  };
  const actual = profile===null?'join':page;
  const atEntry = page==='home'||route===initial;
  function back() {
    if (atEntry) close();
    else if (page==='report'&&route.person) go('person',{id:route.person.id,from:route.source});
    else if (page==='person'&&route.from!=='home') go(route.from,{from:'home',resume:route.resume});
    else if (route.resume) setRoute(route.resume);
    else if (route.from && Object.hasOwn(trainingPages,route.from) && !['training-session','training-publish','training-share','training-schedule'].includes(route.from)) go(route.from,{from:'home'});
    else home();
  }
  return <Sheet title={pages[actual]} close={back} closeLabel={atEntry?'Close':'Back'} contentKey={actual}>
    {profile===undefined ? <Notice busy={busy} error={error} onRetry={load} openCloud={openCloud}/> : <>
      {actual==='join'&&page!=='home'&&<Copy status>Create a social profile to continue sharing your workout.</Copy>}
      {actual==='join'||actual==='edit'?<ProfileEditor key={actual} profile={profile} api={api} saved={saved}/>:null}
      {actual==='home'&&<><Panel><Person person={profile} large/>
        <Copy>{profile.discoverable?'Discoverable by username':'Private discovery'} · {profile.requests?'Requests enabled':'Requests off'}</Copy>
        <Button label="My social profile" icon="person-circle-outline" onPress={()=>go('edit')}/>
      </Panel><Panel>
        <Button label="Search users" icon="search-outline" primary onPress={()=>go('search')}/>
        <Button label="Friends" icon="people-outline" onPress={()=>go('friends')}/>
        <Button label="Incoming requests" icon="arrow-down-outline" onPress={()=>go('incoming')}/>
        <Button label="Outgoing requests" icon="arrow-up-outline" onPress={()=>go('outgoing')}/>
        <Button label="Invite friends" icon="ticket-outline" onPress={()=>go('invite')}/>
      </Panel><Panel>
        <Button primary label="Activity feed" icon="pulse-outline" onPress={()=>go('training-activity')}/>
        <Button label="Shared routines" icon="barbell-outline" onPress={()=>go('training-routines')}/>
        <Button label="Training Together" icon="calendar-outline" onPress={()=>go('training-sessions')}/>
        <Button label={summary?.unread?`Notifications · ${summary.unread>=100?'99+':summary.unread}`:'Notifications'}
          icon="notifications-outline" onPress={()=>{refreshSummary();go('training-inbox');}}/>
      </Panel><Panel>
        <Button label="Social privacy" icon="lock-closed-outline" onPress={()=>go('privacy')}/>
        <Button label="Blocked users" icon="ban-outline" onPress={()=>go('blocked')}/>
      </Panel></>}
      {Object.hasOwn(lists,actual)&&<Feed key={actual} api={api} action={actual} open={id=>go('person',{id})}/>}
      {actual==='search'&&<UserSearch api={api} open={id=>go('person',{id,resume:route.resume})}/>}
      {actual==='person'&&<OtherProfile key={route.id} api={api} id={route.id} changed={back}
        report={person=>go('report',{person,source:route.from})}/>}
      {actual==='invite'&&<InvitePage api={api} allowRequests={profile.requests} openPrivacy={()=>go('privacy')}/>}
      {actual==='privacy'&&<Privacy api={api} profile={profile} fitnessProfile={fitnessProfile} saved={saved}
        left={()=>{setProfile(null);home();}}/>}
      {actual==='report'&&<ReportPage api={api} person={route.person}/>}
      {Object.hasOwn(trainingPages,actual)&&<TrainingScreens key={`${actual}:${route.id||route.workout||route.routine||''}`} route={route}
        api={training} connect={api} privacy={profile} user={user} fitnessProfile={fitnessProfile} go={go} openCloud={openCloud}
        findFriends={()=>go('search',{resume:route})} openPrivacy={()=>go('privacy',{resume:route})}
        importRoutine={importRoutine} start={start} summary={summary} refreshSummary={refreshSummary} toggleReminders={toggleReminders}/>}
    </>}
  </Sheet>;
}

export function ConnectSheet({cloud,close,openCloud,...training}) {
  const [foreground,setForeground] = useState(AppState.currentState == null||AppState.currentState==='active');
  useEffect(()=>{
    const sub = AppState.addEventListener('change',state=>setForeground(state==='active'));
    return ()=>sub.remove();
  },[]);
  if (!foreground||cloud.identity?.offline||cloud.connection===false||cloud.deleting) {
    return <Sheet title="Athlune Connect" close={close}><Panel>
      <Heading>{cloud.deleting?'Account deletion in progress':'Connect is offline'}</Heading>
      <Copy>{cloud.deleting?'Social actions are paused for this account.':message({code:'connection_required'})}</Copy>
    </Panel></Sheet>;
  }
  return <ConnectContent key={cloud.identity.scope} api={cloud.connect} fitnessProfile={cloud.ledger?.cloudId}
    training={cloud.training} close={close} openCloud={openCloud} {...training}/>;
}

const useStyles = themedStyles(C=>StyleSheet.create({
  title:{fontSize:typography.title,fontWeight:'800',color:C.text,letterSpacing:-.45},
  heading:{fontSize:typography.heading,fontWeight:'800',color:C.text},
  copy:{fontSize:typography.body,color:C.secondary,lineHeight:23},
  status:{fontSize:typography.body,color:C.text,backgroundColor:C.raised,borderRadius:radii.control,padding:spacing.md},
  label:{fontSize:typography.body,color:C.text,fontWeight:'700'},
  panel:{padding:spacing.lg,gap:spacing.md,backgroundColor:C.surface,borderRadius:radii.panel,borderWidth:1,borderColor:C.border},
  field:{gap:spacing.sm},
  input:{minHeight:minimumTarget,borderWidth:1,borderColor:C.border,borderRadius:radii.field,padding:spacing.md,
    backgroundColor:C.background,color:C.text,fontSize:typography.body},
  focused:{borderColor:C.accent},
  multiline:{minHeight:90,textAlignVertical:'top'},
  chips:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm},
  toggle:{flexDirection:'row',alignItems:'center',gap:spacing.md,minHeight:minimumTarget},
  avatar:{width:48,height:48,alignItems:'center',justifyContent:'center',borderRadius:radii.control,backgroundColor:C.selected},
  avatarLarge:{width:64,height:64,borderRadius:radii.panel},
  person:{flexDirection:'row',alignItems:'center',gap:spacing.md},
  rowPanel:{gap:spacing.lg},
  flex:{flex:1},
  actions:{gap:spacing.sm},
}));
