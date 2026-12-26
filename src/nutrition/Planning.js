import React, { useMemo, useState } from 'react';
import { Alert, Share, View } from 'react-native';
import { Text } from '../design/Text';
import { useWorkoutTheme, Button, Field, Sheet, s } from '../workouts/ui';
import { amountText } from './FoodPicker';

const E=require('../engine');
const F=require('./foods');
const R=require('./recipes');
const P=require('./planner');
const D=require('./diary');

const money=(currency,value)=>value==null?'Unpriced':`${currency} ${value.toFixed(2)}`;
const toggle=(items,value)=>items.includes(value)?items.filter(item=>item!==value):[...items,value];

function PlannerForm({ initial, blocked, onSave }) {
  const { s } = useWorkoutTheme();

  const [values,setValues]=useState(initial);
  const [exclusions,setExclusions]=useState(initial.exclusions.join(', '));
  const [error,setError]=useState('');
  const patch=(key,value)=>setValues(current=>({...current,[key]:value}));
  const options=(key,items,multi=false)=><View style={s.wrap}>{items.map(item=><Button compact key={item} label={String(item)}
    selected={multi?values[key].includes(item):values[key]===item} onPress={()=>patch(key,multi?toggle(values[key],item):item)} />)}</View>;
  function save() {
    const next={...values, exclusions:exclusions.split(',').map(value=>value.trim().toLowerCase()).filter(Boolean).slice(0,30)};
    const issue=P.validate(next);
    if(issue)return setError(issue);
    for(const key of ['kcal','protein','budget','maxTime','servings']) next[key]=Number(next[key]);
    onSave(next);
  }
  return <View style={s.stack}>
    <Text style={s.heading}>Nutrition and cost</Text>
    <View style={s.wrap}><Field label="Daily calories per person" value={values.kcal} number onChange={value=>patch('kcal',value)} />
      <Field label="Daily protein g per person" value={values.protein} number onChange={value=>patch('protein',value)} />
      <Field label="Weekly grocery budget" value={values.budget} number onChange={value=>patch('budget',value)} /></View>
    {options('currency',P.currencies)}
    {values.currency!=='AUD'&&<Text style={s.muted}>Enter local prices in Groceries. AUD example prices are excluded in this currency.</Text>}
    <Text style={s.heading}>Diet and exclusions</Text>{options('diet',P.dietOptions)}{options('allergens',P.allergies,true)}
    <Field label="Exclude ingredients (comma separated)" value={exclusions} onChange={setExclusions} />
    <Text style={s.muted}>Filters use known ingredients and cannot certify allergens, cross-contact or religious compliance. Check product labels and certification.</Text>
    <Text style={s.heading}>Cooking preferences</Text>{options('cuisines',P.cuisines,true)}
    <Text style={s.muted}>Preferred cuisines get priority.</Text>
    {options('equipment',P.equipment,true)}{options('level',['Beginner','Confident'])}
    <Text style={s.muted}>Meals per day</Text>{options('meals',[2,3,4])}
    <View style={s.wrap}><Field label="People to feed" number value={values.servings} onChange={value=>patch('servings',value)} />
      <Field label="Total minutes per meal" number value={values.maxTime} onChange={value=>patch('maxTime',value)} /></View>
    <Button label="Prefer batch-friendly meals" compact selected={values.batch} onPress={()=>patch('batch',!values.batch)} />
    {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
    <Button primary label="Save planner settings" disabled={blocked} onPress={save} />
  </View>;
}

function PlanMeal({meal,plan,date,prices,onChange,onLog}) {
  const { s } = useWorkoutTheme();

  const [expanded,setExpanded]=useState(false);
  const [servings,setServings]=useState('1');
  const totals=F.totals(meal.items);
  const recipe=meal.recipe || R.recipeIndex.get(meal.recipeId);
  const costs=P.mealCost(meal.items,plan.currency,prices);
  const price=costs.missing===meal.items.length?null:costs.value;
  return <View style={s.panel}>
    <Text style={s.kicker}>{meal.slot.toUpperCase()}{meal.locked?' · LOCKED':''}</Text>
    <Text style={s.heading}>{meal.name}</Text>
    <Text style={s.muted}>{amountText(totals.kcal)} kcal · {amountText(totals.protein)} g protein · {price==null?'No local price estimate':`${costs.missing?'Partial ':''}${money(plan.currency,price)} / person`}</Text>
    {price!=null && plan.servings>1&&<Text style={s.muted}>{money(plan.currency,price*plan.servings)} known ingredient cost for {plan.servings} people</Text>}
    <View style={s.wrap}>
      <Button compact label={expanded?'Hide ingredients':'View meal'} onPress={()=>setExpanded(value=>!value)} />
      <Button compact label={meal.locked?'Unlock':'Lock'} selected={meal.locked} onPress={()=>onChange('lock')} />
      <Button compact label="Replace meal" disabled={meal.locked} onPress={()=>onChange('regenerate')} />
    </View>
    {expanded&&<View style={s.stack}>
      <Text style={s.muted}>Quantities shown for the whole household ({plan.servings}).</Text>
      {meal.items.map((item,index)=><View style={s.rule} key={`${item.id}-${index}`}><Text style={s.body}>
        {item.amount?`${amountText(item.qty*item.amount*plan.servings)} ${item.unit}`:`${amountText(item.qty*plan.servings)} servings`} · {item.name}</Text>
        {!meal.locked&&<View style={s.wrap}>{(R.substitutions[item.id]||[]).map(id=>F.index.get(id)).filter(food=>F.foodAllowed(food,plan.options)).map(food=>
          <Button compact key={food.id} label={`Use ${food.name}`} onPress={()=>onChange('substitute',index,food.id)} />)}</View>}
      </View>)}
      {!!recipe&&<View style={s.stack}>
        <Text style={s.heading}>Preparation</Text>
        {!!meal.substituted&&<Text style={s.muted}>Adapt the original method for substituted ingredients.</Text>}
        {recipe.steps.map((step,index)=><Text key={index} style={s.body}>{index+1}. {step}</Text>)}
        {!!recipe.storage&&<Text style={s.muted}>{recipe.storage}</Text>}
      </View>}
      <Field label="Personal servings to log" value={servings} number onChange={setServings} />
      {date>E.dateKey()&&<Text style={s.muted}>This meal can be logged on or after its planned date.</Text>}
      <Button primary label={`Log to diary on ${date}`} disabled={date>E.dateKey()||!F.numeric(servings,.01,100)} onPress={()=>onLog(meal.items.map(item=>({...item,qty:item.qty*Number(servings)})),meal.slot,meal.name)} />
    </View>}
  </View>;
}

export function Planning({user,date,target,update,onLog}) {
  const { s } = useWorkoutTheme();

  const n=D.nutrition(user);
  const [showSettings,setShowSettings]=useState(false);
  const [review,setReview]=useState(null);
  const [visibleWeek,setVisibleWeek]=useState(null);
  const [error,setError]=useState('');
  const start=visibleWeek || P.weekKey(date);
  const plan=n.plans?.[start];
  const day=plan?.days.find(item=>item.date===date)||plan?.days[0];
  const [dayOverride,setDayOverride]=useState('');
  const selectedDay=plan?.days.find(item=>item.date===dayOverride)||day;
  const options=P.settings(user,target);
  const spend=plan?P.budget(P.grocery(plan,n.pantry,n.prices?.[plan.currency],n.shopping?.[start]?.additions)):null;
  function persist(next) {
    update(current=>D.patchNutrition(current,state=>({...state,activeWeek:next.start,plans:{...state.plans,[next.start]:next}})));
  }
  function generate() {
    if(target.blocked)return;
    const result=P.generate(start,options,n.pantry,plan,n.customRecipes,n.prices?.[options.currency]);
    if(result.error){setError(result.error);return;}
    setError('');
    if(plan) {
      const old=P.budget(P.grocery(plan,n.pantry,n.prices?.[plan.currency]));
      const revised=P.budget(P.grocery(result.plan,n.pantry,n.prices?.[result.plan.currency]));
      setReview({plan:result.plan,old,oldCurrency:plan.currency,revised});
    } else persist(result.plan);
  }
  function change(date,meal,action,index,id) {
    setError('');
    if(action==='lock')return persist(P.patchMeal(plan,date,meal.slot,current=>({...current,locked:!current.locked})));
    if(action==='substitute')return persist(P.substitute(plan,date,meal.slot,index,id));
    const result=P.regenerate(plan,date,meal.slot,n.pantry||[],n.customRecipes||[],n.prices?.[plan.currency]);
    if(result.error)setError(result.error);
    else persist(result.plan);
  }
  return <View style={s.stack}>
    <Text style={s.title}>Weekly planner</Text>
    <Text style={s.muted}>Planned meals stay separate from your diary until you log them.</Text>
    <View style={s.wrap}>
      <Button compact label="Previous week" onPress={()=>{setVisibleWeek(D.dateShift(start,-7));setDayOverride('');}} />
      <Button compact label="Selected week" selected={!visibleWeek} onPress={()=>{setVisibleWeek(null);setDayOverride('');}} />
      <Button compact label="Next week" onPress={()=>{setVisibleWeek(D.dateShift(start,7));setDayOverride('');}} />
    </View>
    <Text style={s.muted}>Week beginning {start}</Text>
    <View style={s.wrap}>
      {Object.keys(n.plans||{}).sort().reverse().slice(0,8).map(value=><Button compact key={value} label={value} selected={visibleWeek===value} onPress={()=>{setVisibleWeek(value);setDayOverride('');}} />)}</View>
    <View style={s.wrap}><Button label="Planner settings" icon="options-outline" onPress={()=>setShowSettings(true)} />
      <Button primary label={plan?'Regenerate week':'Generate seven-day plan'} disabled={target.blocked} onPress={generate} /></View>
    {target.blocked&&<Text style={s.muted}>Automatic meal planning is paused. The recipe library and food diary are still available.</Text>}
    {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
    {plan&&<>
      <View style={s.panel}>
        <Text style={s.kicker}>WEEK OF {plan.start}</Text>
        <Text style={s.heading}>{money(plan.currency,spend.purchase)} estimated packages · {money(plan.currency,plan.budget)} budget</Text>
        <Text style={s.muted}>{money(plan.currency,spend.consumption)} known consumption · {spend.unpricedConsumption} unpriced ingredients · {spend.unpriced} unpriced grocery rows</Text>
        <Text style={s.muted}>{spend.purchase>plan.budget?'Known purchase costs already exceed the budget.':'Compare with your actual checkout price. Unpriced items are excluded.'}</Text>
        <Button compact label={n.activeWeek===start?'Shopping list selected':'Use this week for shopping'} selected={n.activeWeek===start}
          onPress={()=>update(current=>D.patchNutrition(current,state=>({...state,activeWeek:start})))} />
      </View>
      <View style={s.wrap}>{plan.days.map(item=><Button compact key={item.date} label={item.date.slice(5)} selected={selectedDay?.date===item.date} onPress={()=>setDayOverride(item.date)} />)}</View>
      {selectedDay&&(()=>{
        const items=selectedDay.meals.flatMap(meal=>meal.items);
        const daily=F.totals(items);
        const dailyCost=P.mealCost(items,plan.currency,n.prices?.[plan.currency]);
        return <View style={s.stack}>
          <Text style={s.heading}>{selectedDay.date}</Text>
          <Text style={s.muted}>{amountText(daily.kcal)} / {plan.kcal} kcal · {amountText(daily.protein)} / {plan.protein} g protein per person</Text>
          {dailyCost.missing<items.length&&<Text style={s.muted}>Known daily consumption · {money(plan.currency,dailyCost.value*plan.servings)}{dailyCost.missing?' plus unpriced ingredients':''}</Text>}
          {(Math.abs(daily.kcal-plan.kcal)>.15*plan.kcal||daily.protein<.85*plan.protein)&&<Text style={s.muted}>This day falls outside the target range. Try a different meal or review the constraints.</Text>}
          {selectedDay.meals.map(meal=><PlanMeal key={`${selectedDay.date}-${meal.slot}-${meal.recipeId}`} meal={meal} plan={plan} date={selectedDay.date} prices={n.prices?.[plan.currency]}
            onChange={(action,index,id)=>change(selectedDay.date,meal,action,index,id)}
            onLog={(items,slot,name)=>onLog(items,slot,name,selectedDay.date,{week:start,slot,date:selectedDay.date,recipeId:meal.recipeId})} />)}
        </View>;
      })()}
    </>}
    {showSettings&&<Sheet title="Planner settings" close={()=>setShowSettings(false)}>
      <PlannerForm blocked={target.blocked} initial={options} onSave={values=>{update(current=>D.patchNutrition(current,state=>({...state,planner:values})));setShowSettings(false);}} />
    </Sheet>}
    {review&&<Sheet title="Compare meal plans" close={()=>setReview(null)}>
      <Text style={s.body}>Current · {money(review.oldCurrency,review.old.purchase)} packages · {review.old.unpriced} unpriced rows</Text>
      <Text style={s.body}>Proposed · {money(review.plan.currency,review.revised.purchase)} packages · {review.revised.unpriced} unpriced rows</Text>
      <Button primary label="Use proposed plan" onPress={()=>{persist(review.plan);setReview(null);}} />
    </Sheet>}
  </View>;
}

export function Groceries({ user,update }) {
  const { s } = useWorkoutTheme();

  const n=D.nutrition(user);
  const start=n.activeWeek;
  const plan=n.plans?.[start];
  const list=n.shopping?.[start] || {};
  const [editor,setEditor]=useState(null);
  const [note,setNote]=useState(null);
  const [error,setError]=useState('');
  const rows=useMemo(()=>plan?P.grocery(plan,n.pantry,n.prices?.[plan.currency],list.additions):[],[plan,n.pantry,n.prices,list.additions]);
  if(!plan)return <View style={s.panel}><Text style={s.heading}>Your shopping list</Text><Text style={s.muted}>Generate a weekly plan in Planner to consolidate its ingredients.</Text></View>;
  const spend=P.budget(rows);
  const patchList=fn=>update(current=>D.patchNutrition(current,state=>({...state,shopping:{...state.shopping,[start]:fn(state.shopping?.[start]||{})}})));
  function edit(row) {setError('');setEditor(row?{...row,manual:row.manual,existing:true}:{name:'',needed:'',pack:'',price:'',category:'Other',unit:'g',manual:true});}
  function save() {
    if(!editor.name.trim()||!F.numeric(editor.needed,0,100000)||
      (editor.pack!==''&&editor.pack!=null&&!F.numeric(editor.pack,.001,100000))||
      (editor.price!==''&&editor.price!=null&&!F.numeric(editor.price,0,100000)))return setError('Check the item name, quantity, package size and price.');
    const values={needed:Number(editor.needed),pack:F.asNumber(editor.pack),price:F.asNumber(editor.price)};
    if(editor.manual) {
      const item={...values,id:editor.id||`shopping-${E.uid()}`,name:editor.name.trim(),category:editor.category,unit:editor.unit,manual:true,currency:plan.currency};
      patchList(current=>({...current,additions:[...(current.additions||[]).filter(row=>row.id!==item.id),item]}));
    } else {
      update(current=>D.patchNutrition(current,state=>({...state,prices:{...state.prices,[plan.currency]:{
        ...state.prices?.[plan.currency],[editor.id]:{pack:values.pack,price:values.price},
      }},shopping:{...state.shopping,[start]:{...state.shopping?.[start],quantities:{
        ...state.shopping?.[start]?.quantities,[editor.id]:values.needed,
      }}}})));
    }
    setEditor(null);
  }
  // Quantity overrides belong to this list, even when price presets are shared across weeks.
  const displayed=Object.keys(list.quantities||{}).length ? P.grocery(plan,n.pantry,{
    ...n.prices?.[plan.currency],...Object.fromEntries(Object.entries(list.quantities).map(([id,needed])=>[id,{...n.prices?.[plan.currency]?.[id],needed}])),
  },list.additions) : rows;
  const costs=displayed===rows?spend:P.budget(displayed);
  return <View style={s.stack}>
    <Text style={s.title}>Smart groceries</Text>
    <View style={s.panel}><Text style={s.kicker}>WEEK OF {start}</Text><Text style={s.heading}>{money(plan.currency,costs.purchase)} estimated checkout</Text>
      <Text style={s.muted}>{money(plan.currency,costs.consumption)} known ingredient consumption · {costs.unpricedConsumption} unpriced ingredients · {costs.unpriced} unpriced rows</Text>
      <Text style={s.muted}>Budget {money(plan.currency,plan.budget)}. Package prices are estimates or your entries, excluding unpriced items.</Text></View>
    <View style={s.wrap}><Button compact label="Add item" onPress={()=>edit()} /><Button compact label="Reset checklist" onPress={()=>patchList(current=>({...current,checked:Object.fromEntries(displayed.map(row=>[row.id,false]))}))} />
      <Button compact label="Share list" onPress={()=>Share.share({message:[`Athlune groceries · ${start}`,...displayed.map(row=>`${(list.checked?.[row.id]??user.grocery?.[row.id])?'[x]':'[ ]'} ${row.name} · ${amountText(row.toBuy)} ${row.unit} · ${money(plan.currency,row.purchaseCost)}`),list.note||''].join('\n')}).catch(()=>Alert.alert('Could not share list'))} /></View>
    {displayed.map((row,index)=><View key={row.id} style={s.stack}>
      {(index===0||displayed[index-1].category!==row.category)&&<Text style={s.kicker}>{row.category.toUpperCase()}</Text>}
      <View style={s.panel}>
        <Text style={s.heading}>{row.name}</Text>
        <Text style={s.muted}>{amountText(row.toBuy)} {row.unit} to buy{row.stock>0?` · ${amountText(row.stock)} ${row.unit} in pantry`:''} · {money(plan.currency,row.purchaseCost)}</Text>
        <Text style={s.muted}>{row.pack?`${row.packages} × ${row.pack} ${row.unit} package`:'Add a package size to estimate checkout'}</Text>
        <View style={s.wrap}><Button compact label={(list.checked?.[row.id]??user.grocery?.[row.id])?'Purchased':'Mark purchased'}
          selected={!!(list.checked?.[row.id]??user.grocery?.[row.id])} onPress={()=>patchList(current=>({...current,checked:{
            ...current.checked,[row.id]:!(current.checked?.[row.id]??user.grocery?.[row.id]),
          }}))} />
          <Button compact label="Edit quantity or price" onPress={()=>edit(row)} />
          {!!row.manual&&<Button compact label="Remove" danger onPress={()=>patchList(current=>({...current,additions:current.additions.filter(item=>item.id!==row.id)}))} />}
        </View>
      </View>
    </View>)}
    <Field label="Shopping notes" multiline value={note??list.note??''} onChange={setNote} />
    <Button label="Save shopping notes" onPress={()=>{patchList(current=>({...current,note:note??current.note??''}));setNote(null);}} />
    {!!editor&&<Sheet title="Grocery item" close={()=>setEditor(null)}>
      {editor.manual&&<><Field label="Name" value={editor.name} onChange={name=>setEditor(value=>({...value,name}))} />
        <Field label="Category" value={editor.category} onChange={category=>setEditor(value=>({...value,category}))} />
        <View style={s.wrap}>{['g','ml','item'].map(unit=><Button compact key={unit} label={unit} selected={unit===editor.unit} onPress={()=>setEditor(value=>({...value,unit}))} />)}</View></>}
      <Field label={`Required quantity (${editor.unit})`} number value={editor.needed} onChange={needed=>setEditor(value=>({...value,needed}))} />
      <Field label={`Package size (${editor.unit})`} number value={editor.pack} onChange={pack=>setEditor(value=>({...value,pack}))} />
      <Field label={`Price per package (${plan.currency})`} number value={editor.price} onChange={price=>setEditor(value=>({...value,price}))} />
      {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
      <Button primary label="Save item" onPress={save} />
    </Sheet>}
  </View>;
}

export function Pantry({user,update}) {
  const { s } = useWorkoutTheme();

  const n=D.nutrition(user);
  const [query,setQuery]=useState('');
  const [selected,setSelected]=useState(null);
  const [qty,setQty]=useState('');
  const [expiry,setExpiry]=useState('');
  const [error,setError]=useState('');
  const [use,setUse]=useState(null);
  const [useQty,setUseQty]=useState('');
  const pantry=n.pantry||[];
  const usable=P.usablePantry(pantry);
  const found=query.trim()?F.findFoods(F.catalog.filter(food=>food.groceryId===food.id),query).slice(0,10):[];
  const matching=R.recipes.map(recipe=>{
    const ingredients=R.recipeItems(recipe);
    const missing=ingredients.filter(food=>usable.filter(item=>item.foodId===food.groceryId&&item.unit===food.unit).reduce((sum,item)=>sum+Number(item.quantity),0)<food.amount*food.qty);
    return {recipe,missing,available:ingredients.length-missing.length};
  }).filter(item=>item.available).sort((a,b)=>a.missing.length-b.missing.length||b.available-a.available).slice(0,5);
  function modify(fn){update(current=>D.patchNutrition(current,state=>({...state,pantry:fn(state.pantry||[])})));}
  return <View style={s.stack}>
    <Text style={s.title}>Pantry inventory</Text>
    <Text style={s.muted}>Use the same raw or cooked form as the recipe. Past-expiry entries are excluded from suggestions. Check food safety and storage independently.</Text>
    <Field label="Find an ingredient to add" value={query} onChange={setQuery} />
    {found.map(food=><Button compact key={food.id} label={food.name} onPress={()=>{setSelected(food);setQty(String(food.amount));setExpiry('');setQuery('');setError('');}} />)}
    {!!selected&&<View style={s.panel}>
      <Text style={s.heading}>{selected.name}</Text><Field label={`Quantity (${selected.unit})`} number value={qty} onChange={setQty} />
      <Field label="Expiry (YYYY-MM-DD, optional)" value={expiry} onChange={setExpiry} />
      <Button primary label="Save to pantry" onPress={()=>{
        if(!F.numeric(qty,.001,100000)||(expiry&&!D.validDate(expiry)))return setError('Enter a valid quantity and expiry.');
        modify(items=>[...items,{id:E.uid(),foodId:selected.id,name:selected.name,unit:selected.unit,quantity:Number(qty),expiry}]);setSelected(null);
      }} />
    </View>}
    {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
    {!pantry.length&&<Text style={s.muted}>Your pantry is empty. Search for an ingredient above.</Text>}
    {pantry.map(item=><View style={s.panel} key={item.id}><Text style={s.heading}>{item.name}</Text>
      <Text style={s.muted}>{amountText(item.quantity)} {item.unit}{item.expiry?` · expiry ${item.expiry}`:''}</Text>
      <Button compact label="Record usage" onPress={()=>{setUse(item);setUseQty(String(item.quantity));setError('');}} />
    </View>)}
    {!!matching.length&&<View style={s.panel}><Text style={s.heading}>Cook from your pantry</Text>
      {matching.map(({recipe,missing})=><View key={recipe.id} style={s.rule}><Text style={s.body}>{recipe.name}</Text><Text style={s.muted}>
        {missing.length?`Missing · ${missing.map(item=>item.name).join(', ')}`:'All ingredients recorded in the pantry'}</Text></View>)}
    </View>}
    {!!use&&<Sheet title={use.name} close={()=>setUse(null)}>
      <Field label={`Amount consumed (${use.unit})`} value={useQty} number onChange={setUseQty} />
      {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
      <Button primary label="Deduct quantity" onPress={()=>{
        if(!F.numeric(useQty,.001,use.quantity))return setError('Enter an amount up to the available quantity.');
        modify(items=>items.flatMap(item=>item.id!==use.id?[item]:Number(useQty)>=item.quantity?[]:[{...item,quantity:item.quantity-Number(useQty)}]));
        setUse(null);
      }} />
    </Sheet>}
  </View>;
}
