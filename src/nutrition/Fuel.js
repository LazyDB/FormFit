import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { useWorkoutTheme, Button, Enter, Field, Sheet, feedback, palette, s } from '../workouts/ui';
import { FoodPicker, amountText } from './FoodPicker';
import { RecipeLibrary } from './RecipeLibrary';
import { Groceries, Pantry, Planning } from './Planning';

const E=require('../engine');
const F=require('./foods');
const D=require('./diary');
const T=require('./targets');
const P=require('./planner');
const A=require('./analytics');

const round=value=>Math.round(value).toLocaleString();
const tabs=['Diary','Planner','Groceries','Trends','Pantry'];
const macroColors={kcal:palette.volt,protein:palette.volt,carbs:palette.aqua,fat:'#B7A4FF'};

function Ring({value,max,color,unit,label,incomplete,onPress}) {
  const { s } = useWorkoutTheme();

  const radius=50, circumference=2*Math.PI*radius;
  const fraction=max?Math.min(1,Math.max(0,value/max)):0;
  const progress=useRef(new Animated.Value(fraction)).current;
  const [shown,setShown]=useState(fraction);
  useEffect(()=>{
    const listener=progress.addListener(({value})=>setShown(value));
    return ()=>progress.removeListener(listener);
  },[progress]);
  useEffect(()=>{
    let active=true;
    AccessibilityInfo.isReduceMotionEnabled().then(reduced=>{
      if(!active)return;
      if(reduced)progress.setValue(fraction);
      else Animated.timing(progress,{toValue:fraction,duration:260,useNativeDriver:false}).start();
    }).catch(()=>progress.setValue(fraction));
    return ()=>{active=false;progress.stopAnimation();};
  },[fraction,progress]);
  return <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${round(value)} ${unit}. Open target settings`} onPress={onPress} style={local.ring}>
    <Svg width={120} height={120} viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
      <Circle cx={60} cy={60} r={radius} stroke="#345061" strokeWidth={8} fill="none" />
      <Circle cx={60} cy={60} r={radius} stroke={color} strokeWidth={8} fill="none" rotation={-90}
        originX={60} originY={60} strokeDasharray={[circumference,circumference]} strokeDashoffset={circumference*(1-shown)} strokeLinecap="round" />
    </Svg>
    <Text numberOfLines={1} adjustsFontSizeToFit style={local.ringValue}>{round(value)}</Text>
    <Text style={s.muted}>{incomplete?'known ':''}{unit}</Text>
  </Pressable>;
}

function TargetsSheet({ user,target,close,update }) {
  const { s } = useWorkoutTheme();

  const stored=D.nutrition(user);
  const [values,setValues]=useState(Object.fromEntries(F.macroKeys.map(key=>[key,target[key]??''])));
  const [context,setContext]=useState(stored.context||{});
  const [error,setError]=useState('');
  const scoped=T.targets(user.profile,stored.targets,context);
  function save(manual) {
    if(manual&&scoped.blocked)return;
    const issue=manual?T.validateManual(values):'';
    if(issue)return setError(issue);
    update(current=>D.patchNutrition(current,state=>({...state,context,targets:manual?{...values}:null})));
    close();
  }
  return <Sheet title="Nutrition targets" close={close}>
    <Text style={s.body}>{T.method}</Text>
    <Text style={s.muted}>Estimates use the saved profile. Where sex is unspecified, the equation uses the midpoint of its two constants.</Text>
    <Button label="Pregnant or breastfeeding" selected={!!context.pregnant} onPress={()=>setContext(value=>({...value,pregnant:!value.pregnant}))} />
    <Button label="I need individual nutrition guidance" selected={!!context.special} onPress={()=>setContext(value=>({...value,special:!value.special}))} />
    {scoped.blocked?<><Text style={s.body}>{scoped.warning}</Text><Button primary label="Save and pause estimates" onPress={()=>save(false)} /></>:<>
      <Text style={s.heading}>{target.manual?'Manual targets':'Current estimate'}</Text>
      <View style={s.wrap}>{F.macroKeys.map(key=><Field key={key} label={`${F.labels[key]} (${F.nutrientUnit(key)})`} value={values[key]}
        number onChange={value=>setValues(current=>({...current,[key]:value}))} />)}</View>
      <Button primary label="Confirm manual targets" onPress={()=>save(true)} />
      <Button label="Use calculated estimates" onPress={()=>save(false)} />
    </>}
    {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
  </Sheet>;
}

function Calendar({user,date,setDate,close}) {
  const { s } = useWorkoutTheme();

  const [month,setMonth]=useState(date.slice(0,7));
  const first=new Date(month+'-01T12:00:00');
  const today=E.dateKey();
  const length=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
  const change=delta=>{const next=new Date(first.getFullYear(),first.getMonth()+delta,1,12);setMonth(E.dateKey(next).slice(0,7));};
  return <Sheet title="Nutrition calendar" close={close}>
    <View style={s.row}><Button compact icon="chevron-back" accessibilityLabel="Previous month" onPress={()=>change(-1)} />
      <Text style={[s.heading,s.flex]}>{first.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</Text>
      <Button compact icon="chevron-forward" accessibilityLabel="Next month" disabled={month>=today.slice(0,7)} onPress={()=>change(1)} /></View>
    <Text style={s.muted}>A dot marks days with food entries.</Text>
    <View style={s.wrap}>{Array.from({length},(_,index)=>{
      const key=`${month}-${String(index+1).padStart(2,'0')}`;
      const logged=!!user.days[key]?.foods?.length;
      return <Button compact key={key} label={`${index+1}${logged?' ·':''}`} accessibilityLabel={`${key}${logged?', food logged':''}`}
        disabled={key>today} selected={key===date} onPress={()=>{setDate(key);close();}} />;
    })}</View>
  </Sheet>;
}

function CopySheet({ user,date,categories,defaultMeal,onCopy,onCombo,close }) {
  const { s } = useWorkoutTheme();

  const [source,setSource]=useState(D.dateShift(date,-1));
  const [meal,setMeal]=useState(defaultMeal||'');
  const [error,setError]=useState('');
  const n=D.nutrition(user);
  return <Sheet title="Copy food logs" close={close}>
    <Field label="Source date (YYYY-MM-DD)" value={source} onChange={setSource} />
    <View style={s.wrap}>{['',...categories,'Unassigned'].map(item=><Button compact key={item||'all'} label={item||'Whole day'}
      selected={meal===item} onPress={()=>setMeal(item)} />)}</View>
    <Button primary label="Copy into selected day" onPress={()=>{
      if(!D.validDate(source)||source>=date||!E.getDay(user,source).foods.some(item=>!meal||D.mealOf(item)===meal))return setError('Choose an earlier date containing the selected food logs.');
      onCopy(source,meal);
    }} />
    {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
    {!!n.combos?.length&&<View style={s.stack}><Text style={s.heading}>Favourite meal combinations</Text>{n.combos.map(combo=>
      <Button key={combo.id} label={combo.label} onPress={()=>onCombo(combo,meal)} />)}</View>}
  </Sheet>;
}

function TrendScreen({ user,date,target }) {
  const { s, palette } = useWorkoutTheme();

  const [range,setRange]=useState(7);
  const [metric,setMetric]=useState('kcal');
  const [selected,setSelected]=useState('');
  const data=useMemo(()=>A.trends(user,date,range),[user,date,range]);
  const tips=useMemo(()=>A.coach(user,date,target),[user,date,target.kcal,target.protein,target.manual,target.blocked]);
  const points=data.days.map(item=>({date:item.date,value:metric==='water'?(item.water||null):item.logged?item.totals[metric]:null,
    partial:metric!=='water'&&item.logged&&item.totals.missing[metric]>0}));
  const max=Math.max(1,...points.map(point=>point.value||0));
  const focus=points.find(point=>point.date===selected);
  const summary=item=>item?`${amountText(item.value)} across ${item.count} fully reported day${item.count===1?'':'s'}`:'Insufficient complete entries';
  const state=D.nutrition(user);
  const plan=state.plans?.[P.weekKey(date)];
  const estimate=plan?P.budget(P.grocery(plan,state.pantry,state.prices?.[plan.currency])):null;
  return <View style={s.stack}>
    <Text style={s.title}>Nutrition trends</Text>
    <View style={s.wrap}>{[1,7,30].map(option=><Button compact key={option} label={option===1?'Day':`${option} days`} selected={range===option}
      onPress={()=>{setRange(option);setSelected('');}} />)}</View>
    <View style={s.wrap}>{['kcal','protein','fibre','water','sodium','calcium','iron','potassium'].map(option=><Button compact key={option}
      label={option==='water'?'Hydration':F.labels[option]} selected={metric===option} onPress={()=>setMetric(option)} />)}</View>
    <View style={s.panel}><Text style={s.heading}>{metric==='water'?'Hydration':F.labels[metric]}</Text>
      <Text style={s.muted}>Select a day for its logged value. Gaps represent missing data.</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={range===30} contentContainerStyle={local.chart}>
        {points.map(point=><Pressable key={point.date} accessibilityRole="button" accessibilityLabel={`${point.date}, ${point.value==null?'no entry':amountText(point.value)}`}
          style={local.chartSlot} onPress={()=>{feedback();setSelected(point.date);}}>
          <View style={{height:point.value==null?2:Math.max(3,point.value/max*104),backgroundColor:point.date===selected?palette.volt:point.partial?'#507082':point.value==null?palette.line:palette.aqua,borderRadius:3}} />
        </Pressable>)}
      </ScrollView>
      {!!focus&&<Text style={s.body}>{focus.date} · {focus.value==null?'No entries':`${amountText(focus.value)} ${metric==='water'?'ml':F.nutrientUnit(metric)}`}{focus.partial?' · partial':''}</Text>}
    </View>
    <View style={s.panel}><Text style={s.heading}>Average intake</Text>
      <Text style={s.body}>Calories · {summary(data.calories)}</Text>
      {data.macros.map(item=><Text key={item.key} style={s.body}>{F.labels[item.key]} · {summary(item.mean)}</Text>)}
      {!!data.distribution&&<Text style={s.muted}>Macro energy share · {Object.entries(data.distribution).map(([key,value])=>`${F.labels[key]} ${value}%`).join(' · ')}</Text>}
      <Text style={s.body}>Fibre · {summary(data.fibre)}</Text>
      <Text style={s.muted}>{data.logged} of {range} days have food logs. A fully reported day may still have unlogged meals.</Text>
    </View>
    <View style={s.panel}><Text style={s.heading}>Training and rest days</Text>
      <Text style={s.body}>Training · {summary(data.training)}</Text><Text style={s.body}>Rest · {summary(data.rest)}</Text>
      <Text style={s.muted}>Training days come from saved workouts.</Text></View>
    {!!estimate&&<View style={s.panel}><Text style={s.heading}>Weekly grocery estimate</Text>
      <Text style={s.body}>{plan.currency} {estimate.purchase.toFixed(2)} known package costs · {estimate.unpriced} unpriced items</Text></View>}
    <View style={s.panel}><Text style={s.heading}>Weekly review</Text>{tips.map(tip=><Text key={tip} style={s.body}>{tip}</Text>)}</View>
  </View>;
}

function DiaryNote({user,date,update,announce}) {
  const { s } = useWorkoutTheme();

  const [note,setNote]=useState(E.getDay(user,date).nutritionNote || '');
  return <View style={s.panel}>
    <Field label="Daily nutrition note" value={note} multiline maxLength={1500} onChange={setNote} />
    <Button compact label="Save note" onPress={()=>{update(current=>D.patchDay(current,date,day=>({...day,nutritionNote:note.trim()})));announce('Daily note saved.');}} />
  </View>;
}

export function Fuel({ user,update,date,setDate,initialRoute }) {
  const { s, palette } = useWorkoutTheme();

  const n=D.nutrition(user);
  const [tab,setTab]=useState(tabs.includes(initialRoute?.section)?initialRoute.section:'Diary');
  const [panel,setPanel]=useState(initialRoute?.section==='Recipes'?'recipes':initialRoute?.scanBarcode?'scan':initialRoute?.logFood?'picker':null);
  const [meal,setMeal]=useState('Lunch');
  const [entry,setEntry]=useState(null);
  const [metric,setMetric]=useState('kcal');
  const [newCategory,setNewCategory]=useState('');
  const [comboName,setComboName]=useState('');
  const [notice,setNotice]=useState('');
  const target=T.targets(user.profile,n.targets,n.context);
  const day=E.getDay(user,date);
  const consumed=useMemo(()=>F.totals(day.foods),[day.foods]);
  const categories=[...new Set([...D.categories,...(n.categories||[])])];
  const groupOptions=[...new Set([...categories,...day.foods.map(D.mealOf)])];
  const week=n.plans?.[P.weekKey(date)];
  const storedPlan=week?.days.find(item=>item.date===date);
  const spending=useMemo(()=>week?P.budget(P.grocery(week,n.pantry,n.prices?.[week.currency],n.shopping?.[week.start]?.additions)):null,
    [week,n.pantry,n.prices,n.shopping]);
  const today=E.dateKey();
  function announce(message){setNotice(message);feedback(true);}
  function openPicker(category,food=null){setMeal(category);setEntry(food);setPanel('picker');}
  function logFood(food,qty,category,portionInfo,entryId) {
    const data=D.snapshot(food,qty,category,entryId,portionInfo);
    update(current=>entryId?D.editEntry(current,date,entryId,data):D.rememberFood(D.addEntries(current,date,[data]),food));
    setPanel(null);announce(entryId?'Entry updated.':'Food logged.');
  }
  function logMeal(items,category,name,dayKey=date,planRef) {
    if(!items.length||dayKey>today)return;
    const groupId=E.uid();
    const rows=items.map(item=>({...D.snapshot(item,item.qty,category),recipeName:name,recipeGroup:groupId,planRef}));
    update(current=>D.addEntries(current,dayKey,rows));
    setPanel(null);setDate(dayKey);setTab('Diary');announce(`${name} logged.`);
  }
  function saveCategory(){
    const name=newCategory.trim();
    if(!name||[...groupOptions,'Unassigned'].some(value=>value.toLowerCase()===name.toLowerCase()))return;
    update(current=>D.patchNutrition(current,state=>({...state,categories:[...(state.categories||[]),name]})));
    setNewCategory('');setPanel(null);announce('Meal category added.');
  }
  const hydration = (<View style={s.panel}>
        <View style={s.row}><View style={s.flex}><Text style={s.kicker}>HYDRATION</Text><Text style={s.heading}>{round(Number(day.water)||0)} ml logged</Text></View>
          <Button compact label="−250" accessibilityLabel="Remove 250 millilitres" onPress={()=>update(current=>D.hydrate(current,date,-250))} />
          <Button compact primary label="+250" accessibilityLabel="Add 250 millilitres" onPress={()=>update(current=>D.hydrate(current,date,250))} /></View>
      </View>);
  return <Enter>
    <View style={s.row}>
      <Button compact icon="chevron-back" accessibilityLabel="Previous nutrition day" onPress={()=>{setDate(D.dateShift(date,-1));setNotice('');}} />
      <View style={s.flex}><Button label={date===today?`Today · ${date}`:date} icon="calendar-outline" onPress={()=>setPanel('calendar')} /></View>
      <Button compact icon="chevron-forward" accessibilityLabel="Next nutrition day" disabled={date>=today} onPress={()=>{setDate(D.dateShift(date,1));setNotice('');}} />
    </View>
    <View style={s.wrap}>{tabs.map(option=><Button compact key={option} label={option} selected={tab===option} onPress={()=>{setTab(option);setNotice('');}} />)}</View>
    {!!notice&&<Text accessibilityLiveRegion="polite" style={local.notice}>{notice}</Text>}
    {tab==='Diary'&&<>
      {initialRoute?.hydration&&hydration}
      <LinearGradient colors={[palette.hero,palette.heroEnd]} style={s.hero}>
        <Text style={s.kicker}>FUEL</Text><Text accessibilityRole="header" style={s.title}>Daily nutrition</Text>
        <View style={local.heroStats}>
          <Ring value={consumed[metric]} max={target[metric]} color={macroColors[metric]} unit={F.nutrientUnit(metric)}
            label={F.labels[metric]} incomplete={consumed.missing[metric]>0} onPress={()=>{feedback();setPanel('targets');}} />
          <View style={s.flex}><Text style={s.heading}>{F.labels[metric]}</Text>
            <Text style={s.body}>{target[metric]==null?'No active target':consumed.missing[metric]?'Remaining unavailable':
              consumed[metric]<=target[metric]?`${round(target[metric]-consumed[metric])} ${F.nutrientUnit(metric)} remaining`:
              `${round(consumed[metric]-target[metric])} ${F.nutrientUnit(metric)} above target`}</Text>
            {target[metric]!=null&&<Text style={s.muted}>{target[metric]} {F.nutrientUnit(metric)} {target.manual?'manual target':'estimated target'}</Text>}
          </View>
        </View>
        <View style={s.wrap}>{F.macroKeys.map(key=><Button compact key={key} label={F.labels[key]} selected={metric===key} onPress={()=>setMetric(key)} />)}</View>
        <View style={s.wrap}>{F.macroKeys.slice(1).map(key=><View key={key} style={local.macro}>
          <Text style={[s.muted,{color:macroColors[key]}]}>{F.labels[key]}</Text>
          <View style={local.track}><View style={{height:5,borderRadius:3,backgroundColor:macroColors[key],
            width:`${target[key]?Math.min(100,consumed[key]/target[key]*100):0}%`}} /></View>
          <Text style={s.body}>{round(consumed[key])} g{target[key]!=null?` / ${target[key]}`:''}{consumed.missing[key]?' · partial':''}</Text></View>)}</View>
        <Button primary label="Log food" icon="add" onPress={()=>openPicker(meal)} />
        {!!target.warning&&<Text style={s.muted}>{target.warning}</Text>}
      </LinearGradient>
      <View style={s.wrap}><Button compact label="Recipes" icon="book-outline" onPress={()=>setPanel('recipes')} />
        <Button compact label="Copy meals" icon="copy-outline" onPress={()=>setPanel('copy')} />
        <Button compact label="Targets" icon="options-outline" onPress={()=>setPanel('targets')} /></View>
      {!initialRoute?.hydration&&hydration}
      {!!spending&&<View style={s.panel}><Text style={s.kicker}>WEEKLY BUDGET</Text>
        <Text style={s.heading}>{week.currency} {spending.purchase.toFixed(2)} / {week.budget}</Text>
        <Text style={s.muted}>Known package estimates · {spending.unpriced} unpriced items</Text>
        <Button compact label="View planner" onPress={()=>setTab('Planner')} /></View>}
      <View style={s.row}><Text style={[s.heading,s.flex]}>Daily timeline</Text>
        <Button compact label="Add meal" onPress={()=>setPanel('category')} /></View>
      {groupOptions.map(category=>{
        const items=day.foods.filter(item=>D.mealOf(item)===category);
        const planned=storedPlan?.meals.find(item=>item.slot===category);
        const logged=items.some(item=>item.planRef?.week===week?.start&&item.planRef?.slot===category&&item.planRef?.date===date&&item.planRef?.recipeId===planned?.recipeId);
        const totals=F.totals(items);
        return <View style={local.timeline} key={category}>
          <View style={s.row}><View style={s.flex}><Text style={s.heading}>{category}</Text><Text style={s.muted}>{items.length?`${round(totals.kcal)} known kcal`:'No food logged'}</Text></View>
            <Button compact icon="add" accessibilityLabel={`Add food to ${category}`} onPress={()=>openPicker(category)} /></View>
          {!!planned&&<View style={s.rule}><Text style={s.muted}>{logged?'Logged from plan':'Planned'} · {planned.name}</Text>
            {!logged&&<Button compact label="Review planned meal" onPress={()=>setTab('Planner')} />}</View>}
          {items.map((item,index)=><View key={item.entryId||`legacy-${index}`} style={s.rule}>
            <View style={s.row}><View style={s.flex}><Text style={s.body}>{item.name}</Text>
              <Text style={s.muted}>{item.recipeName?`${item.recipeName} · `:''}{item.portionInfo?`${item.portionInfo.amount} ${item.portionInfo.unit}`:`${amountText(F.asNumber(item.qty))} servings`} · {F.asNumber(item.kcal)==null?'Calories unknown':`${round(item.kcal*item.qty)} kcal`}</Text></View>
              <Button compact icon="create-outline" accessibilityLabel={`Edit ${item.name}`} onPress={()=>openPicker(category,item)} /></View>
            <View style={s.wrap}><Button compact icon="copy-outline" accessibilityLabel={`Duplicate ${item.name}`} onPress={()=>{
              update(current=>D.addEntries(current,date,[{...item,entryId:E.uid()}]));announce('Entry duplicated.');
            }} />
              <Button compact danger icon="trash-outline" accessibilityLabel={`Remove ${item.name}`} onPress={()=>Alert.alert('Remove food entry?',item.name,[
                {text:'Cancel'},{text:'Remove',style:'destructive',onPress:()=>{update(current=>D.editEntry(current,date,item.entryId,null));announce('Entry removed.');}},
              ])} /></View>
          </View>)}
          {!!items.length&&<Button compact label="Favourite meal combination" icon="bookmark-outline" onPress={()=>{setMeal(category);setComboName(category);setPanel('combo');}} />}
        </View>;
      })}
      <DiaryNote key={date} user={user} date={date} update={update} announce={announce} />
      <View style={s.panel}><Text style={s.heading}>Nutrition insight</Text><Text style={s.body}>{A.coach(user,date,target).at(0)}</Text>
        <Button compact label="Open weekly review" onPress={()=>setTab('Trends')} /></View>
    </>}
    {tab==='Planner'&&<Planning user={user} date={date} target={target} update={update} onLog={logMeal} />}
    {tab==='Groceries'&&<Groceries user={user} update={update} />}
    {tab==='Pantry'&&<Pantry user={user} update={update} />}
    {tab==='Trends'&&<TrendScreen user={user} date={date} target={target} />}
    {panel==='calendar'&&<Calendar user={user} date={date} setDate={key=>{setDate(key);setNotice('');}} close={()=>setPanel(null)} />}
    {panel==='targets'&&<TargetsSheet user={user} target={target} update={update} close={()=>setPanel(null)} />}
    {(panel==='picker'||panel==='scan')&&<FoodPicker user={user} update={update} categories={categories} initialMeal={meal}
      initial={entry?{food:entry,meal,edit:true}:null} initialScan={panel==='scan'} dismiss={()=>setPanel(null)} onLog={logFood} />}
    {panel==='recipes'&&<RecipeLibrary initialRecipeId={initialRoute?.recipeId} user={user} update={update} categories={categories} initialMeal={meal} close={()=>setPanel(null)} onLog={(items,name,category)=>logMeal(items,category,name)} />}
    {panel==='copy'&&<CopySheet user={user} date={date} categories={categories} close={()=>setPanel(null)}
      onCopy={(source,category)=>{update(current=>D.copyEntries(current,source,date,category));setPanel(null);announce('Food logs copied.');}}
      onCombo={(combo,category)=>{update(current=>D.addEntries(current,date,combo.entries.map(item=>({...item,entryId:E.uid(),meal:category||D.mealOf(item)}))));setPanel(null);announce('Favourite combination logged.');}} />}
    {panel==='category'&&<Sheet title="New meal category" close={()=>setPanel(null)}>
      <Field label="Meal category name" value={newCategory} maxLength={36} onChange={setNewCategory} />
      <Button primary label="Add category" disabled={!newCategory.trim()||[...groupOptions,'Unassigned'].some(value=>value.toLowerCase()===newCategory.trim().toLowerCase())} onPress={saveCategory} />
    </Sheet>}
    {panel==='combo'&&<Sheet title="Favourite meal combination" close={()=>setPanel(null)}>
      <Field label="Combination name" value={comboName} maxLength={60} onChange={setComboName} />
      <Button primary label="Save combination" disabled={!comboName.trim()} onPress={()=>{update(current=>D.saveCombo(current,date,meal,comboName));setPanel(null);announce('Meal combination saved.');}} />
    </Sheet>}
  </Enter>;
}

const local=StyleSheet.create({
  ring:{width:120,height:120,alignItems:'center',justifyContent:'center'},
  ringValue:{color:palette.text,fontSize:28,fontWeight:'900',maxWidth:95},
  heroStats:{flexDirection:'row',alignItems:'center',gap:14},
  macro:{flexGrow:1,minWidth:75,gap:3},
  track:{height:5,borderRadius:3,backgroundColor:'#385365'},
  timeline:{borderLeftWidth:2,borderColor:'#31575B',paddingHorizontal:13,paddingVertical:10,gap:9,backgroundColor:palette.panel,borderRadius:10},
  notice:{color:palette.volt,fontWeight:'700',padding:10},
  chart:{flexGrow:1,flexDirection:'row',height:114,alignItems:'flex-end',gap:2},
  chartSlot:{flexGrow:1,minWidth:44,justifyContent:'flex-end',minHeight:44,paddingHorizontal:2},
});
