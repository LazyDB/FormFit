import { TodayDashboard, TodayHeader, todayScreen } from './src/today/Today';
import { CarbonProvider, palette } from './src/design/carbon/theme';
import { MeasurementEditor } from './src/progress/Body';
import { KeyboardScrollView } from './src/design/KeyboardScrollView';
import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ActivityIndicator,Alert,AppState,BackHandler,Image,Keyboard,KeyboardAvoidingView,Modal,Platform,Pressable,ScrollView,Share,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {requireOptionalNativeModule} from 'expo';
import {StatusBar} from 'expo-status-bar';
import {Ionicons} from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FS from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import * as Updates from 'expo-updates';
import {ExerciseHub} from './src/exercises/Screens';
import {Train} from './src/workouts/Train';
import {Fuel} from './src/nutrition/Fuel';
import {Progress} from './src/progress/Progress';
import {AdventureHub} from './src/adventure/Hub';
import {CoachHub} from './src/coach/Hub';
import {ThemeProvider,themedStyles,useTheme} from './src/design/theme';
import {Disclosure} from './src/design/Disclosure';
const {NAV_ITEMS,navCaption,secondaryRoute}=require('./src/design/layout');
const {spacing,typography,appearanceOf,setAppearance:saveAppearance}=require('./src/design/tokens');
import {RestDock} from './src/workouts/ui';
import {HealthDashboard} from './src/health/Dashboard';
import {useHealth} from './src/health/useHealth';
import {useAutomation} from './src/automation/useAutomation';
import {ReminderControl} from './src/automation/Control';
const healthModel = require('./src/health/model');
const healthIntegrations = require('./src/health/integrations');
const backup = require('./src/health/backup');
const D=require('./src/data');const E=require('./src/engine');
const {createSnapshotWriter}=require('./src/storage');
const exerciseLibrary=require('./src/exercises/library');
const nutritionTargets=require('./src/nutrition/targets');
const nutritionDiary=require('./src/nutrition/diary');
const nutritionFoods=require('./src/nutrition/foods');
const {restoreProgress}=require('./src/progress/storage');
const restoreLocalStore=store=>restoreProgress(nutritionDiary.restoreDiaryData(workoutModel.restoreWorkoutData(store)));
const workoutModel=require('./src/workouts/model');
const workoutTiming=require('./src/workouts/timing');
const adventure=require('./src/adventure/state');
const adventureSkills=require('./src/adventure/skills');
const adventureQuests=require('./src/adventure/quests');
const tap=()=>{Haptics.selectionAsync().catch(()=>{});};
const KEY='formfit.v1';const r=x=>Math.round(x||0);const num=x=>Number(x)||0;const pretty=d=>new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'});const dateShift=(d,n)=>{let a=new Date(d+'T12:00:00');a.setDate(a.getDate()+n);return E.dateKey(a)};
function ShellIcon({name,size,color}){
  const {colors}=useTheme();
  return <Ionicons name={name} size={size} color={color||colors.lime}/>;
}
const icon=(name,size=20,color)=><ShellIcon name={name} size={size} color={color}/>;
function T({children,style,muted=false,...props}){const s=useShellStyles();return <Text style={[s.text,muted&&s.muted,style]} {...props}>{children}</Text>}
function H({children,style}){const s=useShellStyles();return <T style={[s.h,style]}>{children}</T>}
function Card({children,style}){const s=useShellStyles();return <View style={[s.card,style]}>{children}</View>}
function Btn({label,onPress,secondary=false,danger=false,small=false,disabled=false,ic}){const s=useShellStyles();const {colors:C}=useTheme();return <Pressable accessibilityRole="button" disabled={disabled} onPress={()=>{tap();onPress?.();}} style={({pressed})=>[s.btn,secondary&&s.secondary,danger&&{backgroundColor:C.red},small&&s.small,disabled&&{opacity:.45},pressed&&{opacity:.75}]}>{ic&&icon(ic,17,danger?C.bg:secondary?C.text:C.ink)}<T style={{fontWeight:'800',color:secondary||danger?C.text:C.ink,textAlign:'center',flexShrink:1,fontSize:small?13:14}}>{label}</T></Pressable>}
function Field({label,value,onChangeText,number=false,placeholder,multiline=false,style}){const s=useShellStyles();const {colors:C}=useTheme();return <View style={[{gap:5,flexShrink:1},style]}>{label&&<T muted style={s.label}>{label}</T>}<TextInput accessibilityLabel={label||placeholder} value={String(value??'')} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={C.muted} keyboardType={number?'decimal-pad':'default'} multiline={multiline} style={[s.input,multiline&&{minHeight:90,textAlignVertical:'top'}]} /></View>}
function Choice({label,options,value,onChange}){const s=useShellStyles();const {colors:C}=useTheme();return <View style={{gap:8}}>{label&&<T muted style={s.label}>{label}</T>}<View style={s.wrap}>{options.map(x=><Pressable key={x} accessibilityRole="button" accessibilityState={{selected:value===x}} onPress={()=>onChange(x)} style={[s.chip,value===x&&s.chipActive]}><T style={{fontSize:12,fontWeight:'700',color:value===x?C.ink:C.text}}>{x}</T></Pressable>)}</View></View>}
function Bar({value,max,color}){const s=useShellStyles();const {colors:C}=useTheme();return <View style={s.track}><View style={{height:6,borderRadius:8,backgroundColor:color||C.lime,width:`${Math.max(0,Math.min(100,(value/(max||1))*100))}%`}}/></View>}
function Metric({label,value,sub,progress,max}){const s=useShellStyles();return <View style={[s.card,{flexGrow:1,flexShrink:1,minWidth:83,padding:10}]}><T muted style={s.label}>{label}</T><T style={s.metric}>{value}</T>{progress!==undefined&&<Bar value={progress} max={max}/>}<T muted style={{fontSize:11}}>{sub||''}</T></View>}
function Section({title,eyebrow,children}){const s=useShellStyles();const {colors:C}=useTheme();return <View style={{gap:5}}>{eyebrow&&<T style={s.kicker}>{eyebrow}</T>}<T style={s.title}>{title}<T style={{color:C.lime,fontSize:32}}>.</T></T>{children}</View>}
function Empty({text}){return <T muted style={{paddingVertical:12}}>{text}</T>}
function Sheet({title,onClose,children}){const s=useShellStyles();return <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}><SafeAreaView style={s.root}><View style={s.sheetHeader}><H style={s.flex}>{title}</H><Btn label="Close" secondary small onPress={onClose}/></View><KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}><KeyboardScrollView style={s.scroll} contentContainerStyle={s.content}>{children}</KeyboardScrollView></KeyboardAvoidingView></SafeAreaView></Modal>}
function ProfileForm({initial,onSave,onCancel}){const s=useShellStyles();const [page,setPage]=useState(0);const [p,setP]=useState(initial||{...E.defaultProfile,name:'',age:'',height:'',weight:'',pushups:'0',kneepushups:'0',sex:'unspecified',medical:false});const set=(k,v)=>setP(x=>({...x,[k]:v}));return <>
<Section eyebrow={initial ? undefined : `Step ${page+1} of 3`} title={initial ? 'Edit your profile' : ['Your starting point','Plan your training','Food and safety'][page]}><T muted>{initial || page===0 ? 'FormFit uses your baseline to estimate targets and personalise your plan. Your profile stays on this device.' : page===1 ? 'Choose equipment and a schedule you can use consistently.' : 'These preferences shape meal suggestions and safety guidance.'}</T></Section>
{(initial||page===0)&&<Card><Field label="Profile name" value={p.name} onChangeText={v=>set('name',v)}/><View style={s.row}><Field style={s.flex} label="Age (18+)" number value={p.age} onChangeText={v=>set('age',v)}/><Field style={s.flex} label="Height cm" number value={p.height} onChangeText={v=>set('height',v)}/><Field style={s.flex} label="Weight kg" number value={p.weight} onChangeText={v=>set('weight',v)}/></View><Choice label="Sex used in energy estimate (optional)" options={['male','female','unspecified']} value={p.sex} onChange={v=>set('sex',v)}/><Choice label="Goal" options={['Recomposition','Muscle gain','Fat loss','Weight maintenance','Weight gain','General fitness','Strength','Endurance']} value={p.goal} onChange={v=>set('goal',v)}/><Choice label="Experience" options={['Absolute beginner','Beginner','Intermediate','Advanced']} value={p.level} onChange={v=>set('level',v)}/><Choice label="Activity outside training" options={['Sedentary','Light','Moderate','High']} value={p.activity} onChange={v=>set('activity',v)}/></Card>}
{(initial||page===1)&&<Card><H>Training preferences</H><Choice label="Equipment" options={['Gym','Home (bodyweight)','Home (bands)','Home (dumbbells)']} value={p.equipment} onChange={v=>set('equipment',v)}/><Choice label="Sessions per week" options={['2','3','4','5']} value={p.days} onChange={v=>set('days',v)}/><T muted>Start with 2–3 non-consecutive days if new to lifting.</T><Choice label="Minutes available" options={['20','40','60','90']} value={p.minutes} onChange={v=>set('minutes',v)}/><View style={s.row}><Field style={s.flex} label="Full push-ups" number value={p.pushups} onChangeText={v=>set('pushups',v)}/><Field style={s.flex} label="Knee push-ups" number value={p.kneepushups} onChangeText={v=>set('kneepushups',v)}/></View></Card>}
{(initial||page===2)&&<Card><H>Nutrition & safety</H><Choice label="Diet preference" options={['Omnivore','Vegetarian','Vegan','Pescatarian']} value={p.diet} onChange={v=>set('diet',v)}/><Field label="Weekly grocery budget (AUD)" number value={p.budget} onChangeText={v=>set('budget',v)}/><Choice label="Do you need medical / injury-related exercise or nutrition advice?" options={['No','Yes']} value={p.medical?'Yes':'No'} onChange={v=>set('medical',v==='Yes')}/><T muted>Pregnancy, eating disorders, significant injuries and medical conditions need individual professional guidance. Food plans do not screen for allergies.</T></Card>}
{!initial&&page>0&&<Btn label="Previous step" secondary onPress={()=>setPage(value=>value-1)}/>}
<Btn label={initial?'Save profile':page<2?'Continue':'Create my plan'} onPress={()=>{
  if(!initial&&page<2){
    if(page===0&&(!p.name.trim()||!E.finite(p.age,18,100)||!E.finite(p.height,120,230)||!E.finite(p.weight,35,300))) {
      return Alert.alert('Check your baseline','Enter your name and an adult age, height and weight within the supported ranges.');
    }
    setPage(value=>value+1);return;
  }
  const error=E.validateProfile(p);
  if(error)return Alert.alert('Check profile',error);
  onSave({...p,name:p.name.trim()});
}}/>{onCancel&&<Btn label="Cancel" secondary onPress={onCancel}/>}</>}
function DateControls({date,setDate}) {
  const s=useShellStyles();
  const {colors:C}=useTheme();
  const current=date>=E.dateKey();
  return <View style={s.dateBar}>
    <Pressable style={s.iconTarget} accessibilityRole="button" accessibilityLabel="Previous day" onPress={()=>setDate(value=>dateShift(value,-1))}>
      {icon('chevron-back',20,C.lime)}
    </Pressable>
    <Pressable style={s.dateLabel} accessibilityRole="button" accessibilityLabel="Return to today" onPress={()=>setDate(E.dateKey())}>
      <T style={{textAlign:'center',fontWeight:'700'}}>{date===E.dateKey()?'Today':pretty(date)} · {date}</T>
    </Pressable>
    <Pressable style={s.iconTarget} accessibilityRole="button" accessibilityLabel="Next day" accessibilityState={{disabled:current}} disabled={current}
      onPress={()=>setDate(value=>dateShift(value,1))}>{icon('chevron-forward',20,current?C.muted:C.lime)}</Pressable>
  </View>;
}

