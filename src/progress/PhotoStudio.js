import React,{useRef,useState} from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { useWorkoutTheme, Button,Field,Sheet,feedback,palette,s } from '../workouts/ui';
import * as ImagePicker from 'expo-image-picker';
import * as FS from 'expo-file-system/legacy';
import { MeasurementIllustration } from './Visuals';

const E=require('../engine');
const P=require('./photos');
const R=require('./reports');

export function PhotoImage({photo,style,resizeMode='contain'}){
  const { s } = useWorkoutTheme();

  const [failed,setFailed]=useState(false);
  return failed?<View style={[styles.imageFallback,style]}><Text style={s.muted}>Photo unavailable</Text></View>:
    <Image key={photo.uri} accessibilityLabel={`${photo.pose||'Progress'} photo from ${photo.date}`} source={{uri:photo.uri}} resizeMode={resizeMode}
      onError={()=>setFailed(true)} style={style} />;
}

function PhotoForm({photo,date,onSave,close}){
  const { s } = useWorkoutTheme();

  const [when,setWhen]=useState(photo?.date||date);
  const [pose,setPose]=useState(photo?.pose||'Unspecified');
  const [notes,setNotes]=useState(photo?.notes||'');
  const [error,setError]=useState('');
  return <Sheet title={photo?'Edit photo details':'Photo details'} close={close}>
    {!!photo&&<PhotoImage key={photo.uri} photo={photo} style={styles.formPreview} />}
    <Field label="Photo date (YYYY-MM-DD)" value={when} onChange={setWhen} />
    <View style={s.wrap}>{P.poses.map(value=><Button key={value} compact label={value} selected={pose===value} onPress={()=>setPose(value)} />)}</View>
    <Field label="Pose or custom label" value={pose} maxLength={40} onChange={setPose} />
    <Field label="Photo notes (optional)" multiline maxLength={1500} value={notes} onChange={setNotes} />
    {!!error&&<Text accessibilityRole="alert" style={[s.body,s.danger]}>{error}</Text>}
    <Button primary label="Save photo details" onPress={()=>{
      const result=P.photoMetadata({date:when,pose,notes},E.dateKey());
      if(result.error)return setError(result.error);
      onSave(result.value);
    }} />
  </Sheet>;
}

function Compare({a,b,close}){
  const { s } = useWorkoutTheme();

  const [mode,setMode]=useState('Side by side');
  const [fraction,setFraction]=useState(.5);
  const [width,setWidth]=useState(1);
  const [zoom,setZoom]=useState(false);
  const start=useRef(.5);
  const initialX=useRef(0);
  const clamp=value=>Math.max(0,Math.min(1,value));
  const labels=<Text style={s.muted}>{a.date} · {a.pose||'Unspecified'} and {b.date} · {b.pose||'Unspecified'}</Text>;
  return <Sheet title="Compare private photos" close={close}>
    {labels}
    {!R.samePose(a,b)&&<Text style={s.muted}>These photos have different pose labels. For a closer comparison, choose matching poses and framing.</Text>}
    <View style={s.wrap}>{['Side by side','Slider'].map(value=><Button key={value} compact label={value} selected={mode===value} onPress={()=>setMode(value)} />)}
      <Button compact label={zoom?'Reset zoom':'Zoom in'} selected={zoom} onPress={()=>setZoom(value=>!value)} /></View>
    {mode==='Side by side'?<View onLayout={event=>setWidth(event.nativeEvent.layout.width)}>
      <ScrollView horizontal scrollEnabled={zoom} showsHorizontalScrollIndicator={zoom}>
        <View style={[styles.sideBy,!zoom&&{width}]}>
          {[a,b].map(photo=><View key={photo.id} style={[{gap:5},zoom?{width:Math.max(140,width-8)}:s.flex]}>
            <PhotoImage key={photo.uri} photo={photo} style={{width:'100%',aspectRatio:zoom ? .64 : .62,backgroundColor:'#101C2A'}} />
            <Text style={s.muted}>{photo.date}</Text>
          </View>)}
        </View>
      </ScrollView>
    </View>:<>
      <View style={[styles.compare,{height:zoom?480:310}]} onLayout={event=>setWidth(event.nativeEvent.layout.width)}>
        <PhotoImage key={b.uri} photo={b} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={[styles.wipe,{width:width*fraction}]}>
          <PhotoImage key={a.uri} photo={a} style={{width,height:'100%'}} />
        </View>
        <View pointerEvents="none" style={[styles.handle,{left:width*fraction}]} />
        <View style={StyleSheet.absoluteFill} accessible accessibilityRole="adjustable" accessibilityLabel="Photo comparison slider"
          accessibilityValue={{min:0,max:100,now:Math.round(fraction*100)}}
          accessibilityActions={[{name:'increment'},{name:'decrement'}]}
          onAccessibilityAction={event=>setFraction(value=>clamp(value+(event.nativeEvent.actionName==='increment'?.1:-.1)))}
          onStartShouldSetResponder={()=>true}
          onResponderGrant={event=>{initialX.current=event.nativeEvent.pageX;start.current=clamp(event.nativeEvent.locationX/Math.max(width,1));setFraction(start.current);}}
          onResponderMove={event=>setFraction(clamp(start.current+(event.nativeEvent.pageX-initialX.current)/Math.max(width,1)))} />
      </View>
      <View style={s.wrap}><Button compact label="Show more before" onPress={()=>setFraction(value=>clamp(value+.1))} />
        <Button compact label="Show more after" onPress={()=>setFraction(value=>clamp(value-.1))} /></View>
    </>}
  </Sheet>;
}

