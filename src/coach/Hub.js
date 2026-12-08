import { Disclosure } from '../design/Disclosure';
import React,{useEffect,useMemo,useState} from 'react';
import { Alert,AppState,Linking,Modal,ScrollView,Text,View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useWorkoutTheme, Button,Enter,Field,Sheet,feedback,palette,s } from '../workouts/ui';

const E=require('../engine');
const D=require('../nutrition/diary');
const C=require('./context');
const R=require('./rules');
const A=require('./actions');
const S=require('./storage');
const {offlineProvider,prompts}=require('./provider');

export function CoachEntry({onOpen}){
  const { s, palette } = useWorkoutTheme();

  return <LinearGradient colors={[palette.hero,palette.heroEnd]} style={[s.hero,{padding:14}]}>
    <View style={s.row}><View style={s.flex}><Text style={s.kicker}>FORMFIT COACH</Text>
      <Text style={s.heading}>Today’s briefing</Text></View>
      <Button compact primary label="Open coach" icon="chatbubble-ellipses-outline" onPress={onOpen} /></View>
  </LinearGradient>;
}

function Card({rec,date,update,onAction,compact=false,readOnly=false}){
  const { s, palette } = useWorkoutTheme();

  return <View style={[s.panel,rec.category==='safety'&&{borderColor:palette.red}]}>
    <Text style={s.kicker}>{rec.category.toUpperCase()} · {rec.confidence}</Text>
    <Text style={s.heading}>{rec.title}</Text><Text style={s.body}>{rec.explanation}</Text>
    {!!rec.evidence.length&&<Disclosure title="Why this suggestion"><Text style={s.muted}>{rec.evidence.join(' · ')}</Text></Disclosure>}
    {rec.key==='urgent'&&rec.expires>=date&&<Button primary label="Call 000 in Australia" onPress={()=>Linking.openURL('tel:000').catch(()=>Alert.alert('Call 000 from your phone'))} />}
    {!!rec.action&&rec.expires>=date&&!readOnly&&<Button compact primary label={['session','program','schedule','replace'].includes(rec.action.kind)?'Review proposed change':
      rec.action.kind==='guide'?'Open exercise guide':rec.action.kind==='skill'?'Open skill practice':'Open '+(rec.action.section||rec.action.target)}
      onPress={()=>onAction(rec.action,rec)} />}
    {!compact&&rec.category!=='safety'&&rec.expires>=date&&<View style={s.wrap}>
      {S.feedback.slice(0,6).map(value=><Button key={value} compact label={value} onPress={()=>update(user=>S.decide(user,rec,value,date))} />)}
    </View>}
  </View>;
}

function PlanList({data}){
  const { s } = useWorkoutTheme();

  if(!data)return null;
  if(data.profile)return <>
    <Text style={s.body}>{data.profile.days} days · {data.profile.minutes} min · {data.profile.equipment} · {data.profile.goal}</Text>
    {data.plan.map(routine=><Text key={routine.id} style={s.muted}>{routine.name} · {routine.exercises.map(item=>E.exercise(item.id)?.name||item.id).join(', ')}</Text>)}
    <Text style={s.muted}>Scheduled slot · {data.workoutSchedule?.date||'None'}</Text>
  </>;
  if(Object.hasOwn(data,'active'))return data.active?<>
    <Text style={s.body}>{data.active.name}</Text>
    {data.active.entries.map((entry,index)=><Text key={entry.entryId||index} style={s.muted}>
      {E.exercise(entry.id)?.name||entry.id} · {entry.sets.filter(set=>set.done).length} completed · {entry.sets.filter(set=>!set.done).length} remaining
      {entry.sets.some(set=>!set.done)?' · targets '+entry.sets.filter(set=>!set.done).map(set=>set.reps).join(', '):''}
    </Text>)}
  </>:<Text style={s.muted}>No active session</Text>;
  return <Text style={s.body}>{data.workoutSchedule?.date||'No scheduled slot'}</Text>;
}