function DayCheckIn({user,update,date}) {
  const day=E.getDay(user,date);
  const [steps,setSteps]=useState(String(day.stepsLogged?day.steps:day.steps||''));
  const [sleep,setSleep]=useState(String(day.sleep||''));
  const change=fn=>update(person=>({...person,days:{...person.days,[date]:fn(E.getDay(person,date))}}));
  const energy=['','Low','OK','High'];
  const soreness=['','None','Mild','Moderate','High'];
  return <>
    <Field label="Steps" number value={steps} onChangeText={setSteps}/>
    <Field label="Sleep hours" number value={sleep} onChangeText={setSleep}/>
    <Btn label="Save steps & sleep" onPress={()=>{
      if((steps!==''&&!E.finite(steps,0,100000))||(sleep!==''&&!E.finite(sleep,0,24)))return Alert.alert('Check values','Enter steps from 0 to 100,000 and sleep from 0 to 24 hours.');
      change(value=>({...value,steps:num(steps),stepsLogged:steps!=='',sleep:num(sleep)}));
    }}/>
    <Choice label="Energy" options={energy.slice(1)} value={energy[day.energy]} onChange={value=>change(current=>({...current,energy:energy.indexOf(value)}))}/>
    <Choice label="Muscle soreness" options={soreness.slice(1)} value={soreness[day.soreness]} onChange={value=>change(current=>({...current,soreness:soreness.indexOf(value)}))}/>
    <T muted>Hydration and step goals can be adjusted for your needs and conditions.</T>
  </>;
}

