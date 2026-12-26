import React, {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {Text} from '../design/Text';
import {Button,Field,useWorkoutTheme} from '../workouts/ui';
const E = require('../engine');
const T = require('./training');
const {call,message,diagnostic,accountRecovery} = require('./api');

export const trainingPages = {
  'training-activity':'Friends’ activity','training-routines':'Shared routines','training-sessions':'Training Together',
  'training-inbox':'Social notifications','training-share':'Share a programme','training-schedule':'Schedule training',
  'training-session':'Training details','training-publish':'Share with friends',
};

const localTime = value => new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const stateName = value => ({pending:'Pending',accepted:'Accepted',declined:'Declined',cancelled:'Cancelled'}[value]||'');
const nickname = peer => peer ? peer.display_name : 'You';
const sessionLabel = (item,now) => [T.sessionPhase(item,now),!item.cancelled&&!item.completed?stateName(item.state):''].filter(Boolean).join(' · ');

function Copy({children}) {
  const {s} = useWorkoutTheme();
  return <Text style={s.muted}>{children}</Text>;
}

function Section({title,children}) {
  const {s} = useWorkoutTheme();
  return <View style={s.stack}>{title&&<Text accessibilityRole="header" style={s.heading}>{title}</Text>}{children}</View>;
}

function Status({busy,error,retry,scope,openCloud}) {
  const {s} = useWorkoutTheme();
  return <>
    {busy&&<ActivityIndicator accessibilityLabel="Loading shared training"/>}
    {!!error&&<Text accessibilityLiveRegion="polite" style={s.body}>{message(error,scope)}</Text>}
    {__DEV__&&!!error&&<Copy>Development diagnostic · {diagnostic(error,scope)}</Copy>}
    {!!error&&retry&&<Button compact label="Retry" disabled={busy} onPress={retry}/>}
    {!!error&&openCloud&&(accountRecovery(error)||['sync_workout','cloud_profile_required'].includes(error.code))&&
      <Button compact label="Open Cloud & Sync" icon="cloud-outline" onPress={openCloud}/>}
  </>;
}

function useCommand(api) {
  const lock = useRef(false);
  const mounted = useRef(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState(null);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  async function run(action,params,success,rollback) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await call(api,action,params);
      if (mounted.current) success?.(result);
    } catch (failure) {
      if (mounted.current) {
        rollback?.();
        setError(failure);
      }
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return {busy,error,run};
}

function TrainingAccess({api,openCloud,children}) {
  const [ready,setReady] = useState(false);
  const check = useCommand(api);
  function refresh() {void check.run('summary',{},()=>setReady(true));}
  useEffect(refresh,[api]);
  return ready ? children : <Status {...check} retry={refresh} scope="training-readiness" openCloud={openCloud}/>;
}

function usePage(api,action) {
  const [{items,more},setState] = useState({items:[],more:false});
  const query = useCommand(api);
  function reload() {void query.run(action,{},setState);}
  useEffect(reload,[api,action]);
  function next() {
    const tail = items.at(-1);
    if (!tail) return;
    void query.run(action,{after_time:tail.created_at,after_id:tail.id},data=>{
      setState({items:[...items,...data.items.filter(row=>!items.some(old=>old.id===row.id))],more:data.more});
    });
  }
  function replace(row) {setState(old=>({...old,items:old.items.map(item=>item.id===row.id?row:item)}));}
  function drop(id) {setState(old=>({...old,items:old.items.filter(item=>item.id!==id)}));}
  return {...query,items,more,next,reload,replace,drop};
}

function Paging({page}) {
  return <Status busy={page.busy} error={page.error} retry={page.reload}/>;
}

function More({page}) {
  return page.more?<Button compact label="Load more" disabled={page.busy} onPress={page.next}/>:
    <Button compact label="Refresh" disabled={page.busy} onPress={page.reload}/>;
}

function Preview({snapshot}) {
  const {s} = useWorkoutTheme();
  return <View style={s.panel}><Section title={snapshot.name}>
    {snapshot.exercises.map((entry,index)=><Copy key={index}>
      {E.exercise(entry.id)?.name||entry.id} · {entry.sets} sets × {entry.reps}{entry.maxReps? '–'+entry.maxReps:''} {E.exercise(entry.id)?.kind||'reps'} · {entry.rest}s rest
    </Copy>)}
  </Section></View>;
}

function FriendChoices({connect,selected,toggle,findFriends,openCloud}) {
  const [people,setPeople] = useState([]);
  const [cursor,setCursor] = useState(null);
  const query = useCommand(connect);
  function load(after = null) {
    void query.run('friends',{after},data=>{
      setPeople(old=>after?[...old,...data.items.filter(item=>!old.some(other=>other.id===item.id))]:data.items);
      setCursor(data.next);
    });
  }
  useEffect(()=>load(),[connect]);
  const {s} = useWorkoutTheme();
  return <Section title="Invite friends">
    <Status {...query} retry={()=>load()} openCloud={openCloud}/>
    {!people.length&&!query.busy&&!query.error&&<>
      <Copy>Add a friend and wait for them to accept your request before sending a workout.</Copy>
      <Button label="Find friends" icon="search-outline" onPress={findFriends}/>
    </>}
    <View style={s.wrap}>{people.map(person=><Button compact key={person.id} label={person.display_name}
      accessibilityLabel={`Invite ${person.username}`} selected={selected.includes(person.id)}
      disabled={selected.length>=8&&!selected.includes(person.id)} onPress={()=>toggle(person.id)}/>)}</View>
    {cursor&&<Button compact label="More friends" disabled={query.busy} onPress={()=>load(cursor)}/>}
  </Section>;
}

function dateFields(iso) {
  const date = iso?new Date(iso):new Date(Date.now()+86400000);
  return {day:E.dateKey(date),time:iso?[date.getHours(),date.getMinutes()].map(value=>String(value).padStart(2,'0')).join(':'):'18:00'};
}

function ScheduleFields({values,change}) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return <>
    <Field label="Date (YYYY-MM-DD)" value={values.day} onChange={day=>change({day})} maxLength={10}/>
    <Field label="Local time (HH:mm)" value={values.time} onChange={time=>change({time})} maxLength={5}/>
    {!!zone&&<Copy>Time zone · {zone}</Copy>}
  </>;
}

function Compose({api,connect,user,routineId,schedule,done,findFriends,openCloud}) {
  const {s} = useWorkoutTheme();
  const [form,setForm] = useState(()=>({...dateFields(),routine:routineId||'',title:'',minutes:'45',message:''}));
  const [selected,setSelected] = useState([]);
  const [preview,setPreview] = useState(null);
  const [warning,setWarning] = useState('');
  const command = useCommand(api);
  const source = user.plan.find(routine=>routine.id===form.routine);
  const change = patch=>setForm(old=>({...old,...patch}));
  function review() {
    try {
      const snapshot = T.programme(source);
      const starts_at = schedule?T.localStart(form.day,form.time):null;
      if (schedule&&(!starts_at||Date.parse(starts_at)<=Date.now()||!/^\d{1,3}$/.test(form.minutes)||+form.minutes<5||+form.minutes>300)) {
        setWarning('Choose a future date and time, and a duration of 5–300 minutes.');
        return;
      }
      setWarning('');
      setPreview({snapshot,starts_at,title:form.title.trim()||snapshot.name,minutes:+form.minutes,message:form.message.trim(),
        friends:selected,operation:Crypto.randomUUID()});
    } catch {
      setWarning('This programme needs supported exercises and valid prescriptions before it can be shared.');
    }
  }
  if (preview) return <>
    <Preview snapshot={preview.snapshot}/>
    <Copy>{preview.friends.length} invited {preview.friends.length===1?'friend':'friends'}{schedule?` · ${localTime(preview.starts_at)} · ${preview.minutes} min`:''}</Copy>
    {!!preview.message&&<Copy>{preview.message}</Copy>}
    <Status {...command} openCloud={openCloud}/>
    <Button primary label={command.error?'Retry sending':schedule?'Send training invitations':'Send programme'} disabled={command.busy}
      onPress={()=>void command.run(schedule?'schedule':'share',preview,done)}/>
    <Button label="Edit invitation" disabled={command.busy} onPress={()=>setPreview(null)}/>
  </>;
  return <>
    {routineId&&source?<Section title={source.name}/>:<Section title="Choose a programme">
      {!user.plan.length&&<Copy>Create or import a routine in Train to share it here.</Copy>}
      <View style={s.wrap}>{user.plan.map(routine=><Button compact key={routine.id} label={routine.name} selected={source?.id===routine.id}
        onPress={()=>change({routine:routine.id})}/>)}</View>
    </Section>}
    {schedule&&<Section title="Session details">
      <Field label="Session title (optional)" value={form.title} onChange={title=>change({title})} maxLength={100}/>
      <ScheduleFields values={form} change={change}/>
      <Field label="Estimated minutes" number value={form.minutes} onChange={minutes=>change({minutes})} maxLength={3}/>
    </Section>}
    <FriendChoices connect={connect} selected={selected} findFriends={findFriends} openCloud={openCloud}
      toggle={id=>setSelected(old=>old.includes(id)?old.filter(value=>value!==id):[...old,id])}/>
    <Field label={schedule?'Session notes (optional)':'Invitation message (optional)'} multiline maxLength={240}
      value={form.message} onChange={message=>change({message})}/>
    {!!warning&&<Copy>{warning}</Copy>}
    <Button primary label="Preview programme" disabled={!source||!selected.length} onPress={review}/>
  </>;
}

function SharedRoutines({api,open,importRoutine,user,sent}) {
  const {s} = useWorkoutTheme();
  const [direction,setDirection] = useState(sent?'sent':'received');
  return <>
    <Button primary label="Share a programme" icon="share-outline" onPress={()=>open('training-share')}/>
    {sent&&<Text accessibilityLiveRegion="polite" style={s.body}>Workout invitation sent.</Text>}
    <View style={s.wrap}>
      <Button compact label="Received" selected={direction==='received'} onPress={()=>setDirection('received')}/>
      <Button compact label="Sent" selected={direction==='sent'} onPress={()=>setDirection('sent')}/>
    </View>
    <RoutineList key={direction} api={api} direction={direction} importRoutine={importRoutine} user={user}/>
  </>;
}

function RoutineList({api,direction,importRoutine,user}) {
  const {s} = useWorkoutTheme();
  const page = usePage(api,direction);
  const light = useCommand(api);
  const [opened,setOpened] = useState(null);
  const [notice,setNotice] = useState('');
  return <>
    <Paging page={page}/><Status {...light}/>
    {!!notice&&<Text accessibilityLiveRegion="polite" style={s.body}>{notice}</Text>}
    {!page.items.length&&!page.busy&&!page.error&&<Copy>{direction==='received'?'No programme invitations yet.':'No sent programmes yet.'}</Copy>}
    {page.items.map(item=><View style={s.panel} key={item.id}><Section title={item.snapshot.name}>
      <Copy>{nickname(item.peer)} · {stateName(item.state)}</Copy>
      {!!item.message&&<Copy>{item.message}</Copy>}
      <Button compact label={opened===item.id?'Hide programme':'View programme'} onPress={()=>setOpened(opened===item.id?null:item.id)}/>
      {opened===item.id&&<>
        <Preview snapshot={item.snapshot}/>
        {item.state==='pending'&&<View style={s.wrap}>
          {direction==='received'?<>
            <Button compact primary label="Accept programme" disabled={light.busy} onPress={()=>void light.run('accept_share',{id:item.id},page.reload)}/>
            <Button compact label="Decline programme" disabled={light.busy} onPress={()=>void light.run('decline_share',{id:item.id},page.reload)}/>
          </>:<Button compact label="Cancel invitation" disabled={light.busy} onPress={()=>void light.run('cancel_share',{id:item.id},page.reload)}/>}
        </View>}
        {direction==='received'&&item.state==='accepted'&&<Button compact label={user.plan.some(r=>r.id==='shared-'+item.programme_id)?'In your library':'Import programme'}
          disabled={user.plan.some(r=>r.id==='shared-'+item.programme_id)} onPress={()=>Alert.alert('Import this programme?',
            'Your copy is editable in Train. Your loads and workout history stay yours.',[
              {text:'Cancel',style:'cancel'},{text:'Import',onPress:()=>{
                importRoutine(item.programme_id,item.snapshot);
                setNotice('Programme added to your Train library.');
              }},
            ])}/>}
      </>}
    </Section></View>)}
    <More page={page}/>
  </>;
}

function Sessions({api,open}) {
  const {s} = useWorkoutTheme();
  const page = usePage(api,'sessions');
  return <>
    <Button primary label="Schedule training" icon="calendar-outline" onPress={()=>open('training-schedule')}/>
    <Paging page={page}/>
    {!page.items.length&&!page.busy&&!page.error&&<Copy>Scheduled sessions and invitations will appear here.</Copy>}
    {page.items.map(item=><View style={s.panel} key={item.id}><Section title={item.title}>
      <Copy>{localTime(item.starts_at)} · {sessionLabel(item)}</Copy>
      <Button compact label="Open session" onPress={()=>open('training-session',{id:item.id})}/>
    </Section></View>)}
    <More page={page}/>
  </>;
}

function SessionDetails({id,api,user,importRoutine,start,refreshSummary}) {
  const {s} = useWorkoutTheme();
  const [item,setItem] = useState(null);
  const [edit,setEdit] = useState(null);
  const [warning,setWarning] = useState('');
  const [now,setNow] = useState(Date.now);
  const canLaunch = !!item&&T.canStart(item,now);
  const page = useCommand(api);
  const mutation = useCommand(api);
  function load(){void page.run('session',{id},value=>setItem(value.session));}
  useEffect(load,[id,api]);
  useEffect(()=>{
    if (!item) return;
    function check(){setNow(Date.now());}
    check();
    const timer=setInterval(check,30000);
    return ()=>clearInterval(timer);
  },[item]);
  function change(action,extra={}) {
    void mutation.run(action,{id,version:item.version,...extra},()=>{setEdit(null);load();refreshSummary();});
  }
  return <>
    <Status {...page} retry={load}/><Status {...mutation} retry={load}/>
    {!!item&&<>
      <Section title={item.title}>
        <Copy>{localTime(item.starts_at)} · {item.minutes} min · {sessionLabel(item,now)}</Copy>
        {!!item.message&&<Copy>{item.message}</Copy>}
        <Preview snapshot={item.snapshot}/>
      </Section>
      <Section title="Participants">
        {item.participants.map(p=><Copy key={p.self?'you':p.person.id}>{nickname(p.person)}{p.host?' · Organiser':''} · {p.completed?'Completed':stateName(p.state)}</Copy>)}
      </Section>
      {!item.cancelled&&<>
        {item.host?<View style={s.wrap}>
          <Button compact label="Reschedule" disabled={mutation.busy} onPress={()=>{setWarning('');setEdit(dateFields(item.starts_at));}}/>
          <Button compact danger label="Cancel session" disabled={mutation.busy} onPress={()=>Alert.alert('Cancel training?',
            'Invited friends will see the cancellation.',[{text:'Keep session',style:'cancel'},{text:'Cancel session',style:'destructive',onPress:()=>change('cancel_session')}])}/>
        </View>:item.state==='pending'&&<View style={s.wrap}>
          <Button compact primary label="Accept session" disabled={mutation.busy} onPress={()=>change('accept_session')}/>
          <Button compact label="Decline session" disabled={mutation.busy} onPress={()=>change('decline_session')}/>
        </View>}
        {!!edit&&<View style={s.panel}>
          <ScheduleFields values={edit} change={patch=>setEdit(old=>({...old,...patch}))}/>
          {!!warning&&<Copy>{warning}</Copy>}
          <Button compact label="Save new time" disabled={mutation.busy} onPress={()=>{
            const starts_at=T.localStart(edit.day,edit.time);
            if (!starts_at||Date.parse(starts_at)<=Date.now()) {setWarning('Choose a future local date and time.');return;}
            change('reschedule',{starts_at});
          }}/>
        </View>}
        {item.state==='accepted'&&<>
          <Button label={user.plan.some(r=>r.id==='shared-'+item.programme_id)?'Programme in library':'Save programme to Train'}
            disabled={user.plan.some(r=>r.id==='shared-'+item.programme_id)}
            onPress={()=>importRoutine(item.programme_id,item.snapshot)}/>
          <Button primary label="Start individual workout" disabled={!canLaunch||!!user.active&&user.active.id!=='training-'+item.id||
            user.history.some(w=>w.id==='training-'+item.id)} onPress={()=>start(item)}/>
          {!canLaunch&&!item.completed&&<Copy>Start from here within 30 minutes before the session or up to 24 hours after it. Save the programme to use it independently offline.</Copy>}
          {user.trainingPending?.[item.id]&&user.history.some(w=>w.id==='training-'+item.id)&&!item.completed&&
            <Copy>Your workout is saved. Session completion updates after cloud sync.</Copy>}
        </>}
      </>}
    </>}
  </>;
}

function ActivitySummary({summary}) {
  const labels = {'first-workout':'First logged workout','ten-workouts':'Ten logged workouts','four-workouts-28d':'Four logged workouts in 28 days'};
  return <Section title={summary.programme}>
    <Copy>{[summary.duration_ms==null?'':Math.round(summary.duration_ms/60000)+' min',
      summary.exercises+' exercises',summary.sets+' completed sets'].filter(Boolean).join(' · ')}</Copy>
    {!!summary.training&&<Copy>Training Together completion</Copy>}
    {summary.milestones?.map(id=>labels[id]?<Copy key={id}>{labels[id]}</Copy>:null)}
  </Section>;
}

function Publish({api,user,workoutId,fitnessProfile,privacy,openPrivacy,openCloud,done}) {
  const {s} = useWorkoutTheme();
  const [workout,setWorkout] = useState(workoutId||null);
  const [selection,setSelection] = useState({});
  const [preview,setPreview] = useState(null);
  const command = useCommand(api);
  if (!privacy.activity_sharing) return <Section title="Friends-only sharing">
    <Copy>Enable activity sharing in Social privacy. Each workout still needs its own confirmation.</Copy>
    <Button label="Open social privacy" onPress={openPrivacy}/>
  </Section>;
  if (!fitnessProfile) return <Section title="Sync your workout">
    <Copy>Connect this fitness profile to the cloud before sharing a completed workout.</Copy>
    <Button label="Open Cloud & Sync" icon="cloud-outline" onPress={openCloud}/>
  </Section>;
  const options = {fitness_profile:fitnessProfile,workout,...selection};
  const chosen = user.history.find(item=>item.id===workout);
  const picks = workoutId?[]:user.history.slice(-12).reverse();
  return <>
    {!chosen&&<Copy>Choose a completed workout from this profile. Older workouts can be shared from Progress.</Copy>}
    {!!picks.length&&<View style={s.wrap}>{picks.map(item=><Button compact key={item.id} label={item.name+' · '+item.date} disabled={command.busy}
      selected={workout===item.id} onPress={()=>{setWorkout(item.id);setPreview(null);}}/>)}</View>}
    {!!chosen&&<>
      <Copy>Friends will see only the details in the preview.</Copy>
      <View style={s.wrap}>{[['achievements','Selected achievements'],['milestones','Training milestone'],['session','Shared training completion']]
        .map(([key,label])=><Button compact key={key} label={label} disabled={command.busy} selected={!!selection[key]}
          onPress={()=>{setPreview(null);setSelection(old=>({...old,[key]:!old[key]}));}}/>)}</View>
      <Button label="Preview activity" disabled={command.busy} onPress={()=>void command.run('preview',options,data=>setPreview(data.summary))}/>
    </>}
    {!!preview&&<View style={s.panel}><ActivitySummary summary={preview}/>
      <Button primary label="Publish to friends" disabled={command.busy} onPress={()=>void command.run('publish',{...options,approved:preview},done)}/>
    </View>}
    <Status {...command} openCloud={openCloud}/>
  </>;
}

function Activity({api,open}) {
  const {s} = useWorkoutTheme();
  const page = usePage(api,'activity');
  const mutation = useCommand(api);
  return <>
    <Button primary label="Share a workout" onPress={()=>open('training-publish')}/>
    <Paging page={page}/><Status {...mutation}/>
    {!page.items.length&&!page.busy&&!page.error&&<Copy>Workouts you and your friends choose to share will appear here.</Copy>}
    {page.items.map(row=><View style={s.panel} key={row.id}>
      <Copy>{nickname(row.actor)} · {localTime(row.created_at)}</Copy>
      <ActivitySummary summary={row.summary}/>
      <View style={s.wrap}>
        {row.mine?<Button compact danger label="Remove activity" disabled={mutation.busy} onPress={()=>Alert.alert('Remove this activity?',
          'The private workout stays in your history.',[{text:'Cancel',style:'cancel'},{text:'Remove',style:'destructive',
            onPress:()=>void mutation.run('retract',{id:row.id},()=>page.drop(row.id))}])}/>:
          [['like','Like','likes'],['celebrate','Celebrate','celebrates']].map(([key,label,count])=><Button compact key={key}
            disabled={mutation.busy||page.busy} label={`${label} · ${row[count]}`} selected={row.mine_reaction===key}
            onPress={()=>{
              const next=row.mine_reaction===key?null:key;
              page.replace(T.react(row,next));
              void mutation.run('react',{id:row.id,reaction:next},undefined,()=>page.replace(row));
            }}/>)}
      </View>
      {row.mine&&<Copy>{row.likes} likes · {row.celebrates} celebrations</Copy>}
    </View>)}
    <More page={page}/>
  </>;
}

const notices = {routine_invited:'Programme invitation',routine_accepted:'Programme accepted',session_invited:'Training invitation',
  session_upcoming:'Training starts soon',session_rescheduled:'Training rescheduled',session_cancelled:'Training cancelled',activity_reacted:'Reaction to your activity'};

function Inbox({api,open,unread,refreshSummary,reminders,toggleReminders}) {
  const {s} = useWorkoutTheme();
  const page = usePage(api,'inbox');
  const command = useCommand(api);
  return <>
    <Copy>{unread>=100?'99+':unread} unread</Copy>
    <Button label={reminders?'Turn off training reminders':'Enable training reminders'} onPress={toggleReminders}/>
    <Copy>Upcoming session reminders are scheduled on this device with notification permission.</Copy>
    <Paging page={page}/><Status {...command}/>
    {!page.items.length&&!page.busy&&!page.error&&<Copy>No social notifications yet.</Copy>}
    {page.items.map(item=><View key={item.id} style={s.panel}><Section title={notices[item.kind]}>
      <Copy>{nickname(item.actor)} · {localTime(item.created_at)}{item.read?'':' · Unread'}</Copy>
      <View style={s.wrap}>
        {item.session_id&&<Button compact label="Open session" onPress={()=>open('training-session',{id:item.session_id})}/>}
        <Button compact label={item.read?'Mark unread':'Mark read'} disabled={command.busy} onPress={()=>{
          void command.run(item.read?'unread':'read',{id:item.id},()=>{page.replace({...item,read:!item.read});refreshSummary();});
        }}/>
      </View>
    </Section></View>)}
    <More page={page}/>
  </>;
}

export function TrainingScreens({route,api,connect,privacy,user,fitnessProfile,go,importRoutine,start,summary,refreshSummary,
  toggleReminders,openCloud,findFriends,openPrivacy}) {
  const common = {api,user,open:go,importRoutine,start,refreshSummary,openCloud};
  if (route.page==='training-routines') return <SharedRoutines {...common} sent={route.sent}/>;
  if (route.page==='training-sessions') return <Sessions {...common}/>;
  if (route.page==='training-session') return <SessionDetails {...common} id={route.id}/>;
  if (route.page==='training-activity') return <Activity {...common}/>;
  if (route.page==='training-inbox') return <Inbox {...common} unread={summary?.unread||0} reminders={user.trainingReminders}
    toggleReminders={toggleReminders}/>;
  if (route.page==='training-publish') return <TrainingAccess api={api} openCloud={openCloud}>
    <Publish {...common} privacy={privacy} workoutId={route.workout} openPrivacy={openPrivacy}
      fitnessProfile={fitnessProfile} done={()=>go('training-activity',{from:'home'})}/>
  </TrainingAccess>;
  const schedule = route.page==='training-schedule';
  return <TrainingAccess api={api} openCloud={openCloud}>
    <Compose {...common} connect={connect} schedule={schedule} routineId={route.routine} findFriends={findFriends}
      done={()=>{refreshSummary();go(schedule?'training-sessions':'training-routines',{from:'home',sent:!schedule});}}/>
  </TrainingAccess>;
}
