import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Linking, Modal, ScrollView, View } from 'react-native';
import { Text } from '../design/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useWorkoutTheme, Button, Field, s, palette } from '../workouts/ui';

const E = require('../engine');
const F = require('./foods');
const D = require('./diary');
const O = require('./online');

export const amountText = value => Number.isFinite(value) ? String(Math.round(value * 10) / 10) : '—';

function Source({ food }) {
  const { s } = useWorkoutTheme();

  if (food.source !== 'Open Food Facts') return food.source ? <Text style={s.muted}>{food.source === 'FormFit serving estimate' ? 'Athlune serving estimate' : food.source}</Text> : null;
  return <View style={s.wrap}>
    <Button compact label="Open Food Facts · ODbL" onPress={() => Linking.openURL(`https://world.openfoodfacts.org/product/${food.code || food.id?.replace('off-','')}`).catch(()=>{})} />
    {!!food.picture && <Button compact label="Image · CC BY-SA" onPress={() => Linking.openURL('https://creativecommons.org/licenses/by-sa/3.0/').catch(()=>{})} />}
  </View>;
}

export function FoodForm({ draft, edit, categories, custom, onSave, onBack, onFavourite, favourite, onSaveCustom }) {
  const { s } = useWorkoutTheme();

  const [food,setFood]=useState(draft.food || {});
  const [meal,setMeal]=useState(draft.meal);
  const [quantity,setQuantity]=useState(String(draft.quantity ?? draft.food?.portionInfo?.amount ?? draft.food?.qty ?? 1));
  const [unit,setUnit]=useState(draft.food?.portionInfo?.unit || 'serving');
  const [error,setError]=useState('');
  const [editing,setEditing]=useState(custom || draft.manual);
  const qty = F.portion(food,quantity,unit);
  const preview = qty == null ? null : F.totals([{...food,qty}]);
  function changeBasis(change) {
    if (unit !== 'serving') {
      setQuantity(String(qty ?? 1));
      setUnit('serving');
    }
    setFood(value=>({...value,...change}));
  }
  function save(saveOnly=false) {
    if (!String(food.name || '').trim()) return setError('Enter a food name.');
    if (editing && F.nutrientKeys.some(key=>food[key] != null && food[key] !== '' && !F.numeric(food[key],0,100000))) return setError('Enter valid nutrient values or leave unknown values blank.');
    if (editing && food.amount && !F.numeric(food.amount,0.001,100000)) return setError('Enter a valid serving size.');
    if (!saveOnly && qty == null) return setError('Enter a valid portion.');
    const createCopy = editing && !edit && !custom && !food.id?.startsWith('custom-');
    const next={...food,id:createCopy || !food.id?`custom-${E.uid()}`:food.id,name:food.name.trim()};
    if (editing) {
      for (const key of F.nutrientKeys) next[key]=F.asNumber(next[key]);
      if (food.missing) next.missing=food.missing.filter(key=>F.asNumber(next[key])==null);
      if (next.amount) next.amount=Number(next.amount);
      else {delete next.amount;delete next.unit;}
      if (createCopy && food.source !== 'Open Food Facts') next.source='Custom food';
    }
    if (saveOnly) return onSaveCustom(next);
    onSave(next,qty,meal,{amount:Number(quantity),unit});
  }
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheet}>
    <Button label="Back" compact onPress={onBack} />
    <Text style={s.title}>{food.name || 'Create food'}</Text>
    {!!food.picture && <Image source={{uri:food.picture}} accessibilityLabel="Open Food Facts product photo" resizeMode="contain" style={{height:120,width:'100%'}} />}
    <Source food={food} />
    {!!onFavourite && !editing && <Button compact label={favourite?'Remove favourite':'Favourite food'} selected={favourite} onPress={()=>onFavourite(food)} />}
    {editing ? <>
      <Field label="Food name" value={food.name} maxLength={120} onChange={name=>setFood(value=>({...value,name}))} />
      <View style={s.wrap}>
        <Field label="Serving size (optional)" value={food.amount} number onChange={amount=>changeBasis({amount,unit:food.unit || 'g'})} />
        {['g','ml','item'].map(option=><Button compact key={option} label={option} selected={food.unit===option} onPress={()=>changeBasis({unit:option})} />)}
      </View>
      <Text style={s.muted}>Enter label values per defined serving. Leave unknown nutrients blank. Enter 0 only if the label says zero.</Text>
      <View style={s.wrap}>{F.nutrientKeys.map(key=><Field key={key} label={`${F.labels[key]} (${F.nutrientUnit(key)})`} value={food[key]} number
        onChange={value=>setFood(current=>({...current,[key]:value}))} />)}</View>
    </> : <Button label={edit?'Edit recorded nutrition':'Adjust label values'} compact onPress={()=>setEditing(true)} />}
    {!custom && <>
      <View style={s.wrap}>{F.units(food).map(option=><Button key={option.id} compact label={option.label} selected={unit===option.id} onPress={()=>{
        setUnit(option.id);setQuantity(String(option.id==='serving'?1:option.id==='label'?1:option.id==='g'||option.id==='ml'||option.id==='item'?food.amount:1));
      }} />)}</View>
      <Field label="Quantity" value={quantity} number onChange={setQuantity} />
      <View style={s.wrap}>{[...new Set([...categories,meal])].filter(Boolean).map(category=><Button compact key={category} label={category} selected={meal===category} onPress={()=>setMeal(category)} />)}</View>
    </>}
    {!!preview && <Text style={s.body}>{F.macroKeys.map(key=>`${F.labels[key]} ${preview.missing[key]?'—':amountText(preview[key])} ${F.nutrientUnit(key)}`).join(' · ')}</Text>}
    {!!error && <Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
    {custom ? <Button primary label="Save custom food" onPress={()=>save(true)} /> : <Button primary label={edit?'Save entry':'Log food'} onPress={()=>save()} />}
    {!edit && !custom && editing && <Button label="Save to custom foods" onPress={()=>save(true)} />}
  </ScrollView>;
}