function DayDetails({user,update,date,setDate,openDay,health,hydrationOnly}) {
  const s=useShellStyles();
  const day=E.getDay(user,date);
  const target=nutritionTargets.targets(user.profile,user.nutrition?.targets,user.nutrition?.context);
  const total=nutritionFoods.totals(day.foods);
  const steps=healthModel.stepReading(user,health,date);
  const week=Array.from({length:7},(_,index)=>dateShift(E.dateKey(),index-6));
  const records=user.history.filter(item=>week.includes(item.date));
  const latestWeight=[...user.measurements].reverse().find(item=>item.weight!=null)?.weight??user.profile.weight;
  function hydrate(delta) {
    update(person=>{
      const current=E.getDay(person,date);
      return {...person,days:{...person.days,[date]:{...current,water:Math.max(0,current.water+delta)}}};
    });
  }
  return <>
    {!hydrationOnly&&<>
    <H>Daily fuel</H>
    <T>{r(total.kcal)} {total.missing.kcal?'known kcal':'kcal logged'}{target.kcal!=null?' · '+target.kcal+' kcal target':''}</T>
    {[['Protein','protein'],['Carbs','carbs'],['Fat','fat']].map(([label,key])=>
      <T key={key}>{label} · {r(total[key])} g{target[key]!=null?' of '+target[key]+' g':''}{total.missing[key]?' · partial':''}</T>)}
    <H>Activity</H>
    <T>{steps.value==null?'No steps logged':steps.value.toLocaleString()+' steps · '+steps.source}</T>
    </>}
    <H>Hydration</H>
    <T>{day.water} ml logged</T>
    <View style={s.wrap}>
      <Btn label="+ 250 ml" onPress={()=>hydrate(250)}/>
      <Btn label="− 250 ml" secondary onPress={()=>hydrate(-250)}/>
    </View>
    {!hydrationOnly&&<>
    <H>Last 7 days</H>
    <T>{records.length} sessions · {latestWeight} kg latest logged</T>
    {week.map(value=><Btn key={value} label={pretty(value)+' · '+records.filter(item=>item.date===value).length+' sessions'}
      secondary onPress={()=>{setDate(value);openDay();}}/>)}
    </>}
  </>;
}