function Proposal({user,ctx,draft,setDraft,rec,update,close}){
  const { s } = useWorkoutTheme();

  const [preview,setPreview]=useState(null);
  const [notice,setNotice]=useState('');
  const patch=change=>{setDraft(current=>({...current,...change}));setPreview(null);setNotice('');};
  const kind=draft.kind;
  const current=user.active?.entries.find(entry=>entry.entryId===draft.entryId);
  const filter=(items,key,label=String)=><View style={s.wrap}>{items.map(item=><Button key={item} compact label={label(item)} selected={draft[key]===item}
    onPress={()=>patch({[key]:item})} />)}</View>;
  const chooseRoutine=()=>!user.active&&<View style={s.wrap}>{user.plan.filter(item=>item.exercises.length).map(item=><Button key={item.id} compact
    label={item.name} selected={draft.routineId===item.id} onPress={()=>patch({routineId:item.id})} />)}</View>;
  const targetBefore=preview?.kind==='program'?E.targets(preview.before.profile,user.nutrition?.targets,user.nutrition?.context):null;
  const targetAfter=preview?.kind==='program'?E.targets(preview.after.profile,user.nutrition?.targets,user.nutrition?.context):null;
  function build(){
    const result=A.preview(user,draft,ctx.date,Date.now());
    if(result.error){setNotice(result.error);return;}
    setPreview(result);setNotice('');
  }
  function confirm(){
    const now=Date.now();
    const result=A.accept(user,preview,now);
    if(result.error){setNotice(result.error);setPreview(null);return;}
    update(current=>{
      const next=A.accept(current,preview,now);
      return next.user?(rec?S.decide(next.user,rec,'Accepted',ctx.date):next.user):current;
    });
    feedback(true);close('Adjustment confirmed. You can undo it if the plan or session has not changed.');
  }
  return <Sheet bottom title="Review an adjustment" close={()=>close()}>
    {!!rec&&<Text style={s.body}>{rec.explanation}</Text>}
    {filter(['program','schedule','session','replace'],'kind',value=>({program:'Programme',schedule:'Schedule',session:'Workout',replace:'Replacement'})[value])}
    {kind==='program'&&<>
      <View style={s.wrap}><Field label="Sessions per week" number value={draft.days} onChange={days=>patch({days})} />
        <Field label="Minutes available" number value={draft.minutes} onChange={minutes=>patch({minutes})} /></View>
      {filter(A.equipment,'equipment')}
      {filter(Object.keys(C.strategies),'goal')}
      <Text style={s.muted}>Optional movement to avoid in the generated programme</Text>
      {filter(['',...new Set(user.plan.flatMap(item=>item.exercises.map(value=>value.id)))],'exclude',value=>E.exercise(value)?.name||'No exclusion')}
    </>}
    {kind==='schedule'&&<Field label="Move to date (YYYY-MM-DD)" value={draft.date} onChange={date=>patch({date})} />}
    {kind==='session'&&<>
      {chooseRoutine()}{filter(['short','busy','recovery'],'mode',value=>({short:'Shorter',busy:'Busy gym',recovery:'Recovery'})[value])}
      {draft.mode==='short'&&<Field label="Session budget (minutes)" number value={draft.minutes} onChange={minutes=>patch({minutes})} />}
      {draft.mode==='busy'&&<View style={s.wrap}>{A.gyms.map(item=><Button key={item} compact label={item} selected={draft.available.includes(item)}
        onPress={()=>patch({available:draft.available.includes(item)?draft.available.filter(value=>value!==item):[...draft.available,item]})} />)}</View>}
    </>}
    {kind==='replace'&&<>
      {!user.active&&<Text style={s.muted}>Open Train and start a workout before replacing a movement.</Text>}
      <View style={s.wrap}>{user.active?.entries.map((entry,index)=><Button key={entry.entryId||index} compact
        label={E.exercise(entry.id)?.name||entry.id} selected={draft.entryId===entry.entryId} onPress={()=>patch({entryId:entry.entryId,exerciseId:null})} />)}</View>
      {!!current&&filter(A.replacements(user,current.id)
        .slice(0,10).map(item=>item.id),'exerciseId',id=>E.exercise(id).name)}
    </>}
    {!!notice&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{notice}</Text>}
    {!preview&&<Button primary label="Preview change" onPress={build} />}
    {!!preview&&<>
      <Text style={s.heading}>Current</Text><PlanList data={preview.before} />
      <Text style={s.heading}>Proposed</Text><PlanList data={preview.after} />
      <Text style={s.body}>{preview.impact}</Text>
      {targetBefore&&targetAfter&&['kcal','protein','carbs','fat'].some(key=>targetBefore[key]!==targetAfter[key])&&
        <Text style={s.muted}>Calculated targets change from {targetBefore.kcal??'paused'} to {targetAfter.kcal??'paused'} kcal/day.
          {' '}Proposed macros are {targetAfter.protein??'—'} g protein, {targetAfter.carbs??'—'} g carbs and {targetAfter.fat??'—'} g fat. Confirming applies these calculated targets.</Text>}
      <Button primary label="Confirm adjustment" onPress={confirm} />
      <Button compact label="Modify proposal" onPress={()=>setPreview(null)} />
    </>}
    <Button compact label="Reject change" onPress={()=>{if(rec)update(current=>S.decide(current,rec,'Rejected',ctx.date));close('Proposal rejected.');}} />
  </Sheet>;
}

