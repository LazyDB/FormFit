import React,{useEffect,useMemo,useState} from 'react';
import { AccessibilityInfo,Alert,AppState,Modal,ScrollView,Text,View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useWorkoutTheme, Field,palette,s } from '../workouts/ui';
import { Emblem,GameButton,Reveal,XPBar,pulse } from './Visuals';
import { Journeys,QuestCard,Quests,Skills,Trophies } from './Collections';

const A=require('./state');
const C=require('./periods');
const E=require('../engine');
const L=require('./levels');
const Q=require('./quests');
const D=require('./definitions');
const S=require('./skills');
const options=['Journey','Quests','Skills','Trophies','Chapters','Character','History','Settings'];

export function AdventureEntry({user,onOpen}){
  const { s, palette } = useWorkoutTheme();

  const settings=user.adventure?.settings;
  const active=settings?.enabled;
  const current=active?L.progression(A.total(user.adventure.ledger)):null;
  return <LinearGradient colors={[palette.hero,palette.heroEnd]} style={[s.hero,{padding:14}]}>
    <View style={s.row}>
      <Emblem shape={current?.rank.shape||6} color={current?.rank.color||palette.aqua} size={48} />
      <View style={s.flex}><Text style={s.heading}>Adventure Hub</Text>
        <Text style={s.muted}>{current?`${current.rank.name} · Level ${current.level}`:'Optional fitness journey'}</Text>
      </View>
      <GameButton label="Open" accessibilityLabel="Open Adventure Hub" primary settings={settings} onPress={onOpen} />
    </View>
  </LinearGradient>;
}

function Character({user,status,update}){
  const { s, palette } = useWorkoutTheme();

  const [filter,setFilter]=useState('avatar');
  const settings=user.adventure.settings;
  const items=L.cosmetics.filter(item=>item.kind===filter);
  const {avatar,theme,border,title}=status.equipped;
  function pick(item){update(current=>A.equip(current,item.id,status));}
  return <View style={s.stack}>
    <Text style={s.title}>Character</Text>
    <LinearGradient colors={[palette.hero,palette.heroEnd]} style={s.hero}>
      <View style={s.row}>
        <Emblem shape={avatar?.shape} color={theme?.color} border={border?.id} size={86} />
        <View style={s.flex}><Text style={s.heading}>{user.profile.name}</Text><Text style={s.body}>{title?.label}</Text>
          <Text style={s.muted}>{status.level.rank.name} emblem</Text></View>
        <Emblem shape={status.level.rank.shape} color={status.level.rank.color} size={45} />
      </View>
    </LinearGradient>
    <View style={s.wrap}>{[['avatar','Avatars'],['theme','Colour themes'],['border','Borders'],['title','Titles']].map(([key,label])=><GameButton settings={settings}
      key={key} label={label} selected={key===filter} onPress={()=>setFilter(key)} />)}</View>
    {items.map(item=>{
      const available=status.available.some(value=>value.id===item.id);
      const selected=status.equipped[item.kind]?.id===item.id;
      return <View style={s.panel} key={item.id}><View style={s.row}>
        <Emblem shape={item.shape||avatar?.shape} color={item.color||theme?.color} border={item.kind==='border'?item.id:border?.id} size={46} />
        <View style={s.flex}><Text style={s.heading}>{item.label}</Text>
          <Text style={s.muted}>{available?'Unlocked':item.level?`Unlocks at level ${item.level}`:
            item.achievement==='recovery-5'?'Unlocks after five recovery check-in days':'Unlocks after ten different exercise guides'}</Text></View>
        <GameButton settings={settings} label={selected?'Equipped':'Equip'} selected={selected} disabled={!available||selected} onPress={()=>pick(item)} />
      </View></View>;
    })}
    <Text style={s.muted}>Cosmetics change your Adventure appearance.</Text>
  </View>;
}

