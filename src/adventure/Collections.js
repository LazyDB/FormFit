import React,{useState} from 'react';
import { Alert, View } from 'react-native';
import { Text } from '../design/Text';
import { useWorkoutTheme, Field,s } from '../workouts/ui';
import { Emblem,GameButton,SkillGraph,XPBar,pulse } from './Visuals';

const E=require('../engine');
const A=require('./state');
const D=require('./definitions');
const S=require('./skills');
const Q=require('./quests');
const C=require('./periods');
const V=require('./evidence');
const labels={reps:'controlled reps in one set',minutes:'minutes in one set',seconds:'seconds in one hold',distance:'km in one entry',zeroAssist:'reps with 0 kg logged assistance'};

function manualNote(rule){
  return rule.manual==='review'?'I reviewed my weekly report':rule.manual==='prep'?'I prepared a meal':'I completed gentle recovery';
}
export function QuestCard({quest,user,status,update,go,clock,compact}){
  const { s } = useWorkoutTheme();

  const rule=Q.ruleFor(quest);
  const settings=user.adventure.settings;
  if(!rule)return null;
  const canAct=!quest.expired&&!quest.abandoned&&!quest.earned&&(!quest.until||status.today>=quest.until)&&!status.paused;
  let tag=quest.abandoned?'Closed':quest.earned?'Complete':quest.expired?'Expired':quest.until&&status.today<quest.until?`Postponed to ${quest.until}`:'Active';
  const recovery=E.getDay(user,status.today);
  const caution=Q.keepEasy(recovery);
  const movement=Q.movementQuest(quest.rule);
  return <View style={s.panel}>
    <Text style={s.kicker}>{quest.kind.toUpperCase()} · {tag}{settings.showXP?` · ${D.questRewards[quest.kind]} XP`:''}</Text>
    <Text style={s.heading}>{rule.name}</Text>
    {!compact&&<Text style={s.muted}>{rule.detail}</Text>}
    <XPBar value={quest.progress/quest.target} settings={settings} color={quest.earned?'#D1FF63':'#6EE9E4'} label={rule.name} />
    <Text style={s.muted}>{Math.round(quest.progress*100)/100}/{quest.target} · through {quest.end}
      {rule.manual?' · self-report available':''}</Text>
    {canAct&&<View style={s.wrap}>
      {caution&&movement?<Text style={s.muted}>Keep today easy. This can wait.</Text>:<GameButton settings={settings} label={rule.route==='Today'?'Open Today':`Open ${rule.route}`}
        onPress={()=>go(rule.route)} />}
      {!!rule.manual&&<GameButton settings={settings} label={manualNote(rule)} onPress={()=>{
        if(rule.manual==='review'&&!V.score(status.evidence,'habitDays',C.period('weekly',status.today))){
          Alert.alert('A review needs a logged habit','Record a workout, recovery or nutrition habit first.');return;
        }
        update(current=>A.activity(current,{type:rule.manual},clock()));
        pulse(settings,true);
      }} />}
      {quest.kind==='personal'&&<>
        <GameButton settings={settings} label="Postpone one week" onPress={()=>update(current=>({...current,adventure:Q.personalAction(current.adventure,quest.id,'postpone',status.today)}))} />
        <GameButton settings={settings} label="Leave challenge" onPress={()=>update(current=>({...current,adventure:Q.personalAction(current.adventure,quest.id,'abandon',status.today)}))} />
      </>}
    </View>}
  </View>;
}
export function Quests({user,status,update,go,clock}){
  const { s } = useWorkoutTheme();

  const [tab,setTab]=useState('daily');
  const [challenge,setChallenge]=useState('');
  const [distance,setDistance]=useState('1');
  const [error,setError]=useState('');
  const [limit,setLimit]=useState(12);
  const settings=user.adventure.settings;
  const options=['daily','weekly','monthly','personal','history'];
  const current=status.quests.filter(item=>tab==='history'?item.expired||item.earned||item.abandoned:
    item.kind===tab && (tab==='personal'||C.inWindow(status.today,item)));
  const list=tab==='history'?[...current].sort((a,b)=>b.end.localeCompare(a.end)):current;
  return <View style={s.stack}>
    <Text style={s.title}>Quests</Text>
    <View style={s.wrap}>{options.map(item=><GameButton settings={settings} key={item} label={item[0].toUpperCase()+item.slice(1)} selected={tab===item} onPress={()=>{setTab(item);setLimit(12);}} />)}</View>
    {status.paused&&<Text style={s.muted}>Your break is active. Quests do not require anything today.</Text>}
    {!current.length&&<Text style={s.muted}>No quests in this view.</Text>}
    {list.slice(0,limit).map(quest=><QuestCard key={quest.id} quest={quest} user={user} status={status} update={update} go={go} clock={clock} />)}
    {list.length>limit&&<GameButton settings={settings} label="Show older quests" onPress={()=>setLimit(value=>value+12)} />}
    {tab==='personal'&&<View style={s.panel}>
      <Text style={s.heading}>Choose a personal challenge</Text>
      <Text style={s.muted}>Work at your own pace. You can postpone or leave a challenge at any time.</Text>
      <View style={s.wrap}>{Object.entries(Q.personalRules).map(([key,value])=>
        <GameButton settings={settings} key={key} label={value.name} selected={challenge===key} onPress={()=>{setChallenge(key);setError('');}} />)}</View>
      {challenge==='distance'&&<Field label="Total distance goal (km)" number value={distance} onChange={setDistance} />}
      {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
      <GameButton settings={settings} primary label="Start challenge" disabled={!challenge||status.paused} onPress={()=>{
        const next=Q.addPersonal(user.adventure,challenge,distance,status.today);
        if(next===user.adventure)return setError('Choose a goal from 0.1 to 10 km, or finish the matching active challenge.');
        update(current=>({...current,adventure:Q.addPersonal(current.adventure,challenge,distance,status.today)}));
        setChallenge('');setError('');
      }} />
    </View>}
  </View>;
}

export function Skills({user,status,update,guide,practice,initialTree,initialSkill}){
  const { s } = useWorkoutTheme();

  const settings=user.adventure.settings;
  const preferences=settings.trees;
  const [tree,setTree]=useState(initialTree||preferences[0]||'push');
  const [selected,setSelected]=useState(()=>S.index.get(initialSkill)||null);
  const [confirm,setConfirm]=useState(false);
  const states=status.evidence.states;
  const node=selected;
  const state=node?states[node.id]:null;
  const movement=node&&S.allowedExercise(user.profile,node);
  const today=E.getDay(user,status.today);
  const canPractise=state?.available&&!!movement&&node.metric!=='zeroAssist'&&!status.paused&&!Q.keepEasy(today);
  return <View style={s.stack}>
    <Text style={s.title}>Skill trees</Text>
    <View style={s.wrap}>{S.trees.map(item=><GameButton settings={settings} key={item.id} label={item.label} selected={tree===item.id}
      onPress={()=>{setTree(item.id);setSelected(null);setConfirm(false);}} />)}</View>
    <SkillGraph key={tree} tree={tree} states={states} settings={settings} onSelect={value=>{setSelected(value);setConfirm(false);}} />
    {!!node&&<View style={s.panel}>
      <Text style={s.kicker}>{node.difficulty.toUpperCase()} · {state.done?'VERIFIED':state.available?'AVAILABLE':'LOCKED'}</Text>
      <Text style={s.heading}>{node.name}</Text>
      <Text style={s.body}>{node.instructions}</Text>
      <Text style={s.muted}>Target · {node.target} {labels[node.metric]}{settings.showXP?` · ${node.reward} XP`:''}</Text>
      <XPBar value={state.progress/node.target} settings={settings} label={node.name} />
      <Text style={s.muted}>{state.progress}/{node.target}{state.date?` · verified ${state.date}`:''}</Text>
      {!!node.requires.length&&<Text style={s.muted}>Previous stages · {node.requires.map(group=>group.map(id=>S.index.get(id)?.name).join(' or ')).join(', ')}</Text>}
      {user.adventure.ability[node.tree]===node.id&&<Text style={s.muted}>Self-selected starting point. Completion still needs a recorded set.</Text>}
      <View style={s.wrap}>{node.exercises.map(id=><GameButton settings={settings} key={id} label={E.exercise(id)?.name||id} onPress={()=>guide(id)} />)}</View>
      {!state.available&&<GameButton settings={settings} label="This matches my starting ability" onPress={()=>setConfirm(value=>!value)} />}
      {confirm&&<View style={s.rule}><Text style={s.muted}>Choose a movement you can perform comfortably. This sets your entry point without marking earlier stages complete.</Text>
        <GameButton settings={settings} label="Use this starting stage" onPress={()=>{update(current=>A.selectAbility(current,node.id));setConfirm(false);}} />
      </View>}
      <GameButton settings={settings} primary label="Start a short practice" disabled={!canPractise||!!user.active} onPress={()=>practice(node.id)} />
      {!!user.active&&<Text style={s.muted}>Finish or discard your current workout before starting practice.</Text>}
      {!movement&&<Text style={s.muted}>This stage requires equipment outside your current profile setup.</Text>}
      {node.metric==='zeroAssist'&&<Text style={s.muted}>This stage uses an existing logged 0 kg assistance set.</Text>}
    </View>}
    <Text style={s.muted}>Skill stages are optional. Use the easiest comfortable variation and stop before form breaks.</Text>
  </View>;
}

const tierColors={Bronze:'#E2AD8A',Silver:'#C0D3E5',Gold:'#FFD27D',Special:'#B1A0F5'};
export function Trophies({user,status}){
  const { s } = useWorkoutTheme();

  const [category,setCategory]=useState('All');
  const [unlocked,setUnlocked]=useState(false);
  const [selected,setSelected]=useState('');
  const [limit,setLimit]=useState(12);
  const settings=user.adventure.settings;
  const categories=['All',...new Set(D.catalog.map(item=>item.category))];
  const list=status.trophies.filter(item=>(category==='All'||item.category===category)&&(!unlocked||item.earnedDate));
  return <View style={s.stack}>
    <Text style={s.title}>Trophy cabinet</Text>
    <Text style={s.muted}>{status.trophies.filter(item=>item.earnedDate).length}/{D.catalog.length} earned</Text>
    <View style={s.wrap}>{categories.map(item=><GameButton settings={settings} key={item} label={item} selected={category===item} onPress={()=>{setCategory(item);setLimit(12);}} />)}</View>
    <GameButton settings={settings} label="Show earned only" selected={unlocked} onPress={()=>{setUnlocked(value=>!value);setLimit(12);}} />
    {!list.length&&<Text style={s.muted}>No trophies in this view.</Text>}
    {list.slice(0,limit).map(item=><View style={s.panel} key={item.id}>
      <View style={s.row}>
        <Emblem shape={item.badgeShape} color={item.earnedDate?tierColors[item.tier]:'#536C84'} size={44} />
        <View style={s.flex}><Text style={s.heading}>{item.name}</Text><Text style={s.muted}>{item.tier} · {item.earnedDate||`${item.progress}/${item.target}`}</Text></View>
        <GameButton settings={settings} label={selected===item.id?'Hide':'Details'} onPress={()=>setSelected(value=>value===item.id?'':item.id)} />
      </View>
      {selected===item.id&&<View style={s.rule}><Text style={s.body}>{item.description}</Text>
        {settings.showXP&&<Text style={s.muted}>{item.xp} XP</Text>}
        <XPBar value={item.progress/item.target} label={item.name} settings={settings} />
      </View>}
    </View>)}
    {list.length>limit&&<GameButton settings={settings} label="Show more trophies" onPress={()=>setLimit(value=>value+12)} />}
  </View>;
}

export function Journeys({user,status,update,clock,go}){
  const { s } = useWorkoutTheme();

  const journey=status.journey;
  const settings=user.adventure.settings;
  const chapter=journey?.stages.find(item=>item.progress<item.target);
  return <View style={s.stack}>
    <Text style={s.title}>Adventure journeys</Text>
    {!!journey&&<View style={s.panel}>
      <Text style={s.kicker}>{journey.paused?'PAUSED JOURNEY':'CURRENT JOURNEY'}</Text><Text style={s.heading}>{journey.name}</Text>
      <Text style={s.body}>{chapter?chapter.name:'All chapters complete'}</Text>
      {journey.stages.map(stage=><View style={s.rule} key={stage.name}><Text style={s.heading}>{stage.name}</Text>
        <Text style={s.muted}>{stage.detail}</Text><XPBar value={stage.progress/stage.target} settings={settings} label={stage.name} />
        <Text style={s.muted}>{stage.progress}/{stage.target}</Text></View>)}
      <View style={s.wrap}>
        <GameButton settings={settings} label={journey.paused?'Resume journey':'Pause journey'} onPress={()=>update(current=>A.applyJourney(current,journey.id,journey.paused?'resume':'pause',clock()))} />
        <GameButton settings={settings} label="Leave journey" onPress={()=>update(current=>A.applyJourney(current,journey.id,'leave',clock()))} />
        {!!journey.tree&&<GameButton settings={settings} label="Open relevant skills" onPress={()=>go('Skills',journey.tree)} />}
      </View>
    </View>}
    {D.journeys.filter(item=>item.id!==journey?.id).map(item=><View style={s.panel} key={item.id}>
      <Text style={s.heading}>{item.name}</Text><Text style={s.muted}>{item.description}</Text>
      <GameButton settings={settings} label={user.adventure.journeys[item.id]?'Return to journey':journey?'Switch to journey':'Start journey'}
        onPress={()=>update(current=>A.applyJourney(current,item.id,'start',clock()))} />
    </View>)}
    <Text style={s.muted}>Journeys use your existing records and leave your workout schedule unchanged.</Text>
  </View>;
}
