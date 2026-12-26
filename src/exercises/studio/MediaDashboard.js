import React, { useMemo, useState } from 'react';
import { FlatList, Modal, Share, StyleSheet, View } from 'react-native';
import { Text } from '../../design/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../design/theme';
import { Button, Field } from '../../workouts/ui';

const inventory = require('./manifest.json');
const conditions = ['All', 'Missing 3D', 'Invalid media', 'Pending visual approval', 'Pending review'];
const has3D = entry => entry.format === 'interactive-3d';
const invalid = entry => has3D(entry) && (!entry.preview || !entry.animation || entry.technical!=='geometry-checked');
const applies = (entry, mode) => ({
  'Missing 3D': !has3D(entry),
  'Pending visual approval': has3D(entry) && entry.visualInspection !== 'owner-approved',
  'Invalid media': !!invalid(entry),
  'Pending review': entry.techniqueReview !== 'approved',
})[mode] ?? true;

export function MediaDashboard({ close, open }) {
  const { colors } = useTheme();
  const [mode, setMode] = useState('All');
  const [muscle, setMuscle] = useState('');
  const [equipment, setEquipment] = useState('');
  const [category, setCategory] = useState('');
  const [shareError, setShareError] = useState(false);
  const results = useMemo(() => {
    const contains = (value, filter) => value.toLowerCase().includes(filter.trim().toLowerCase());
    return inventory.filter(entry=>applies(entry, mode) && contains(entry.equipment,equipment) &&
      contains(entry.category,category) && [...entry.primary,...entry.secondary].some(value=>contains(value,muscle)));
  }, [mode,muscle,equipment,category]);
  const summary = {
    total: inventory.length,
    interactive3D: inventory.filter(has3D).length,
    generated: inventory.filter(entry=>entry.generated).length,
    blender: inventory.filter(entry=>!!entry.blender).length,
    integrated: inventory.filter(entry=>entry.integrated).length,
    productionReady: inventory.filter(entry=>entry.production3d).length,
    missing3D: inventory.filter(entry=>!has3D(entry)).length,
    inspected: inventory.filter(entry=>entry.visualInspection!=='pending').length,
    invalidEntries: inventory.filter(invalid).length,
    techniquePending: inventory.filter(entry=>entry.techniqueReview !== 'approved').length,
    equipmentGaps: inventory.filter(entry=>entry.needsEquipmentModel).length,
    previewBytes: inventory.reduce((sum,entry)=>sum+entry.previewBytes,0),
  };
  async function share() {
    try { await Share.share({ message: JSON.stringify({summary, filters: {mode,muscle,equipment,category}, exercises:results},null,2) }); }
    catch { setShareError(true); }
  }
  return <Modal visible onRequestClose={close} presentationStyle="fullScreen">
    <SafeAreaView style={[styles.screen,{ backgroundColor: colors.bg }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.heading,{color:colors.text}]}>Exercise media audit</Text>
        <Button label="Close audit" onPress={close}/>
      </View>
      <FlatList keyboardShouldPersistTaps="handled" data={results} keyExtractor={entry=>entry.id} contentContainerStyle={styles.list}
        ListHeaderComponent={<View style={styles.list}>
          <Text style={{color:colors.text}}>{summary.total} exercises · {summary.interactive3D} interactive 3D · {summary.inspected} visually sampled</Text>
          <Text style={{color:colors.text}}>{summary.missing3D} missing 3D · {summary.invalidEntries} invalid or unverified entries</Text>
          <Text style={{color:colors.text}}>{summary.productionReady} production ready · {summary.techniquePending} review pending · {summary.equipmentGaps} equipment gaps</Text>
          <Text style={{color:colors.secondary}}>{summary.blender} Blender-baked · {summary.generated} total generated · {summary.integrated} integrated · {Math.round(summary.previewBytes/1024)} KiB of previews</Text>
          <View style={styles.filters}>{conditions.map(option=><Button key={option} label={option} selected={mode===option} onPress={()=>setMode(option)}/>)}</View>
          <Field label="Muscle group" value={muscle} onChange={setMuscle}/>
          <Field label="Equipment type" value={equipment} onChange={setEquipment}/>
          <Field label="Exercise category" value={category} onChange={setCategory}/>
          <Button label="Share filtered media report" onPress={share}/>
          {shareError && <Text accessibilityRole="alert" style={{color:colors.red}}>Could not share the report.</Text>}
        </View>}
        ListEmptyComponent={<Text style={{color:colors.secondary}}>No exercise matches these filters.</Text>}
        renderItem={({item})=><View style={[styles.entry,{borderColor:colors.line}]}>
          <Text style={{color:colors.text}}>{item.name} · {item.id}</Text>
          <Text style={{color:colors.secondary}}>{item.equipment} · {item.format} · {item.model || 'equipment model unavailable'} · {item.techniqueReview}</Text>
          <Button label={`Inspect ${item.name}`} onPress={() => { close(); open(item.id); }}/>
        </View>}
      />
    </SafeAreaView>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { flex:1 },
  header: { paddingHorizontal:16, flexDirection:'row', flexWrap:'wrap', alignItems:'center', gap:8 },
  heading: { fontSize:21, fontWeight:'800', flexGrow:1, flexShrink:1 },
  list: { padding:12, gap:10 },
  filters: { flexDirection:'row', flexWrap:'wrap', gap:8 },
  entry: { borderTopWidth:1, paddingVertical:10, gap:6 },
});