function Settings({user,update,clock,status}){
  const { s } = useWorkoutTheme();

  const settings=user.adventure.settings;
  const [water,setWater]=useState(String(settings.hydration));
  const [message,setMessage]=useState('');
  const patch=change=>update(current=>A.settings(current,change,clock()));
  const toggles=[['showXP','Show XP'],['showQuests','Show quest screen'],['showStreaks','Show weekly streaks'],
    ['showAttributes','Show game attributes'],['celebrations','Show celebrations'],['motion','Animate progress'],['haptics','Adventure haptics'],['announce','Announce celebrations']];
  return <View style={s.stack}>
    <Text style={s.title}>Adventure settings</Text>
    {toggles.map(([id,label])=><GameButton settings={settings} key={id} label={`${label} · ${settings[id]?'On':'Off'}`}
      selected={settings[id]} onPress={()=>patch({[id]:!settings[id]})} />)}
    {!!settings.showAttributes&&<View style={s.wrap}>{D.attributes.map(item=>{
      const enabled=(settings.attributes||A.defaults.attributes).includes(item.id);
      return <GameButton key={item.id} settings={settings} label={item.label} selected={enabled} onPress={()=>
        patch({attributes:enabled?(settings.attributes||A.defaults.attributes).filter(id=>id!==item.id):[...(settings.attributes||A.defaults.attributes),item.id]})} />;
    })}</View>}
    <Text style={s.muted}>Motion also follows the device’s reduced-motion setting.</Text>
    <View style={s.panel}><Text style={s.heading}>Quest preferences</Text>
      <View style={s.wrap}>{A.questPreferences.map(key=><GameButton settings={settings} key={key} label={key[0].toUpperCase()+key.slice(1)} selected={settings.questPrefs.includes(key)}
        onPress={()=>patch({questPrefs:settings.questPrefs.includes(key)?settings.questPrefs.filter(value=>value!==key):[...settings.questPrefs,key]})} />)}</View>
      <Text style={s.muted}>Preferences affect newly generated quests.</Text>
      <Field label="Optional hydration quest target (ml)" value={water} number onChange={setWater} />
      <GameButton settings={settings} label="Save water goal" onPress={()=>{
        const value=Number(water);
        if(!Number.isInteger(value)||value<500||value>5000)return setMessage('Enter a whole number between 500 and 5,000.');
        patch({hydration:value});setMessage('New goal saved for future days.');
      }} />
      {!!message&&<Text accessibilityLiveRegion="polite" style={s.muted}>{message}</Text>}
      <Text style={s.muted}>Use a goal appropriate for you. This is a game preference and does not prescribe intake.</Text>
    </View>
    <View style={s.panel}><Text style={s.heading}>Preferred skill trees</Text>
      <View style={s.wrap}>{S.trees.map(item=><GameButton settings={settings} key={item.id} label={item.label} selected={settings.trees.includes(item.id)}
        onPress={()=>patch({trees:settings.trees.includes(item.id)?settings.trees.filter(id=>id!==item.id):[...settings.trees,item.id]})} />)}</View>
    </View>
    <GameButton settings={settings} label={status.paused?'Resume Adventure days':'Pause Adventure days'} onPress={()=>update(current=>A.togglePause(current,clock()))} />
    <Text style={s.muted}>Breaks exempt full days starting tomorrow and preserve activity already credited today.</Text>
    <GameButton settings={settings} label="Disable Adventure" onPress={()=>Alert.alert('Disable Adventure?', 'Your existing fitness records and Adventure history are kept.',[
      {text:'Cancel'},{text:'Disable',onPress:()=>patch({enabled:false})},
    ])} />
  </View>;
}