export function PhotoStudio({user,date,update}){
  const { s, palette } = useWorkoutTheme();

  const photos=P.visiblePhotos(user.photos);
  const [guide,setGuide]=useState(false);
  const [pending,setPending]=useState(null);
  const [edit,setEdit]=useState(null);
  const [filter,setFilter]=useState('All');
  const [selection,setSelection]=useState([]);
  const [compare,setCompare]=useState(false);
  const [busy,setBusy]=useState(false);
  const [limit,setLimit]=useState(10);
  const [notice,setNotice]=useState('');
  const inFlight=useRef(false);
  const options=['All',...new Set(photos.map(photo=>photo.pose||'Unspecified'))];
  const visible=photos.filter(photo=>filter==='All'||(photo.pose||'Unspecified')===filter);
  const paired=selection.map(id=>photos.find(photo=>photo.id===id)).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date));
  async function choose(camera){
    if(inFlight.current)return;
    inFlight.current=true;setBusy(true);setNotice('');
    try{
      if(camera){
        const permission=await ImagePicker.requestCameraPermissionsAsync();
        if(!permission.granted){setNotice('Camera permission was denied. You can choose a photo instead.');return;}
      }
      const pick=camera?ImagePicker.launchCameraAsync:ImagePicker.launchImageLibraryAsync;
      const result=await pick({mediaTypes:['images'],quality:.8,allowsEditing:false});
      if(!result.canceled&&result.assets?.[0]?.uri)setPending(result.assets[0]);
    }catch{setNotice('Could not open the photo picker.');}
    finally{inFlight.current=false;setBusy(false);}
  }
  async function save(metadata){
    if(inFlight.current||!pending)return;
    inFlight.current=true;setBusy(true);
    let uri;
    try{
      const root=FS.documentDirectory;
      if(!root)throw new Error('Private storage unavailable');
      const folder=`${root}formfit-photos/`;
      await FS.makeDirectoryAsync(folder,{intermediates:true});
      const id=E.uid();
      const extension=(pending.fileName||pending.uri).match(/\.(jpe?g|png|webp|heic|heif)(?:\?|$)/i)?.[1]?.toLowerCase()||'jpg';
      uri=`${folder}${id}.${extension}`;
      await FS.copyAsync({from:pending.uri,to:uri});
      const photo={id,uri,...metadata,createdAt:Date.now()};
      update(current=>({...current,photos:[...(current.photos||[]),photo]}));
      setPending(null);setFilter('All');setNotice('Photo saved to this profile.');feedback(true);
    }catch{
      if(uri)await FS.deleteAsync(uri,{idempotent:true}).catch(()=>{});
      setNotice('Photo could not be saved. Check available storage and try again.');
      Alert.alert('Photo could not be saved','Your existing photos are unchanged.');
    }finally{inFlight.current=false;setBusy(false);}
  }
  function remove(photo){
    Alert.alert('Delete private photo?', 'This removes the copy stored inside Athlune.',[
      {text:'Cancel'},
      {text:'Delete',style:'destructive',onPress:async()=>{
        if(inFlight.current)return;
        inFlight.current=true;setBusy(true);
        try{
          if(!FS.documentDirectory||!photo.uri.startsWith(FS.documentDirectory+'formfit-photos/')) throw new Error('Unrecognised photo path');
          if(!(user.photos||[]).some(item=>item.id!==photo.id&&item.uri===photo.uri))await FS.deleteAsync(photo.uri,{idempotent:true});
          update(current=>P.removePhoto(current,photo.id,photo.uri));
          setSelection(current=>current.filter(id=>id!==photo.id));
          setNotice('Photo deleted.');
        }catch{setNotice('Could not remove this photo. Its record was kept.');}
        finally{inFlight.current=false;setBusy(false);}
      }},
    ]);
  }
  return <View style={s.stack}>
    <Text style={s.title}>Photo studio</Text>
    <Text style={s.muted}>Photos stay in app-private storage for this profile. Uninstalling the app can erase its copies.</Text>
    <View style={s.wrap}><Button primary label="Choose photo" icon="images-outline" disabled={busy} onPress={()=>choose(false)} />
      <Button label="Take photo" icon="camera-outline" disabled={busy} onPress={()=>choose(true)} />
      <Button compact label="Framing guide" onPress={()=>setGuide(true)} /></View>
    {busy&&<ActivityIndicator color={palette.volt} />}
    {!!notice&&<Text accessibilityLiveRegion="polite" style={s.muted}>{notice}</Text>}
    <View style={s.wrap}>{options.map(pose=><Button key={pose} compact label={pose} selected={filter===pose} onPress={()=>setFilter(pose)} />)}</View>
    <Button compact label={`Compare selected photos (${paired.length}/2)`} disabled={paired.length!==2} onPress={()=>setCompare(true)} />
    {!visible.length&&<Text style={s.muted}>There are no photos in this view.</Text>}
    <View style={s.wrap}>{visible.slice(0,limit).map(photo=><View key={photo.id} style={[s.panel,styles.tile]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open photo dated ${photo.date}`} onPress={()=>setEdit(photo)}>
        <PhotoImage key={photo.uri} photo={photo} style={styles.tileImage} resizeMode="cover" />
      </Pressable>
      <Text style={s.heading}>{photo.pose||'Unspecified'}</Text><Text style={s.muted}>{photo.date}</Text>
      {!!photo.notes&&<Text numberOfLines={2} style={s.muted}>{photo.notes}</Text>}
      <Button compact label={selection.includes(photo.id)?'Selected':'Select'} selected={selection.includes(photo.id)} onPress={()=>setSelection(current=>
        current.includes(photo.id)?current.filter(id=>id!==photo.id):[...current.slice(-1),photo.id])} />
      <Button compact danger label="Delete photo" onPress={()=>remove(photo)} />
    </View>)}</View>
    {visible.length>limit&&<Button compact label="Show older photos" onPress={()=>setLimit(value=>value+10)} />}
    {guide&&<Sheet title="Consistent photo framing" close={()=>setGuide(false)}>
      <MeasurementIllustration id="waist" />
      <Text style={s.body}>Use the same background, lighting, camera distance and height. Keep your head and feet in frame.</Text>
      <Text style={s.body}>Label the angle as front, side or back. Align your feet and body to the same spot between sessions.</Text>
    </Sheet>}
    {pending&&<PhotoForm date={date} close={()=>{if(!busy)setPending(null);}} onSave={save} />}
    {edit&&<PhotoForm photo={edit} date={date} close={()=>setEdit(null)} onSave={data=>{update(current=>P.savePhoto(current,edit.id,data));setEdit(null);setFilter('All');feedback(true);}} />}
    {compare&&paired.length===2&&<Compare a={paired[0]} b={paired[1]} close={()=>setCompare(false)} />}
  </View>;
}
const styles=StyleSheet.create({
  imageFallback:{alignItems:'center',justifyContent:'center',backgroundColor:'#172636'},
  compare:{position:'relative',overflow:'hidden',backgroundColor:'#101C2A',borderRadius:12},
  wipe:{position:'absolute',top:0,left:0,bottom:0,overflow:'hidden'},
  handle:{position:'absolute',top:0,bottom:0,width:3,backgroundColor:palette.volt},
  sideBy:{flexDirection:'row',gap:8,flexGrow:1},
  formPreview:{height:255,width:'100%',backgroundColor:'#101C2A'},
  tile:{flexBasis:'45%',flexGrow:1,minWidth:120,maxWidth:320,padding:9},
  tileImage:{height:145,width:'100%',borderRadius:8,backgroundColor:'#101C2A'},
});