function UpdatePanel({active,flush}){const s=useShellStyles();const {colors:C}=useTheme();const [busy,setBusy]=useState(false),[ready,setReady]=useState(false),[status,setStatus]=useState('');const state=Updates.useUpdates();const pending=ready||state.isUpdatePending;async function check(){if(!Updates.isEnabled){setStatus('Live updates are available in a linked release APK, not Expo Go.');return}setBusy(true);setStatus('Checking for updates…');try{const result=await Updates.checkForUpdateAsync();if(result.isAvailable){const fetched=await Updates.fetchUpdateAsync();setReady(!!fetched.isNew);setStatus(fetched.isNew?'Update downloaded. Apply when you are ready.':'No new update downloaded.');}else setStatus('No compatible update available.');}catch(e){setStatus('Update check failed. Try again when connected.');}finally{setBusy(false)}}async function apply(){if(active){setStatus('Finish or discard your workout before restarting.');return}setBusy(true);try{await flush();await Updates.reloadAsync();}catch(e){setStatus('Could not safely restart. Close and reopen the app after saving.');setBusy(false)}}return <Card><View style={s.row}><View style={s.flex}><T style={s.kicker}>LIVE UPDATES</T><H>Always evolving</H></View>{icon('cloud-download-outline',28,C.cyan)}</View><T muted>Release {Updates.channel||'local'} · {Updates.isEnabled?'OTA enabled':'OTA disabled in development'}</T><T muted>Compatible updates download on launch and apply on a restart. Active workouts are never forcibly restarted.</T><Btn label={busy?'Working…':'Check for updates'} secondary disabled={busy||!Updates.isEnabled} onPress={check} ic="refresh-outline"/>{pending&&<Btn label={active?'Finish workout to apply':'Apply update & restart'} disabled={busy||!!active} onPress={apply}/>}{!!status&&<T muted>{status}</T>}<T muted style={{fontSize:10}}>Runtime: {String(Updates.runtimeVersion||'development').slice(0,18)} · Bundle: {String(Updates.updateId||'embedded').slice(0,8)}</T></Card>}
const CarbonShowcase = __DEV__ ? require('./src/design/carbon/Showcase').CarbonShowcase : null;
function Settings({user,update,all,onSwitch,onNew,onEdit,onDelete,openHealth,openReminders,openBackup,openUpdates,openCarbon}){const s=useShellStyles();const {colors:C}=useTheme();const t=nutritionTargets.targets(user.profile,user.nutrition?.targets,user.nutrition?.context);const [note,setNote]=useState(user.notes||'');return <><Section eyebrow="YOUR FITNESS CIRCLE" title="Profile"/>
{__DEV__&&<Btn label="Carbon design showcase" secondary onPress={openCarbon}/>}
<View style={s.wrap}><Btn label="Connected Health" secondary onPress={openHealth}/><Btn label="Reminders" secondary onPress={openReminders}/>
<Btn label="Backup and restore" secondary onPress={openBackup}/><Btn label="Application updates" secondary onPress={openUpdates}/></View><Card><View style={s.row}><View style={s.avatar}>{icon('person-outline',24,C.ink)}</View><View style={s.flex}><H>{user.profile.name}</H><T muted>{user.profile.age} years · {user.profile.height} cm · {user.profile.weight} kg</T></View><Btn small label="Edit" secondary onPress={onEdit}/></View><T>{user.profile.goal} · {user.profile.equipment}</T><View style={s.row}><Metric label="ENERGY EST." value={t.kcal??'—'} sub="kcal / day"/><Metric label="PROTEIN EST." value={`${t.protein} g`} sub="per day"/></View>{t.warning&&<T style={{color:C.gold}}>{t.warning}</T>}<T muted>BMI is a screening measure, not body composition. Estimated nutrition is not a diagnosis or treatment plan.</T><Btn label="Regenerate training routines" secondary onPress={()=>Alert.alert('Replace current routines?','Custom routines will be replaced. Workout history is retained.',[{text:'Cancel'},{text:'Replace',onPress:()=>update(u=>({...u,plan:E.plan(u.profile)}))}])}/></Card><Card><H>Profiles on this device</H>{all.map(x=><View style={s.row} key={x.id}><View style={s.avatar}>{icon('person',17,C.ink)}</View><View style={s.flex}><T>{x.profile.name}</T><T muted>{x.profile.goal}</T></View>{x.id===user.id?<T style={{color:C.lime}}>Active</T>:<Btn label="Switch" small secondary onPress={()=>onSwitch(x.id)}/>}</View>)}<Btn label="Add another profile" onPress={onNew}/><T muted>Local profiles are not password protected. Anyone using this phone may switch profiles. Use your device lock and avoid sharing devices for private health data.</T></Card><Card><H>Personal notes</H><Field label="Personal notes" value={note} onChangeText={setNote} multiline placeholder="Preferences, gym notes, personal goals"/><Btn label="Save notes" secondary onPress={()=>update(u=>({...u,notes:note}))}/></Card><Disclosure title="Appearance" detail="System, dark and light"><Choice label="Colour theme" options={['System','Dark','Light']} value={appearanceOf(user).replace(/^./,c=>c.toUpperCase())} onChange={value=>update(person=>saveAppearance(person,value.toLowerCase()))}/></Disclosure><Disclosure title="Data & privacy" detail="Backup, export and profile deletion"><Btn label="Share routine summary" secondary onPress={()=>Share.share({message:user.plan.map(p=>p.name+'\n'+p.exercises.map(x=>E.exercise(x.id).name+' '+x.sets+' × '+x.reps).join('\n')).join('\n\n')||'No routines'})}/><Btn label="Export my data (JSON text)" secondary onPress={()=>Alert.alert('Share private data?','The export contains your profile and logs but excludes photos. Only send it to a trusted destination.',[{text:'Cancel'},{text:'Share',onPress:()=>Share.share({message:JSON.stringify({...user,photos:[],reminders:undefined,healthPrefs:undefined,healthMovement:undefined,adventure:user.adventure&&{...user.adventure,ledger:user.adventure.ledger?.filter(entry=>entry.type!=='movementGoal')}},null,2)})}])}/><Btn danger label="Delete this profile" onPress={onDelete}/><T muted>Records stay on this device using AsyncStorage and app-private photo storage. They are not app-level encrypted or backed up. Online food lookup uses Open Food Facts. Submitted product search text or barcodes are sent. No analytics or ads.</T></Disclosure><Card><H>FormFit 2.0</H><T muted>Original exercise guidance · {D.exercises.length} exercises · local fitness tracking. For adults only. If pain or significant symptoms occur, stop and seek appropriate medical care.</T><T muted>Health Connect and local reminders depend on Android support and your permissions.</T></Card></>}
function PortableBackup({user,restore}){
  const [raw,setRaw]=useState('');
  return <Card><H>Transfer selected records</H>
    <T muted>Includes profile details, routine prescriptions, basic daily logs, measurements and profile notes. Photo files and metadata, workout history, connected health data, reminders and advanced feature settings are excluded from this portable format.</T>
    <Btn label="Share portable JSON" secondary onPress={()=>Alert.alert('Share private backup?', 'Share this unencrypted data only with a trusted destination.', [
      {text:'Cancel'},{text:'Share',onPress:()=>Share.share({message:backup.exportBackup(user)}).catch(()=>Alert.alert('Unable to share backup'))}
    ])}/>
    <Field label="Paste portable JSON" value={raw} onChangeText={setRaw} multiline/>
    <Btn label="Validate and restore" disabled={!raw.trim()} onPress={()=>{
      try {
        const person=backup.parseBackup(raw);
        Alert.alert('Restore as a new local profile?', `Create ${person.profile.name} with ${person.plan.length} routines and ${Object.keys(person.days).length} daily logs?`, [
          {text:'Cancel'},{text:'Create profile',onPress:()=>restore(person)}
        ]);
      } catch(error) { Alert.alert('Backup could not be restored',error.message); }
    }}/>
  </Card>;
}
function Main(){const [appearance,setAppearance]=useState('dark');return <ThemeProvider preference={appearance}><Application setAppearance={setAppearance}/></ThemeProvider>;}
function Application({setAppearance}){const s=useShellStyles();const {colors:C,mode}=useTheme();const {width,fontScale}=useWindowDimensions();const [keyboard,setKeyboard]=useState(false);const [store,setStore]=useState(null),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState(''),[saveError,setSaveError]=useState(''),[tab,setTab]=useState('Today'),[date,setDate]=useState(E.dateKey()),[modal,setModal]=useState(null),[progressSection,setProgressSection]=useState('Overview'),[fuelRoute,setFuelRoute]=useState(null);const mounted=useRef(true),[writer]=useState(()=>createSnapshotWriter(raw=>AsyncStorage.setItem(KEY,raw)));useEffect(()=>{mounted.current=true;AsyncStorage.getItem(KEY).then(raw=>{if(!mounted.current)return;let val=raw?JSON.parse(raw):{version:1,users:[],activeId:null};if(val.version!==1||!Array.isArray(val.users))throw Error('Invalid local data format');setStore(val)}).catch(e=>{if(mounted.current)setLoadError(String(e.message))}).finally(()=>{if(mounted.current)setLoading(false)});return()=>{mounted.current=false}},[]);const workoutStore=useMemo(()=>store&&restoreLocalStore(store),[store]);
useLayoutEffect(()=>{if(!workoutStore||loading)return;writer.save(JSON.stringify(workoutStore)).then(()=>{if(mounted.current)setSaveError('')}).catch(e=>{if(mounted.current)setSaveError(String(e.message))});},[workoutStore,loading,writer]);const user=workoutStore?.users.find(x=>x.id===workoutStore.activeId)||workoutStore?.users[0];
useEffect(()=>{
  const show=Keyboard.addListener('keyboardDidShow',()=>setKeyboard(true));
  const hide=Keyboard.addListener('keyboardDidHide',()=>setKeyboard(false));
  if(__DEV__) Promise.resolve(requireOptionalNativeModule('ExpoDevMenu')?.setToolsButtonVisible?.(false)).catch(()=>{});
  return ()=>{show.remove();hide.remove();};
},[]);
useLayoutEffect(()=>{setAppearance(appearanceOf(user));},[user?.appearance,setAppearance]);
const linkedHealth = healthModel.connection(workoutStore);
const health = linkedHealth?.owner === user?.id ? linkedHealth : null;
function commitHealth(epoch, change) {
  const owner = user?.id;
  const now = Date.now();
  setStore(raw => {
    const next = healthModel.changeConnection(raw, owner, epoch, change);
    if (next === raw) return raw;
    return { ...next, users: next.users.map(person => {
      if (person.id !== owner) return person;
      const prepared = healthIntegrations.applyMovement(person, next.health, now);
      return prepared === person ? person : adventure.reconcile(prepared, now);
    }) };
  });
}
const healthService = useHealth(user?.id, health, commitHealth);
const [routeKey, setRouteKey] = useState(0);
const automation = useAutomation(user, !!workoutStore && !loading, reminderRoute, kind => {
  update(person => ({ ...person, reminders: { ...person.reminders, snooze: { kind, at: Date.now() + 15 * 60000 } } }));
});
function navigateTo(tab,section,extras){
  const next=secondaryRoute(tab,section,extras);
  setModal(null);
  setRouteKey(value=>value+1);
  if(next.progress)setProgressSection(next.progress);
  if(next.fuel)setFuelRoute(next.fuel);
  setTab(next.tab);
}
function reminderRoute(route) {
  setDate(E.dateKey());
  if(route==='Review')return setModal({type:'coach',initial:'Review'});
  if(route==='Skill'&&user?.adventure?.settings.enabled)return setModal({type:'adventure',initial:'Skills'});
  if(['Recovery','Body','Photos','Skill'].includes(route))return navigateTo('Progress',route==='Skill'?'Skills':route);
  if(['Diary','Groceries','Planner','Hydration'].includes(route))return navigateTo('Fuel',route==='Hydration'?'Diary':route,{hydration:route==='Hydration'});
  navigateTo(route==='Train'?'Train':'Today');
}
const update=fn=>{const id=user.id;const now=Date.now();setStore(raw=>{const st=restoreLocalStore(raw);const current=st.users.find(u=>u.id===id);if(!current)return st;const proposed=fn(current);const prepared=healthIntegrations.applyMovement(proposed,st.health?.owner===id?st.health:null,now);
const next=adventure.changed(current,prepared)?adventure.reconcile(prepared,now):prepared;return next===current?st:{...st,users:st.users.map(u=>u.id===id?next:u)};});};
useEffect(()=>{
  const back=BackHandler.addEventListener('hardwareBackPress',()=>{
    if(tab==='Today'||modal)return false;
    setTab('Today');return true;
  });
  return ()=>back.remove();
},[tab,modal]);
const adventureProfile=user?.adventure?.settings.enabled?user.id:null;
useEffect(()=>{
  if(!adventureProfile)return;
  function refresh(){
    const now=Date.now();
    setStore(raw=>{
      if(!raw)return raw;
      const st=restoreLocalStore(raw);
      const current=st.users.find(item=>item.id===adventureProfile);
      if(!current)return st;
      const next=adventure.reconcile(current,now);
      return next===current?st:{...st,users:st.users.map(item=>item.id===adventureProfile?next:item)};
    });
  }
  refresh();const listener=AppState.addEventListener('change',state=>{if(state==='active')refresh();});
  return()=>listener.remove();
},[adventureProfile]);function create(p){const u=E.makeUser(p);setStore(st=>({...st,users:[...st.users,u],activeId:u.id}));setModal(null);setTab('Today');setDate(E.dateKey())}const openExercise=id=>{const now=Date.now();update(u=>adventure.activity(exerciseLibrary.recordExerciseView(u,id),{type:'education',exercise:id},now));setModal(current=>({type:'exerciseHub',...exerciseLibrary.openExerciseGuide(current?.type==='exerciseHub'?current:null,id)}));};
const openLibrary=(select,actionLabel)=>setModal({type:'exerciseHub',fromLibrary:true,path:[],actionLabel,onSelect:select? id=>{select(id);setModal(null)}:undefined});
const close=()=>setModal(null);
function adventureRoute(route,section){
  if(route==='Library')return openLibrary();
  setDate(E.dateKey());
  navigateTo(route,section);
}
function coachNavigate(action){
  if(action.kind==='guide'&&E.exercise(action.id))return openExercise(action.id);
  if(action.kind==='skill'&&adventureSkills.index.has(action.id)&&user.adventure?.settings.enabled){
    return setModal({type:'adventure',skill:action.id});
  }
  if(action.kind!=='route'||!['Train','Fuel','Progress','Library'].includes(action.target))return;
  if(action.target==='Library')return openLibrary();
  setDate(E.dateKey());
  const section=action.target==='Fuel'&&['Groceries','Recipes'].includes(action.section)||
    action.target==='Progress'&&['Recovery','Reports','Strength'].includes(action.section)?action.section:undefined;
  navigateTo(action.target,section,action.target==='Fuel'?{recipeId:action.recipeId}:undefined);
}
function startAdventurePractice(nodeId){
  const now=Date.now();
  const status=adventure.view(user,now);
  const day=E.getDay(user,E.dateKey(new Date(now)));
  if(!status?.evidence.states[nodeId]?.available||status.paused||adventureQuests.keepEasy(day))return;
  const node=adventureSkills.index.get(nodeId);
  if(user.active||!node||node.metric==='zeroAssist'||!adventureSkills.allowedExercise(user.profile,node))return;
  update(current=>adventureSkills.practice(current,nodeId,now));
  adventureRoute('Train');
}
function restAction(action, delta){if(!user.active)return;update(current=>workoutModel.changeSession(current,user.active.id,
session=>workoutTiming.restAction(session,action,Date.now(),delta)));}
function addFromGuide(id,routineId){update(u=>E.addWorkoutExercise(u,id,routineId));setModal(null);setTab('Train');if(routineId)Alert.alert('Exercise added',`Added to ${user.plan.find(p=>p.id===routineId)?.name||'your routine'}.`);}
function deleteProfile(){Alert.alert('Delete profile permanently?',`Remove ${user.profile.name}'s local records and app copies of photos?`,[{text:'Cancel'},{text:'Delete',style:'destructive',onPress:async()=>{for(const p of user.photos){try{await FS.deleteAsync(p.uri,{idempotent:true})}catch(e){Alert.alert('Photo removal failed',String(e.message));return}}setStore(st=>{const users=st.users.filter(x=>x.id!==user.id);return {...st,users,activeId:users[0]?.id||null,...(st.health?.owner===user.id&&{health:null})}});setTab('Today')}}])}
if(loading)return <SafeAreaView style={[s.root,{justifyContent:'center'}]}><ActivityIndicator size="large" color={C.lime}/></SafeAreaView>;if(loadError)return <SafeAreaView style={[s.root,s.content]}><H>Unable to read local data</H><T>{loadError}</T><T muted>Existing storage was not overwritten. Restart the app to retry.</T></SafeAreaView>;if(!user)return <SafeAreaView style={s.root}><StatusBar style={mode==='light'?'dark':'light'}/><ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled"><View style={s.row}><Image source={require('./assets/brand-mark.png')} style={{width:48,height:48}}/><T style={s.brand}>formfit.</T></View><ProfileForm onSave={create}/></ScrollView>{!!saveError&&<T style={{color:C.red}}>Storage error: {saveError}</T>}</SafeAreaView>;
const isToday=tab==='Today';
const todayColor=palette[mode];
const showDay=()=>setModal({type:'day-details'});
const todayActions={
  food:()=>navigateTo('Fuel','Diary',{logFood:true}),
  barcode:()=>navigateTo('Fuel','Diary',{logFood:true,scanBarcode:true}),
  water:()=>setModal({type:'day-details',hydrationOnly:true}),
  measure:()=>setModal({type:'today-measurement'}),
  details:showDay,
  coach:()=>setModal({type:'coach'}),
  health:()=>setModal({type:'health'}),
  recovery:()=>navigateTo('Progress','Recovery'),
  checkIn:()=>setModal({type:'day-check-in'}),
  adventure:()=>setModal({type:'adventure'}),
};
function todayPrimary(next){
  if(next.kind==='review')return showDay();
  if(next.kind==='recovery')return todayActions.recovery();
  if(next.kind==='start')update(person=>person.active?person:{...person,active:E.startSession(next.routine)});
  setTab('Train');
}
return <CarbonProvider mode={mode}><SafeAreaView style={[s.root,isToday&&{backgroundColor:todayColor.background}]}><StatusBar style={mode==='light'?'dark':'light'}/>{isToday?<TodayHeader date={date} onReset={()=>setDate(E.dateKey())} onProfile={()=>setTab('Profile')}/>:<View style={s.header}><View style={s.row}><Image source={require('./assets/brand-mark.png')} style={{width:36,height:36}}/><T style={s.brand}>form<T style={{color:C.lime,fontSize:24,fontWeight:'900'}}>fit</T><T style={{color:C.cyan,fontSize:24,fontWeight:'900'}}>.</T></T></View><Pressable onPress={()=>setTab('Profile')} style={s.avatar} accessibilityLabel="Open profile"><T style={{color:C.ink,fontWeight:'900'}}>{user.profile.name.slice(0,2).toUpperCase()}</T></Pressable></View>}{!!saveError&&<T style={{color:C.red,paddingHorizontal:14}}>Storage error: {saveError}. Changes may not persist.</T>}{tab==='Progress'&&!keyboard&&<DateControls date={date} setDate={setDate}/>}{tab==='Train'?<Train key={`train-${user.id}`} keyboard={keyboard} user={user} update={update} openLibrary={openLibrary} openExercise={openExercise} openSkills={()=>adventureRoute('Progress','Skills')}/>: <KeyboardScrollView style={s.scroll} key={user.id+'-'+tab+'-'+routeKey} keyboardShouldPersistTaps="handled" contentContainerStyle={isToday?todayScreen.content:s.content}>{isToday?<TodayDashboard user={user} health={health} date={date} onDate={setDate} onPrimary={todayPrimary} actions={todayActions}/>:tab==='Fuel'?<Fuel user={user} update={update} date={date} setDate={setDate} initialRoute={fuelRoute}/>:tab==='Progress'?<Progress user={user} update={update} date={date} openExercise={openExercise} openTrain={()=>setTab('Train')} initialSection={progressSection} health={health}/>:<Settings user={user} update={update} all={store.users} openHealth={()=>setModal({type:'health'})} openReminders={()=>setModal({type:'reminders'})} openBackup={()=>setModal({type:'backup'})} openUpdates={()=>setModal({type:'updates'})} openCarbon={__DEV__?()=>setModal({type:'carbon'}):undefined} onSwitch={id=>{setModal(null);setStore(st=>({...st,activeId:id}));setTab('Today');setDate(E.dateKey())}} onNew={()=>setModal({type:'new'})} onEdit={()=>setModal({type:'edit'})} onDelete={deleteProfile}/>}</KeyboardScrollView>}
<RestDock key={`rest-dock-${user.id}`} session={user.active} preferences={user.workoutPrefs} onAction={restAction} show={!keyboard&&modal?.type!=='exerciseHub'}/>
{!keyboard&&<View style={[s.nav,isToday&&{backgroundColor:todayColor.surface,borderColor:todayColor.divider}]}>{NAV_ITEMS.map(([name,ic])=><Pressable key={name} accessibilityRole="tab" accessibilityLabel={name} accessibilityState={{selected:tab===name}} onPress={()=>{tap();if(name==='Progress'&&tab!=='Progress')setProgressSection('Overview');if(name==='Fuel'&&tab!=='Fuel')setFuelRoute(null);setTab(name)}} style={[s.navItem,tab===name&&{backgroundColor:isToday?todayColor.selected:C.selected}]}>{icon(ic,22,tab===name?(isToday?todayColor.onSelected:C.onSelected):(isToday?todayColor.muted:C.muted))}<T style={[s.navLabel,{color:tab===name?(isToday?todayColor.onSelected:C.onSelected):(isToday?todayColor.muted:C.muted)}]}>{navCaption(name,width,fontScale)}</T></Pressable>)}</View>}{modal?.type==='day-check-in'?<Sheet title="Recovery check-in" onClose={close}>
<DayCheckIn key={date} user={user} date={date} update={update}/>
<Btn label="Open Recovery laboratory" secondary onPress={()=>navigateTo('Progress','Recovery')}/>
</Sheet>:__DEV__&&CarbonShowcase&&modal?.type==='carbon'?<CarbonShowcase onClose={close}/>:modal?.type==='today-measurement'?<MeasurementEditor user={user} date={date} update={update} close={close}/>:modal?.type==='day-details'?<Sheet title={modal.hydrationOnly?'Log water':'Day details'} onClose={close}><DayDetails user={user} date={date} update={update} setDate={setDate} openDay={close} health={health} hydrationOnly={modal.hydrationOnly}/></Sheet>:modal?.type==='updates'?<Sheet title="Application updates" onClose={close}><UpdatePanel active={user.active} flush={writer.flush}/></Sheet>:modal?.type==='backup'?<Sheet title="Portable backup" onClose={close}><PortableBackup user={user} restore={person=>{
setStore(st=>({...st,users:[...st.users,person],activeId:person.id}));setTab('Today');setDate(E.dateKey());close();
}}/></Sheet>:modal?.type==='health'?<Sheet title="Connected Health" onClose={close}><HealthDashboard key={user.id} user={user} health={health}
linkedElsewhere={!!linkedHealth&&!health} service={healthService} date={date} update={update}
connect={()=>setStore(raw=>healthModel.connect(raw,user.id,Date.now()))} commit={commitHealth}
onRecovery={()=>navigateTo('Progress','Recovery')}
onRetry={()=>healthService.refresh({ foreground: true })}/></Sheet>:modal?.type==='reminders'?<Sheet title="Reminders" onClose={close}>
<ReminderControl key={user.id} user={user} update={update} automation={automation}/></Sheet>
:modal?.type==='coach'?<CoachHub user={user} health={health} initial={modal.initial} update={update} close={close} navigate={coachNavigate}/>:modal?.type==='adventure'?<AdventureHub user={user} update={update} close={close} go={adventureRoute} guide={openExercise} practice={startAdventurePractice} initialSkill={modal.skill} initialTab={modal.initial}/>:modal?.type==='exerciseHub'?<ExerciseHub route={modal} user={user} onClose={close} onBack={()=>setModal(current=>exerciseLibrary.backFromExerciseGuide(current))}
onOpen={openExercise} onFavourite={id=>update(u=>exerciseLibrary.toggleFavourite(u,id))} onSaveNote={(id,note)=>update(u=>exerciseLibrary.saveExerciseNote(u,id,note))}
onAdd={addFromGuide} footer={<RestDock session={user.active} preferences={user.workoutPrefs} onAction={restAction} monitor={false}/>}/>:modal&&<Sheet title={modal.type==='new'?'New profile':'Edit profile'} onClose={close}><ProfileForm initial={modal.type==='edit'?user.profile:null} onSave={modal.type==='edit'?p=>{update(u=>({...u,profile:p}));setModal(null)}:create} onCancel={close}/></Sheet>}</SafeAreaView></CarbonProvider>}
export default function App(){return <SafeAreaProvider><Main/></SafeAreaProvider>}
const useShellStyles=themedStyles(C=>StyleSheet.create({root:{flex:1,backgroundColor:C.bg},scroll:{flex:1,minHeight:0},dateLabel:{flex:1,minHeight:48,justifyContent:'center'},navLabel:{textAlign:'center',fontSize:11,fontWeight:'700'},iconTarget:{minWidth:48,minHeight:48,justifyContent:'center',alignItems:'center'},content:{paddingHorizontal:spacing.lg,paddingTop:spacing.md,paddingBottom:spacing.lg,gap:spacing.md},header:{paddingHorizontal:16,paddingVertical:4,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomColor:C.line,borderBottomWidth:1},sheetHeader:{paddingHorizontal:16,paddingVertical:13,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomColor:C.line,borderBottomWidth:1},brand:{fontSize:24,fontWeight:'900',letterSpacing:-1.4,color:C.text},logo:{width:31,height:31,backgroundColor:C.lime,borderRadius:9,alignItems:'center',justifyContent:'center'},avatar:{width:48,height:48,backgroundColor:C.lime,borderRadius:24,alignItems:'center',justifyContent:'center'},dateBar:{paddingHorizontal:4,flexDirection:'row',alignItems:'center',justifyContent:'space-between',backgroundColor:C.surface},text:{color:C.text,fontSize:14,lineHeight:20},muted:{color:C.muted,fontSize:12},label:{fontSize:typography.caption,fontWeight:'700'},kicker:{color:C.lime,fontSize:11,fontWeight:'800',letterSpacing:1.1},title:{fontSize:typography.display,lineHeight:44,fontWeight:'900',letterSpacing:-1.7,color:C.text},h:{fontSize:typography.heading,lineHeight:26,fontWeight:'800',letterSpacing:-.3},metric:{fontSize:17,lineHeight:23,fontWeight:'900',fontVariant:['tabular-nums'],letterSpacing:-.7,color:C.lime},card:{backgroundColor:C.card,borderRadius:16,padding:spacing.lg,gap:spacing.md},row:{flexDirection:'row',alignItems:'center',gap:9},flex:{flex:1},wrap:{flexDirection:'row',flexWrap:'wrap',gap:7},btn:{minHeight:48,paddingHorizontal:14,paddingVertical:11,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:7,backgroundColor:C.lime,borderRadius:12,flexShrink:1},secondary:{backgroundColor:C.interactive,borderWidth:1,borderColor:C.line},small:{minHeight:48,paddingHorizontal:10,paddingVertical:7},input:{minHeight:48,borderWidth:1,borderColor:C.line,borderRadius:11,backgroundColor:C.bg,color:C.text,paddingHorizontal:11,paddingVertical:9,fontSize:15},chip:{minHeight:48,justifyContent:'center',paddingHorizontal:10,paddingVertical:8,borderRadius:20,borderWidth:1,borderColor:C.line,backgroundColor:C.interactive},chipActive:{backgroundColor:C.lime,borderColor:C.lime},track:{height:6,borderRadius:8,backgroundColor:C.interactive,overflow:'hidden'},line:{paddingVertical:11,gap:9,borderBottomColor:C.line,borderBottomWidth:StyleSheet.hairlineWidth},step:{width:27,height:27,borderRadius:14,backgroundColor:C.lime,alignItems:'center',justifyContent:'center'},set:{padding:11,gap:10,borderColor:C.line,borderWidth:1,borderRadius:13,backgroundColor:C.surface},check:{height:34,width:34,borderRadius:10,backgroundColor:C.interactive,alignItems:'center',justifyContent:'center'},calendarDot:{width:30,height:30,borderRadius:15,backgroundColor:C.interactive,alignItems:'center',justifyContent:'center'},nav:{flexDirection:'row',paddingVertical:4,paddingHorizontal:10,backgroundColor:C.surface,borderTopWidth:1,borderTopColor:C.line,gap:3},navItem:{flex:1,minHeight:48,alignItems:'center',justifyContent:'center',paddingVertical:4,borderRadius:11,gap:2}}));