function RewardHistory({user,status}){
  const { s } = useWorkoutTheme();

  const [limit,setLimit]=useState(12);
  const settings=user.adventure.settings;
  const ledger=[...user.adventure.ledger].reverse();
  return <View style={s.stack}>
    <Text style={s.title}>Adventure history</Text>
    <View style={s.panel}><Text style={s.heading}>Levels reached</Text>
      {user.adventure.levelHistory.length?[...user.adventure.levelHistory].reverse().slice(0,12).map(record=>
        <Text key={record.id} style={s.body}>{record.date} · Level {record.to} · {record.rank}{record.rankUp?' · rank up':''}</Text>):
        <Text style={s.muted}>Level history begins when you first level up.</Text>}
    </View>
    {!!settings.showXP&&<View style={s.panel}><Text style={s.heading}>Reward transactions</Text>
      <Text style={s.muted}>Editing or deleting a source can reconcile its reward. Previously earned history stays visible.</Text>
      {!ledger.length&&<Text style={s.muted}>No rewards recorded yet.</Text>}
      {ledger.slice(0,limit).map(item=><View style={s.rule} key={item.id}><Text style={s.body}>{item.label}</Text>
        <Text style={s.muted}>{item.date} · {item.active?`+${item.xp} XP`:`${item.xp} XP · reconciled out`}</Text></View>)}
      {ledger.length>limit&&<GameButton settings={settings} label="Show more transactions" onPress={()=>setLimit(value=>value+12)} />}
      <Text style={s.body}>Current verified lifetime XP · {status.level.xp.toLocaleString()}</Text>
    </View>}
  </View>;
}

