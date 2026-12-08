import React, { useMemo, useState } from 'react';
import { Alert, FlatList, Modal, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useWorkoutTheme, palette, Button, Field, s } from '../workouts/ui';
import { amountText } from './FoodPicker';

const E=require('../engine');
const F=require('./foods');
const D=require('./diary');
const R=require('./recipes');
const P=require('./planner');

export function RecipeDetail({ recipe, onLog, onFavourite, favourite, onDuplicate, onEdit, onRemove, categories, initialMeal }) {
  const { s, palette } = useWorkoutTheme();

  const [servings,setServings]=useState('1');
  const [meal,setMeal]=useState(initialMeal || categories[0]);
  const info=R.recipeInfo(recipe);
  const {totals}=info;
  const items=R.recipeItems(recipe,servings);
  return <View style={s.stack}>
    <LinearGradient colors={[palette.hero,palette.heroEnd]} style={s.hero}>
      <Text style={s.kicker}>{recipe.cuisine} · {info.diet}</Text>
      <Text style={s.title}>{recipe.name}</Text>
      <Text style={s.body}>{recipe.prep} min prep · {recipe.cook} min cook · {recipe.equipment}</Text>
      <Text style={s.muted}>{totals.missing.kcal?'Partial nutrition · ':''}{amountText(totals.kcal)} kcal · {amountText(totals.protein)} g known protein per serving</Text>
      <Text style={s.muted}>{items.some(item=>item.cost==null)?'Partial estimate · ':''}AUD {totals.cost.toFixed(2)} ingredient cost per serving</Text>
    </LinearGradient>
    <View style={s.panel}>
      <Text style={s.heading}>Ingredients</Text>
      <Field label="Scale recipe to servings" value={servings} number onChange={setServings} />
      {!items.length && <Text style={s.muted}>Enter a serving count between 0.01 and 100.</Text>}
      {items.map((item,index)=>{
        const possible=(R.substitutions[item.id]||[]).map(id=>F.index.get(id)?.name).filter(Boolean);
        return <View style={s.rule} key={`${item.id}-${index}`}><Text style={s.body}>{item.amount?`${amountText(item.amount*item.qty)} ${item.unit}`:`${amountText(item.qty)} servings`} · {item.name}</Text>
          {!!possible.length&&<Text style={s.muted}>Possible swaps · {possible.join(', ')}</Text>}</View>;
      })}
      <Text style={s.muted}>Weigh ingredients as marked. A cooked weight differs from a dry or raw weight.</Text>
      <Text style={s.muted}>Known allergens · {info.allergens.join(', ') || 'None recorded'}. Check labels and cross-contact.</Text>
    </View>
    <View style={s.panel}><Text style={s.heading}>Method</Text>
      {recipe.steps.map((step,index)=><Text style={s.body} key={`step-${index}`}>{index+1}. {step}</Text>)}
      {!!recipe.storage && <Text style={s.muted}>{recipe.storage}</Text>}
    </View>
    <>
      <View style={s.wrap}>{categories.map(category=><Button compact key={category} label={category} selected={meal===category} onPress={()=>setMeal(category)} />)}</View>
      <Button primary label="Log recipe" disabled={!items.length} onPress={()=>onLog(items,recipe.name,meal)} />
      <View style={s.wrap}><Button compact label={favourite?'Remove favourite':'Favourite recipe'} selected={favourite} onPress={onFavourite} />
        <Button compact label="Duplicate" onPress={onDuplicate} />
        {!!onEdit&&<Button compact label="Edit" onPress={onEdit} />}
        {!!onRemove&&<Button compact label="Remove" danger onPress={onRemove} />}
      </View>
    </>
  </View>;
}