export function FoodPicker({ user, categories, initialMeal, initial, initialScan = false, dismiss, update, onLog }) {
  const { s, palette } = useWorkoutTheme();

  const n=D.nutrition(user);
  const [query,setQuery]=useState('');
  const [view,setView]=useState('All foods');
  const [editor,setEditor]=useState(initial || null);
  const [scan,setScan]=useState(initialScan);
  const [code,setCode]=useState('');
  const [australia,setAustralia]=useState(true);
  const [results,setResults]=useState([]);
  const [notice,setNotice]=useState('');
  const [loading,setLoading]=useState(false);
  const [permission,requestPermission]=useCameraPermissions();
  const pending=useRef(false);
  const scanned=useRef(false);
  const routeVersion=useRef(0);
  const source=view==='Favourites'?n.favouriteFoods:view==='Recent'?n.recent:view==='Custom'?n.customFoods:F.catalog;
  const foods=useMemo(()=>view==='Online'?results:F.findFoods(source || [],query),[query,source,view,results]);
  function returnToList() { if(initial) dismiss(); else setEditor(null); }
  function manual() { routeVersion.current++;setScan(false);setEditor({manual:true,food:{source:'Custom food'},meal:initialMeal}); }
  async function lookup(kind,value) {
    if (pending.current) return;
    const version=routeVersion.current;
    pending.current=true;setLoading(true);setNotice('');
    try {
      const result=kind==='barcode'?await O.lookup.barcode(value,n.productCache):await O.lookup.search(value,n.productCache,australia);
      if(result.cacheEntry) update(current=>D.patchNutrition(current,state=>({...state,productCache:O.cacheProduct(state.productCache,result.cacheEntry)})));
      if(version!==routeVersion.current)return;
      setNotice(result.error || (result.cached?'Showing cached results.':''));
      if (kind==='barcode' && result.items.length) {
        setScan(false);setEditor({food:result.items[0],meal:initialMeal});
      } else if (kind==='search') {setResults(result.items);setView('Online');}
    } finally { pending.current=false;setLoading(false); }
  }
  function saveCustom(food) {
    update(current=>D.patchNutrition(current,state=>({...state,customFoods:[...(state.customFoods||[]).filter(item=>item.id!==food.id),food]})));
    setNotice('Custom food saved.');
    setView('Custom');
    returnToList();
  }
  const close=()=>{routeVersion.current++;if(editor&&!initial)returnToList();else if(scan)setScan(false);else dismiss();};
  return <Modal visible onRequestClose={close} presentationStyle="fullScreen">
    <SafeAreaView style={s.full}>
      <View style={s.sheetHeader}><Text style={[s.heading,s.flex]}>{scan?'Find a barcode':editor?.edit?'Edit entry':'Food search'}</Text>
        <Button compact icon="close" accessibilityLabel="Close food search" onPress={()=>{routeVersion.current++;dismiss();}} /></View>
      {editor ? <FoodForm key={editor.food?.entryId || editor.food?.id || 'manual'} draft={editor} categories={categories} edit={editor.edit} custom={editor.custom}
        onBack={returnToList} onSaveCustom={saveCustom} onFavourite={food=>update(current=>D.toggleFood(current,food))}
        favourite={n.favouriteFoods?.some(item=>item.id===editor.food?.id)}
        onSave={(food,qty,meal,portionInfo)=>onLog(food,qty,meal,portionInfo,editor.edit ? editor.food.entryId : null)} /> :
        scan ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheet}>
          {permission?.granted ? <CameraView style={{height:230,borderRadius:12,overflow:'hidden'}} facing="back"
            barcodeScannerSettings={{barcodeTypes:['ean13','ean8','upc_a','upc_e','itf14']}}
            onBarcodeScanned={loading?undefined:({data})=>{if(scanned.current)return;scanned.current=true;lookup('barcode',data);}} /> :
            <View style={s.panel}><Text style={s.body}>Camera access lets Athlune read a barcode. You can also type the code below.</Text>
              <Button label={permission?.canAskAgain===false?'Open device settings':'Allow camera'} onPress={()=>(permission?.canAskAgain===false?Linking.openSettings():requestPermission()).catch(()=>setNotice('Camera permission is unavailable.'))} /></View>}
          <Field label="Barcode" value={code} onChange={setCode} number />
          <Button label="Look up barcode" disabled={loading} onPress={()=>lookup('barcode',code)} />
          {permission?.granted && <Button label="Scan again" disabled={loading} onPress={()=>{scanned.current=false;setNotice('Point the camera at the barcode.');}} />}
          <Button label="Enter food manually" onPress={manual} />
          {loading && <ActivityIndicator color={palette.volt} />}
          {!!notice && <Text accessibilityLiveRegion="polite" style={s.body}>{notice}</Text>}
          <Text style={s.muted}>Only product search text or barcodes are sent to Open Food Facts.</Text>
        </ScrollView> :
        <FlatList data={foods} keyExtractor={item=>item.id} keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheet}
          ListHeaderComponent={<View style={s.stack}>
            <Field label="Search foods or products" value={query} onChange={setQuery} />
            <View style={s.wrap}>{['All foods','Favourites','Recent','Custom','Online'].map(option=><Button key={option} compact label={option} selected={view===option} onPress={()=>setView(option)} />)}</View>
            <View style={s.wrap}><Button compact label="Search online" icon="search" disabled={loading} onPress={()=>lookup('search',query)} />
              <Button compact label="Australia" selected={australia} onPress={()=>setAustralia(value=>!value)} />
              <Button compact label="Scan barcode" icon="barcode-outline" onPress={()=>{routeVersion.current++;scanned.current=false;setNotice('');setScan(true);}} />
              <Button compact label="Manual food" icon="add" onPress={manual} /></View>
            {loading&&<ActivityIndicator color={palette.volt} />}
            {!!notice&&<Text accessibilityLiveRegion="polite" style={s.muted}>{notice}</Text>}
          </View>}
          ListEmptyComponent={<Text style={s.muted}>{view==='Online'?'Submit a product name to search Open Food Facts.':'No matches. Try a different search or add a manual food.'}</Text>}
          renderItem={({item})=><View style={s.panel}>
            <View style={s.row}>
              <View style={s.flex}><Text style={s.heading}>{item.name}</Text>
                <Text style={s.muted}>{F.asNumber(item.kcal) == null?'Calories unavailable':`${amountText(item.kcal)} kcal`}{item.amount?` / ${item.amount} ${item.unit}`:''}</Text></View>
              <Button compact icon="add" accessibilityLabel={`Log ${item.name}`} onPress={()=>setEditor({food:item,meal:initialMeal})} />
            </View>
            {view==='Custom'&&<View style={s.wrap}><Button compact label="Edit food" onPress={()=>setEditor({food:item,meal:initialMeal,custom:true})} />
              <Button compact label="Remove" danger onPress={()=>{
                update(current=>D.patchNutrition(current,state=>({...state,customFoods:state.customFoods.filter(food=>food.id!==item.id)})));
                setNotice('Custom food removed. Past logs were kept.');
              }} /></View>}
          </View>}
        />}
    </SafeAreaView>
  </Modal>;
}