function Overview({user,status,update,clock,go}){
  const { s, palette } = useWorkoutTheme();

  const settings=user.adventure.settings;
  const {level,equipped,journey}=status;
  const [dismissed,setDismissed]=useState(false);
  const fresh=status.trophies.filter(item=>item.earnedDate&&!user.adventure.celebratedAchievements.includes(item.id));
  const leveled=level.level>user.adventure.celebratedLevel;
  const lastRank=user.adventure.levelHistory.at(-1);
  const show=!dismissed&&!user.active&&settings.celebrations&&(leveled||fresh.length>0);
  const today=status.quests.filter(item=>item.kind==='daily'&&C.inWindow(status.today,item));
  const weekly=status.quests.find(item=>item.kind==='weekly'&&!item.earned&&C.inWindow(status.today,item));
  const monthly=status.quests.find(item=>item.kind==='monthly'&&!item.earned&&C.inWindow(status.today,item));
  const chapter=journey?.stages.find(stage=>stage.progress<stage.target);
  const recent=status.trophies.filter(item=>item.earnedDate).sort((a,b)=>b.earnedDate.localeCompare(a.earnedDate)).slice(0,3);
  const preferred=S.skillNodes.filter(node=>settings.trees.includes(node.tree));
  const verified=preferred.filter(node=>status.evidence.states[node.id]?.done).length;
  const easy=Q.keepEasy(E.getDay(user,status.today));
  const candidate=today.find(item=>!item.earned&&!item.expired&&(!easy||!Q.movementQuest(item.rule)));
  return <View style={s.stack}>
    <LinearGradient colors={[palette.hero,palette.heroEnd]} style={s.hero}>
      <Text style={s.kicker}>FORMFIT ADVENTURE</Text>
      <View style={s.row}>
        <Emblem shape={equipped.avatar?.shape} color={equipped.theme?.color} border={equipped.border?.id} size={86} />
        <View style={s.flex}><Text accessibilityRole="header" style={s.title}>{user.profile.name||'Your journey'}</Text>
          <Text style={s.body}>{equipped.title?.label} · Level {level.level}</Text>
          <Text style={[s.heading,{color:level.rank.color}]}>{level.rank.name}</Text></View>
        <Emblem shape={level.rank.shape} color={level.rank.color} size={40} />
      </View>
      {settings.showXP&&<>
        <XPBar value={level.progress} settings={settings} label="Level experience" />
        <Text style={s.body}>{level.xp.toLocaleString()} lifetime XP · {(level.next-level.xp).toLocaleString()} to next level</Text>
      </>}
      <Text style={s.muted}>{level.nextRank?`${level.nextRank.name} unlocks at level ${level.nextRank.level}`:'Ascendant rank unlocked. Levels continue beyond 100.'}</Text>
    </LinearGradient>
    {show&&<Reveal settings={settings}><View style={[s.panel,{borderColor:palette.volt}]}>
      <Text style={s.kicker}>{leveled?'LEVEL UP':'ACHIEVEMENT EARNED'}</Text>
      <View style={s.row}><Emblem shape={level.rank.shape} color={level.rank.color} size={52} />
        <View style={s.flex}><Text style={s.heading}>{leveled?`Level ${level.level}`:fresh[0]?.name}</Text>
          <Text style={s.muted}>{leveled&&lastRank?.rankUp?`New rank · ${level.rank.name}`:`${fresh.length} newly earned trophies`}</Text></View>
      </View>
      <GameButton settings={settings} label="Continue" onPress={()=>{setDismissed(true);pulse(settings,true);
        if(settings.announce)AccessibilityInfo.announceForAccessibility(leveled?`Level ${level.level}`:'New achievement earned');
        update(current=>A.acknowledge(current,status));}} />
    </View></Reveal>}
    {!!user.active&&settings.celebrations&&(leveled||fresh.length>0)&&<Text style={s.muted}>New rewards are ready after your workout.</Text>}
    {status.paused&&<View style={s.panel}><Text style={s.heading}>You’re on a break</Text><Text style={s.muted}>Your fitness tools and records stay available.</Text>
      <GameButton settings={settings} label="Resume Adventure" onPress={()=>update(current=>A.togglePause(current,clock()))} /></View>}
    {!!status.insight&&!status.paused&&<Text style={s.muted}>{status.insight}</Text>}
    <View style={s.panel}>
      <Text style={s.kicker}>CURRENT CHAPTER</Text>
      <Text style={s.heading}>{journey?.name||'Choose a journey'}</Text>
      <Text style={s.muted}>{journey?.paused?'Journey paused':chapter?chapter.name:journey?'All chapters complete':'Pick a pathway that suits your goals.'}</Text>
      <GameButton settings={settings} label={journey?'View chapters':'Browse journeys'} onPress={()=>go('Chapters')} />
    </View>
    {settings.showQuests&&<>
      <Text style={s.heading}>Today’s quests</Text>
      {today.map(item=><QuestCard key={item.id} quest={item} user={user} status={status} update={update} go={go} clock={clock} compact />)}
      <View style={s.panel}>
        <Text style={s.heading}>Coming up</Text>
        <Text style={s.body}>{weekly?'Weekly · '+weekly.progress+'/'+weekly.target:'Weekly quests reviewed'}</Text>
        <Text style={s.body}>{monthly?'Monthly · '+monthly.progress+'/'+monthly.target:'Monthly challenges reviewed'}</Text>
        <GameButton settings={settings} label="View all quests" onPress={()=>go('Quests')} />
        {candidate&&!status.paused&&<Text style={s.muted}>Next · {Q.ruleFor(candidate)?.name}</Text>}
      </View>
    </>}
    <View style={s.panel}><Text style={s.heading}>Preferred skill trees</Text><Text style={s.muted}>{verified}/{preferred.length} stages verified</Text>
      <GameButton settings={settings} label="Open skill trees" onPress={()=>go('Skills')} /></View>
    <View style={s.panel}><Text style={s.heading}>Recent trophies</Text>
      {recent.length?recent.map(item=><Text key={item.id} style={s.body}>{item.name} · {item.earnedDate}</Text>):<Text style={s.muted}>Trophies appear when verified milestones are reached.</Text>}
      <GameButton settings={settings} label="Open trophy cabinet" onPress={()=>go('Trophies')} />
    </View>
    {settings.showStreaks&&<View style={s.panel}><Text style={s.heading}>Weekly streaks</Text>
      {status.streaks.map(item=><Text key={item.name} style={s.body}>{item.name} · {item.count} {item.count===1?'week':'weeks'}</Text>)}
      <Text style={s.muted}>Training counts one completed scheduled day per eligible week. Skill and recovery count one day. Nutrition and habits count two days. Weeks with an Adventure break are skipped. The open week cannot break a streak.</Text>
    </View>}
    {settings.showAttributes&&<View style={s.panel}><Text style={s.heading}>Game attributes</Text>
      {status.attributes.map(item=><Text key={item.id} style={s.body}>{item.label} · {item.value} points · +{item.factor} per {item.unit}</Text>)}
      <Text style={s.muted}>Each qualifying day or stage adds fixed game points. These are based on recorded habits.</Text>
    </View>}
  </View>;
}