function Builder({ draft,onSave,customFoods }) {
  const { s } = useWorkoutTheme();

  const [recipe,setRecipe]=useState(draft);
  const [query,setQuery]=useState('');
  const [error,setError]=useState('');
  const patch=(key,value)=>setRecipe(current=>({...current,[key]:value}));
  const ingredients=query.trim()?F.findFoods([...F.catalog,...customFoods],query).slice(0,8):[];
  function save() {
    if (!recipe.name?.trim() || !recipe.items?.length || !recipe.instructions?.trim()) return setError('Enter a name, ingredients and preparation instructions.');
    if (!F.numeric(recipe.servings,1,100)||!F.numeric(recipe.prep,0,180)||!F.numeric(recipe.cook,0,180)) return setError('Check servings and times.');
    if (recipe.items.some(item=>!F.numeric(item.qty,.001,100))) return setError('Ingredient servings must be positive.');
    const {instructions,...values}=recipe;
    const next={...values,id:recipe.id || `recipe-${E.uid()}`,name:recipe.name.trim(),prep:Number(recipe.prep),cook:Number(recipe.cook),
      servings:Number(recipe.servings),items:recipe.items.map(item=>({...item,qty:Number(item.qty)})),steps:instructions.split('\n').map(line=>line.trim()).filter(Boolean)};
    onSave(next);
  }
  return <View style={s.stack}>
    <Text style={s.title}>{recipe.id?'Edit recipe':'New recipe'}</Text>
    <Field label="Recipe name" maxLength={120} value={recipe.name} onChange={value=>patch('name',value)} />
    <View style={s.wrap}><Field label="Servings" value={recipe.servings} number onChange={value=>patch('servings',value)} />
      <Field label="Prep minutes" value={recipe.prep} number onChange={value=>patch('prep',value)} /><Field label="Cook minutes" value={recipe.cook} number onChange={value=>patch('cook',value)} /></View>
    <View style={s.wrap}>{['Breakfast','Main','Snack'].map(value=><Button compact key={value} label={value} selected={recipe.meal===value} onPress={()=>patch('meal',value)} />)}</View>
    <View style={s.wrap}>{['No cook',...P.equipment].map(value=><Button compact key={value} label={value} selected={recipe.equipment===value} onPress={()=>patch('equipment',value)} />)}</View>
    <View style={s.wrap}>{P.cuisines.map(value=><Button compact key={value} label={value} selected={recipe.cuisine===value} onPress={()=>patch('cuisine',value)} />)}</View>
    <Field label="Find ingredient" value={query} onChange={setQuery} />
    {ingredients.map(food=><Button key={food.id} compact label={food.name} onPress={()=>{
      setQuery('');setRecipe(current=>({...current,items:[...current.items,{id:food.id,food:F.index.has(food.id)?undefined:{...food},qty:1}]}));
    }} />)}
    {recipe.items.map((item,index)=>{
      const food=F.index.get(item.id)||item.food;
      return <View style={s.row} key={`${item.id}-${index}`}>
        <Field label={`${food?.name || 'Ingredient'} · catalog servings`} number value={item.qty}
          onChange={qty=>setRecipe(current=>({...current,items:current.items.map((value,i)=>i===index?{...value,qty}:value)}))} />
        <Button compact danger icon="trash-outline" accessibilityLabel="Remove ingredient" onPress={()=>setRecipe(current=>({...current,items:current.items.filter((_,i)=>i!==index)}))} />
      </View>;
    })}
    <Field label="Instructions (one step per line)" value={recipe.instructions} multiline onChange={value=>patch('instructions',value)} />
    <Field label="Storage or meal prep note" value={recipe.storage} multiline onChange={value=>patch('storage',value)} />
    {recipe.meal==='Main'&&<Button compact label="Suitable for batch cooking" selected={!!recipe.batch} onPress={()=>patch('batch',!recipe.batch)} />}
    {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
    <Button primary label="Save recipe" onPress={save} />
  </View>;
}

const blank={name:'',cuisine:'Western',equipment:'No cook',meal:'Main',prep:5,cook:0,servings:1,items:[],instructions:''};
export function RecipeLibrary({user,update,close,onLog,categories,initialMeal,initialRecipeId}) {
  const { s } = useWorkoutTheme();

  const n=D.nutrition(user);
  const [query,setQuery]=useState('');
  const [view,setView]=useState('All');
  const [selected,setSelected]=useState(()=>R.recipeIndex.get(initialRecipeId)||n.customRecipes?.find(item=>item.id===initialRecipeId)||null);
  const [draft,setDraft]=useState(null);
  const recipes=useMemo(()=>[...R.recipes,...(n.customRecipes||[])].filter(item=>{
    const text=`${item.name} ${item.cuisine} ${item.meal}`.toLowerCase();
    return text.includes(query.trim().toLowerCase())&&(view==='All'||(view==='Favourites'?(n.favouriteRecipes||[]).includes(item.id):item.id.startsWith('recipe-')));
  }),[n.customRecipes,n.favouriteRecipes,query,view]);
  function edit(recipe,duplicate=false) {
    setDraft({...recipe,id:duplicate?undefined:recipe.id,name:duplicate?`${recipe.name} copy`:recipe.name,instructions:recipe.steps.join('\n')});
  }
  function back(){if(draft)setDraft(null);else if(selected)setSelected(null);else close();}
  return <Modal visible presentationStyle="fullScreen" onRequestClose={back}>
    <SafeAreaView style={s.full}>
      <View style={s.sheetHeader}><Text style={[s.heading,s.flex]}>Recipe library</Text><Button compact icon="close" accessibilityLabel="Close recipes" onPress={close} /></View>
      {draft || selected ? <ScrollView contentContainerStyle={s.sheet} keyboardShouldPersistTaps="handled">
        <Button compact label="Back" onPress={back} />
        {draft?<Builder draft={draft} customFoods={n.customFoods||[]} onSave={recipe=>{
          update(current=>D.patchNutrition(current,state=>({...state,customRecipes:[...(state.customRecipes||[]).filter(item=>item.id!==recipe.id),recipe]})));
          setDraft(null);setSelected(recipe);
        }} />:<RecipeDetail key={selected.id} recipe={selected} onLog={onLog} categories={categories} initialMeal={initialMeal}
          favourite={(n.favouriteRecipes||[]).includes(selected.id)}
          onFavourite={()=>update(current=>D.patchNutrition(current,state=>{
            const saved=state.favouriteRecipes||[];
            return {...state,favouriteRecipes:saved.includes(selected.id)?saved.filter(id=>id!==selected.id):[...saved,selected.id]};
          }))}
          onDuplicate={()=>edit(selected,true)}
          onEdit={selected.id.startsWith('recipe-')?()=>edit(selected):undefined}
          onRemove={selected.id.startsWith('recipe-')?()=>Alert.alert('Remove recipe?', 'Logged meals and saved plans are kept.',[
            {text:'Cancel'},{text:'Remove',style:'destructive',onPress:()=>{
              update(current=>D.patchNutrition(current,state=>({...state,customRecipes:state.customRecipes.filter(recipe=>recipe.id!==selected.id)})));
              setSelected(null);
            }},
          ]):undefined} />}
      </ScrollView>:<FlatList data={recipes} keyExtractor={item=>item.id} keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheet}
        ListHeaderComponent={<View style={s.stack}><Field label="Search recipes" value={query} onChange={setQuery} />
          <View style={s.wrap}>{['All','Favourites','Custom'].map(value=><Button compact key={value} label={value} selected={view===value} onPress={()=>setView(value)} />)}</View>
          <Button primary icon="add" label="Build recipe" onPress={()=>setDraft(blank)} /></View>}
        ListEmptyComponent={<Text style={s.muted}>No recipes match this view.</Text>}
        renderItem={({item})=><View style={s.panel}><Text style={s.heading}>{item.name}</Text><Text style={s.muted}>{item.cuisine} · {item.prep+item.cook} min</Text>
          <Button compact label="Open recipe" onPress={()=>setSelected(item)} /></View>} />}
    </SafeAreaView>
  </Modal>;
}