export function CoachHub({user,health,initial='Briefing',update,close,navigate}){
  const { s, palette } = useWorkoutTheme();

  const [view,setView]=useState(initial);
  const [today,setToday]=useState(E.dateKey);
  const [question,setQuestion]=useState('');
  const [period,setPeriod]=useState(7);
  const [offset,setOffset]=useState(0);
  const [draft,setDraft]=useState(null);
  const [rec,setRec]=useState(null);
  const [notice,setNotice]=useState('');
  const preferences=C.prefs(user);
  useEffect(()=>{
    const tick=()=>setToday(E.dateKey());
    const listener=AppState.addEventListener('change',state=>{if(state==='active')tick();});
    const timer=setInterval(tick,30000);
    return ()=>{listener.remove();clearInterval(timer);};
  },[]);
  const ctx=useMemo(()=>C.build(user,today,7,health),[user,today,health]);
  const brief=useMemo(()=>offlineProvider.brief(user,ctx),[user,ctx]);
  const reviewDate=D.dateShift(today,-offset*period);
  const reviewCtx=useMemo(()=>view==='Review'?C.build(user,reviewDate,period,health):null,[user,reviewDate,period,view,health]);
  const report=useMemo(()=>reviewCtx?offlineProvider.review(user,reviewCtx):null,[user,reviewCtx]);
  const safety=R.safety(ctx);
  const conversation=user.coach?.conversation||[];
  const shown=view==='Briefing'&&preferences.briefing?brief.cards:view==='Review'&&preferences.weekly&&!offset?report?.cards||[]:[];
  const seenKey=shown.map(item=>item.id).join('|');
  useEffect(()=>{if(seenKey)update(current=>S.remember(current,shown));},[user.id,seenKey]);
  function open(input,source){
    // Stale chat cards are filtered in the UI and the executor independently validates changes.
    if(ctx.caution==='urgent'||ctx.caution==='pain'&&input.kind!=='route')return;
    if(['route','guide','skill'].includes(input.kind)){navigate(input);return;}
    setRec(source||null);
    setDraft({days:user.profile.days,minutes:user.profile.minutes,equipment:user.profile.equipment,goal:user.profile.goal,exclude:'',
      date:D.dateShift(today,1),mode:'short',routineId:ctx.plan.routine?.id,...input,
      equipment:Array.isArray(input.equipment)?user.profile.equipment:input.equipment||user.profile.equipment,
      available:Array.isArray(input.equipment)?input.equipment:A.gyms.filter(item=>item!=='Machine')});
  }
  function ask(text,intent){
    if(!text.trim())return;
    const response=offlineProvider.respond(user,ctx,text,intent);
    update(current=>S.saveExchange(current,text,response,today));
    setQuestion('');setView('Ask');
  }
  const confirmClear=scope=>Alert.alert(scope==='all'?'Reset coach settings and history?':'Clear coach conversations?',
    'Fitness records are kept.',[{text:'Cancel'},{text:'Clear',style:'destructive',onPress:()=>update(current=>S.clear(current,scope))}]);
  return <Modal visible presentationStyle="fullScreen" onRequestClose={close}><SafeAreaView style={s.full}>
    <View style={s.sheetHeader}><Text accessibilityRole="header" style={[s.heading,s.flex]}>FormFit Coach</Text>
      <Button compact icon="close" accessibilityLabel="Close coach" onPress={close} /></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheet}><Enter>
      <Text style={s.kicker}>OFFLINE · RULE-BASED</Text>
      <View style={s.wrap}>{['Briefing','Ask','Review','Adjust','History','Settings'].map(tab=><Button key={tab} compact label={tab} selected={view===tab} onPress={()=>{setView(tab);setNotice('');}} />)}</View>
      {!!notice&&<Text style={s.body} accessibilityLiveRegion="polite">{notice}</Text>}
      {!!safety&&<Card rec={safety} date={today} compact update={update} onAction={open} />}
      {view==='Briefing'&&<>
        {ctx.healthContext&&ctx.caution!=='urgent'&&<View style={s.panel}>
          <Text style={s.heading}>Connected activity</Text>
          <Text style={s.body}>{ctx.healthContext.steps.value==null?'Steps unavailable':`${ctx.healthContext.steps.value.toLocaleString()} steps · ${ctx.healthContext.steps.source}`}</Text>
          {preferences.recovery&&ctx.healthContext.sleep&&<Text style={s.muted}>Health Connect recorded a {ctx.healthContext.sleep.value.toFixed(1)} h session. Compare it with how you feel in your manual recovery check-in before planning effort.</Text>}
        </View>}
        <LinearGradient colors={[palette.hero,palette.heroEnd]} style={s.hero}>
          <Text style={s.kicker}>{today}</Text><Text accessibilityRole="header" style={s.title}>Your daily briefing</Text>
          {preferences.briefing&&ctx.caution!=='urgent'&&<><Text style={s.heading}>{brief.plan}</Text>
            <Text style={s.body}>{brief.focus}</Text>{preferences.tone==='Supportive'&&<Text style={s.muted}>Choose one priority that fits your day.</Text>}<Text style={s.muted}>Informal readiness · {brief.readiness}</Text>
            {!!brief.pending&&<Text style={s.muted}>{brief.pending}</Text>}</>}
          {!preferences.briefing&&<Text style={s.muted}>Briefing is hidden in settings.</Text>}
        </LinearGradient>
        {preferences.briefing&&brief.cards.filter(card=>card.category!=='safety').map(card=><Card key={card.id} rec={card} date={today} update={update} onAction={open} />)}
        {preferences.reminders&&ctx.caution!=='urgent'&&Object.values(user.coach?.decisions||{}).some(item=>item.until===today)&&
          <Text style={s.muted}>A snoozed suggestion is eligible to appear again today.</Text>}
        <Button compact label="Ask a question" onPress={()=>setView('Ask')} />
      </>}
      {view==='Ask'&&<>
        <Text style={s.muted}>Choose a prompt or ask in your own words. This coach recognises a limited set of topics.</Text>
        <View style={s.wrap}>{prompts.map(([id,label])=><Button key={id} compact label={label} onPress={()=>ask(label,id)} />)}</View>
        <Field label="Your question" value={question} maxLength={500} multiline onChange={setQuestion} />
        <Button primary label="Ask coach" disabled={!question.trim()} onPress={()=>ask(question)} />
        {conversation.slice(-6).reverse().map(exchange=><View key={exchange.id} style={s.panel}>
          <Text style={s.kicker}>YOU · {exchange.date}</Text><Text style={s.heading}>{exchange.question}</Text>
          <Text style={s.body}>{exchange.text}</Text>
          {exchange.cards.filter(item=>item.category==='safety'||ctx.caution!=='urgent').map(card=><Card key={card.id} rec={card} date={today} update={update} onAction={open}
            compact readOnly={ctx.caution==='pain'&&card.category!=='safety'} />)}
        </View>)}
      </>}
      {view==='Review'&&preferences.weekly&&ctx.caution!=='urgent'&&report&&<>
        <View style={s.wrap}>{[7,30].map(days=><Button key={days} compact label={days===7?'Weekly':'30 days'} selected={period===days} onPress={()=>{setPeriod(days);setOffset(0);}} />)}</View>
        <View style={s.row}><Button compact label="Previous" onPress={()=>setOffset(value=>value+1)} />
          <Text style={[s.body,s.flex]}>{D.dateShift(today,-offset*period)}</Text>
          <Button compact label="Next" disabled={!offset} onPress={()=>setOffset(value=>value-1)} /></View>
        <View style={s.panel}><Text style={s.heading}>{report.title}</Text>{report.notes.map(note=><Text key={note} style={s.body}>{note}</Text>)}</View>
        {reviewCtx.healthContext&&<Text style={s.muted}>Health Connect in this review window · {reviewCtx.healthContext.movementDays} days with step records · {reviewCtx.healthContext.sleepNights} nights with recorded sleep sessions.</Text>}
        {offset===0&&report.cards.filter(card=>card.category!=='safety').map(card=><Card key={card.id} rec={card} date={today} update={update} onAction={open} />)}
      </>}
      {view==='Review'&&!preferences.weekly&&<Text style={s.muted}>Reviews are hidden in settings.</Text>}
      {view==='Adjust'&&<>
        <Text style={s.body}>Review the current and proposed plan before confirming a change.</Text>
        <View style={s.wrap}>{[['program','Edit programme'],['schedule','Move scheduled workout'],['session','Adjust a session'],['replace','Replace an exercise']].map(([kind,label])=>
          <Button key={kind} compact label={label} disabled={['urgent','pain'].includes(ctx.caution)} onPress={()=>open({kind})} />)}</View>
        {!!user.coach?.undo&&<Button label="Undo last adjustment" onPress={()=>{const result=A.undo(user);if(result.error){setNotice(result.error);return;}
          update(current=>A.undo(current).user||current);setNotice('Previous plan restored.');}} />}
      </>}
      {view==='History'&&<>
        <Text style={s.heading}>Recently shown recommendations</Text>
        {(user.coach?.recommendations||[]).slice(-12).reverse().map(item=>
          <Text key={item.id} style={s.body}>{item.created} · {item.title}</Text>)}
        <Text style={s.heading}>Recommendation feedback</Text>
        {Object.values(user.coach?.decisions||{}).slice(-20).reverse().map((item,index)=>
          <Text key={item.key+'/'+item.date+'/'+index} style={s.body}>{item.date} · {item.title} · {item.status||item.feedback||'Snoozed'}</Text>)}
        <Text style={s.heading}>Conversations</Text>
        {conversation.length?conversation.slice().reverse().map(item=><View key={item.id} style={s.rule}>
          <Text style={s.muted}>{item.date} · {item.question}</Text><Text style={s.body}>{item.text}</Text>
        </View>):<Text style={s.muted}>No saved conversations.</Text>}
        <Button compact label="Clear conversations" onPress={()=>confirmClear('conversation')} />
      </>}
      {view==='Settings'&&<>
        <Text style={s.heading}>Coaching preferences</Text>
        <View style={s.wrap}>{['Daily','Weekly','On demand'].map(frequency=><Button compact key={frequency} label={frequency} selected={preferences.frequency===frequency}
          onPress={()=>update(current=>S.setPreferences(current,{frequency}))} />)}</View>
        <View style={s.wrap}>{['Supportive','Direct'].map(tone=><Button compact key={tone} label={tone} selected={preferences.tone===tone}
          onPress={()=>update(current=>S.setPreferences(current,{tone}))} />)}</View>
        <View style={s.wrap}>{['training','nutrition','recovery','skills','briefing','weekly','gamification','reminders'].map(key=>
          <Button compact key={key} label={key} selected={preferences[key]} onPress={()=>update(current=>S.setPreferences(current,{[key]:!preferences[key]}))} />)}</View>
        <Text style={s.muted}>Coach reminders appear here. Manage Android notifications through the reminder control centre in Profile.</Text>
        <Text style={s.heading}>Optional break context</Text>
        <View style={s.wrap}>{S.breakReasons.map(reason=><Button compact key={reason} label={reason} selected={user.coach?.break?.reason===reason}
          onPress={()=>update(current=>S.setBreak(current,reason,today))} />)}</View>
        {!!user.coach?.break&&<Button compact label="Clear break context" onPress={()=>update(current=>S.setBreak(current,null,today))} />}
        {!!user.coach?.safety?.[today]&&<Button compact label="Clear an incorrectly recorded coach flag" onPress={()=>Alert.alert('Clear this flag?',
          'Clear it only if you entered it by mistake. Recovery and workout flags remain in their original records.',
          [{text:'Cancel'},{text:'Clear flag',onPress:()=>update(current=>S.clearSafety(current,today))}])} />}
        <Button danger label="Reset coach history and preferences" onPress={()=>confirmClear('all')} />
      </>}
    </Enter></ScrollView>
    {!!draft&&<Proposal user={user} ctx={ctx} draft={draft.kind==='session'&&draft.mode==='busy'?{...draft,equipment:draft.available}:draft}
      setDraft={setDraft} rec={rec} update={update} close={message=>{setDraft(null);setRec(null);if(message)setNotice(message);}} />}
  </SafeAreaView></Modal>;
}