export function AdventureHub({user,update,close,go:route,guide,practice,initialSkill,initialTab}){
  const { s, palette } = useWorkoutTheme();

  const [tab,setTab]=useState(initialTab==='Skills'||initialSkill?'Skills':'Journey');
  const [tree,setTree]=useState(S.index.get(initialSkill)?.tree||'');
  const [now,setNow]=useState(Date.now);
  const clock=Date.now;
  const day=C.dayOf(now);
  useEffect(()=>{
    const tick=()=>{const time=Date.now();setNow(previous=>C.dayOf(previous)===C.dayOf(time)?previous:time);};
    const timer=setInterval(tick,30000);
    const subscription=AppState.addEventListener('change',state=>{if(state==='active')tick();});
    return ()=>{clearInterval(timer);subscription.remove();};
  },[]);
  useEffect(()=>{update(current=>A.reconcile(current,Date.now()));},[user.id,day]);
  const status=useMemo(()=>A.view(user,now),[user,day]);
  const settings=user.adventure?.settings;
  function go(value,chosenTree){
    if(options.includes(value)){
      if(chosenTree)setTree(chosenTree);
      setTab(value);
    }else if(value==='Recovery'||value==='Reports')route('Progress',value);
    else route(value);
  }
  return <Modal visible onRequestClose={close} presentationStyle="fullScreen">
    <SafeAreaView style={s.full}>
      <View style={s.sheetHeader}><Text style={[s.heading,s.flex]} accessibilityRole="header">Adventure Hub</Text>
        <GameButton icon="×" accessibilityLabel="Close Adventure Hub" settings={settings} onPress={close} /></View>
      <ScrollView contentContainerStyle={s.sheet} keyboardShouldPersistTaps="handled">
        {status?<>
          <View style={s.wrap}>
            {options.filter(item=>item!=='Quests'||settings.showQuests).map(item=><GameButton key={item} settings={settings}
              label={item} selected={tab===item} onPress={()=>setTab(item)} />)}
          </View>
          {(tab==='Journey'||tab==='Quests'&&!settings.showQuests)&&<Overview user={user} status={status} update={update} go={go} clock={clock} />}
          {tab==='Quests'&&settings.showQuests&&<Quests user={user} status={status} update={update} go={go} clock={clock} />}
          {tab==='Skills'&&<Skills key={tree||'default-tree'} initialTree={tree} initialSkill={initialSkill} user={user} status={status} update={update} guide={guide} practice={practice} />}
          {tab==='Trophies'&&<Trophies user={user} status={status} />}
          {tab==='Chapters'&&<Journeys user={user} status={status} update={update} go={go} clock={clock} />}
          {tab==='Character'&&<Character user={user} status={status} update={update} />}
          {tab==='History'&&<RewardHistory user={user} status={status} />}
          {tab==='Settings'&&<Settings user={user} status={status} update={update} clock={clock} />}
        </>:<LinearGradient colors={[palette.hero,palette.heroEnd]} style={s.hero}>
          <Emblem shape={6} color={palette.aqua} size={92} />
          <Text style={s.kicker}>YOUR FITNESS JOURNEY</Text><Text style={s.title}>{settings?'Adventure is off':'Begin your adventure'}</Text>
          <Text style={s.body}>{settings?'Resume whenever you like. Your existing progress remains on this profile.':
            'Earn experience from logged activity, choose a skill path, and unlock cosmetic rewards.'}</Text>
          {!settings&&<Text style={s.muted}>XP starts when you opt in. Existing fitness history stays available and does not retroactively award XP.</Text>}
          <GameButton settings={settings} primary label={settings?'Enable Adventure':'Start Adventure'} onPress={()=>{
            const time=Date.now();update(current=>A.enable(current,time));setTab('Journey');setNow(time);
          }} />
          <GameButton settings={settings} label="Return to Today" onPress={close} />
        </LinearGradient>}
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}
