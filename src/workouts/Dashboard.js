import React, { useState } from 'react';
import { Alert, Share, View } from 'react-native';
import { Text } from '../design/Text';
import { SectionTitle } from '../design/apex';
import { useWorkoutTheme, palette, Button, Enter, Field, Sheet, s } from './ui';

const E = require('../engine');
const W = require('./model');

function offsetDate(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return E.dateKey(date);
}

export function Tools() {
  const { s } = useWorkoutTheme();

  const [total, setTotal] = useState('60');
  const [bar, setBar] = useState('20');
  const plate = E.plateCalc(total, bar);
  const warmups = W.warmupLoads(total, bar);
  return <>
    <View style={s.wrap}><Field label="Target kg" value={total} number onChange={setTotal} /><Field label="Bar kg" value={bar} number onChange={setBar} /></View>
    <View style={s.panel}><Text style={s.heading}>Plates per side</Text>
      <Text style={s.body}>{plate ? plate.plates.join(' + ') || 'Bar only' : 'Enter a target at or above bar weight.'}</Text>
      {!!plate?.remainder && <Text style={s.muted}>{plate.remainder} kg per side exceeds the plate combination shown.</Text>}
    </View>
    <View style={s.panel}><Text style={s.heading}>Warm-up sets</Text>
      {warmups.length ? warmups.map(set => <Text style={s.body} key={set.load}>{set.load} kg × {set.reps}</Text>) :
        <Text style={s.muted}>Enter a target above bar weight to calculate a ramp.</Text>}
      <Text style={s.muted}>Estimates use 2.5 kg total increments. Adjust for the plates available.</Text></View>
  </>;
}

function RoutineFields({ entry, patch, advanced }) {
  const { s } = useWorkoutTheme();

  return <View style={s.wrap}>
    <Field label="Sets" number value={entry.sets} onChange={value => patch('sets', value)} />
    <Field label={E.exercise(entry.id)?.kind || 'Target'} number value={entry.reps} onChange={value => patch('reps', value)} />
    {advanced && E.exercise(entry.id)?.kind === 'reps' && <Field label="Upper reps" number value={entry.maxReps} onChange={value => patch('maxReps', value)} />}
    <Field label="Rest seconds" number value={entry.rest} onChange={value => patch('rest', value)} />
    {advanced && <Field label="Tempo (e.g. 3-1-1-0)" value={entry.tempo} maxLength={7} onChange={value => patch('tempo', value)} />}
  </View>;
}

export function Preferences({ user, update }) {
  const { s } = useWorkoutTheme();

  const prefs = user.workoutPrefs || {};
  function patch(values) { update(current => ({ ...current, workoutPrefs: { ...current.workoutPrefs, ...values } })); }
  const advanced = prefs.advanced ?? ['Intermediate', 'Advanced'].includes(user.profile.level);
  return <View style={s.stack}>
    <Text style={s.heading}>Logging</Text>
    <View style={s.wrap}>
      <Button label="Beginner" selected={!advanced} onPress={() => patch({ advanced: false })} />
      <Button label="Advanced" selected={advanced} onPress={() => patch({ advanced: true })} />
    </View>
    <Text style={s.heading}>Rest alerts</Text>
    <View style={s.wrap}>
      <Button label={prefs.vibrate === false ? 'Vibration off' : 'Vibration on'} selected={prefs.vibrate !== false} onPress={() => patch({ vibrate: prefs.vibrate === false })} />
      <Button label={prefs.announce ? 'Speech on' : 'Speech off'} selected={!!prefs.announce} onPress={() => patch({ announce: !prefs.announce })} />
    </View>
    <Text style={s.muted}>Speech uses your device’s accessibility announcements when supported.</Text>
    <Text style={s.heading}>Available load increments</Text>
    <Text style={s.muted}>Enter the smallest weight change you can make, in the same units you log for that equipment.</Text>
    {['Dumbbell', 'Barbell', 'Cable', 'Machine'].map(equipment => <Field key={equipment} label={`${equipment} increment in kg`} number
      value={prefs.increments?.[equipment]} onChange={value => {
        if (!value || /^\d{0,3}([.,]\d{0,3})?$/.test(value)) patch({ increments: { ...prefs.increments, [equipment]: value.replace(',', '.') } });
      }} />)}
  </View>;
}

export function Dashboard({ user, update, openLibrary, openExercise, onStart, onReview, openSkills, onShareProgramme }) {
  const { s, palette } = useWorkoutTheme();

  const [panel, setPanel] = useState('');
  const [editId, setEditId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [draftError, setDraftError] = useState('');
  const [advancedTargets, setAdvancedTargets] = useState(user.workoutPrefs?.advanced ?? ['Intermediate', 'Advanced'].includes(user.profile.level));
  const [importText, setImportText] = useState('');
  const [selectedRoutine, setSelectedRoutine] = useState(null);
  const [scheduleDate, setScheduleDate] = useState(offsetDate(1));
  const routines = user.plan;
  const savedRoutine = routines.find(routine => routine.id === editId);
  const schedule = user.workoutSchedule;
  const scheduled = routines.find(routine => routine.id === schedule?.routineId);
  const next = scheduled || routines[user.history.length % routines.length];
  const recentDates = Array.from({ length: 7 }, (_, index) => offsetDate(index - 6));
  const completed = new Set(user.history.map(session => session.date));
  const trainingDays = recentDates.filter(day => completed.has(day)).length;
  function edit(routine) {
    setEditId(routine?.id || null);
    setDraft(routine ? { ...routine, exercises: routine.exercises.map(entry => ({ ...entry })) } : { name: '', exercises: [] });
    setDraftError('');
    setPanel('builder');
  }
  function patchEntry(index, key, value) {
    setDraft(current => ({ ...current, exercises: current.exercises.map((entry, i) => i === index ? { ...entry, [key]: value } : entry) }));
  }
  function save() {
    if (!draft.name.trim() || draft.exercises.length > 30) return setDraftError('Enter a name and keep routines to 30 exercises or fewer.');
    const invalid = draft.exercises.some(entry => !W.numeric(entry.sets, 1, 10) || !Number.isInteger(W.valueOf(entry.sets)) ||
      !W.numeric(entry.reps, 1, 1000) || !W.numeric(entry.rest, 0, 600) ||
      (E.exercise(entry.id)?.kind === 'reps' && !Number.isInteger(W.valueOf(entry.reps))) ||
      (entry.maxReps && (!W.numeric(entry.maxReps, W.valueOf(entry.reps), 1000) || !Number.isInteger(W.valueOf(entry.maxReps)))) ||
      (entry.tempo && !/^\d-\d-\d-\d$/.test(entry.tempo)));
    if (invalid) return setDraftError('Check targets. Use 1–10 sets, 0–600 seconds of rest, and four tempo digits separated by hyphens.');
    const routine = { ...draft, id: editId || E.uid(), name: draft.name.trim(), exercises: draft.exercises.map(entry => ({
      ...entry, sets: W.valueOf(entry.sets), reps: W.valueOf(entry.reps), rest: W.valueOf(entry.rest), maxReps: entry.maxReps ? W.valueOf(entry.maxReps) : undefined,
    })) };
    update(current => ({ ...current, plan: editId ? current.plan.map(item => item.id === editId ? routine : item) : [...current.plan, routine] }));
    setPanel('');
  }
  function scheduling(routine) {
    setSelectedRoutine(routine);
    setScheduleDate(schedule?.routineId === routine.id && schedule.date >= offsetDate(0) ? schedule.date : offsetDate(1));
    setPanel('schedule');
  }

  return <Enter>
    <Text accessibilityRole="header" style={s.title}>Train</Text>
    <View style={s.hero}>
      <Text style={s.kicker}>NEXT WORKOUT</Text>
      {next ? <><Text accessibilityRole="header" style={s.heading}>{next.name}</Text><Text style={s.muted}>{next.exercises.length} exercises
        {scheduled ? ` · ${schedule.date < offsetDate(0) ? 'Missed' : 'Scheduled'} ${schedule.date}` : ''}</Text>
        <Button primary label="Start workout" icon="play" disabled={!next.exercises.length} onPress={() => onStart(next)} />
        {!!scheduled && <Button label="Reschedule" icon="calendar-outline" onPress={() => scheduling(scheduled)} />}
      </> : <><Text style={s.muted}>Build a routine or find a movement to start with.</Text><Button primary label="Build a routine" onPress={() => edit()} /></>}
    </View>
    <View style={s.rule}>
      <Text accessibilityRole="header" style={s.heading}>Training week</Text>
      <Text style={s.body}>{trainingDays} training days in the last 7 days · {user.profile.days} sessions per week planned</Text>
      <Text style={s.muted}>{schedule ? `Next calendar slot · ${schedule.date}` : 'No routine scheduled. Pick Schedule on a saved routine.'}</Text>
    </View>
    <View style={s.wrap}>
      <Button label="Exercise library" icon="library-outline" onPress={() => openLibrary()} />
      <Button label="Calculators" icon="calculator-outline" onPress={() => setPanel('tools')} />
      {!!openSkills && <Button label="Fitness skills" icon="git-branch-outline" onPress={openSkills} />}
      <Button label="Logging settings" icon="options-outline" onPress={() => setPanel('preferences')} />
    </View>
    <SectionTitle action={<Button compact label="New" icon="add" onPress={() => edit()}/>}>Saved routines</SectionTitle>
    {routines.map(routine => <View key={routine.id} style={s.rule}>
      <View style={s.row}><View style={s.flex}><Text style={s.heading}>{routine.name}</Text>
        <Text style={s.muted}>{routine.exercises.length ? routine.exercises.slice(0, 3).map(entry => E.exercise(entry.id)?.name || 'Exercise unavailable').join(' · ') : 'Add exercises to start this routine'}</Text>
      </View><Button compact icon="play" disabled={!routine.exercises.length} accessibilityLabel={`Start ${routine.name}`} onPress={() => onStart(routine)} /></View>
      <View style={s.wrap}>
        <Button compact label="Edit" onPress={() => edit(routine)} />
        <Button compact label="Schedule" disabled={!routine.exercises.length} onPress={() => scheduling(routine)} />
        <Button compact label="Export routine" disabled={!routine.exercises.length} onPress={() => Share.share({ title: 'Athlune routine', message: E.routineExport(routine) }).catch(() => Alert.alert('Could not share this routine'))} />
        <Button compact icon="copy-outline" accessibilityLabel={`Duplicate ${routine.name}`} onPress={() => {
          edit({ ...routine, name: `${routine.name.slice(0, 95)} copy` }); setEditId(null);
        }} />
        <Button compact icon="trash-outline" danger accessibilityLabel={`Delete ${routine.name}`} onPress={() => Alert.alert('Delete routine?', 'Your workout history will be kept.', [
          { text: 'Cancel' }, { text: 'Delete', style: 'destructive', onPress: () => update(current => ({ ...current,
            plan: current.plan.filter(item => item.id !== routine.id),
            workoutSchedule: current.workoutSchedule?.routineId === routine.id ? null : current.workoutSchedule,
          })) },
        ])} />
      </View>
      {!!onShareProgramme && <Button label="Share workout" icon="share-outline"
        accessibilityLabel={`Share workout, ${routine.name}`} disabled={!routine.exercises.length} onPress={() => onShareProgramme(routine.id)} />}
    </View>)}
    <Button label="Import routine" icon="download-outline" onPress={() => setPanel('import')} />
    {!!user.history.length && <Button label="View last workout summary" icon="stats-chart-outline" onPress={() => onReview(user.history.at(-1).id)} />}
    {panel === 'builder' && <View style={s.panel}>
      <Text accessibilityRole="header" style={s.heading}>{editId ? 'Edit routine' : 'New routine'}</Text>
      {!!onShareProgramme && !!savedRoutine?.exercises.length && <Button label="Share workout" icon="share-outline"
        onPress={() => {
          if (E.routineExport(draft) === E.routineExport(savedRoutine)) onShareProgramme(savedRoutine.id);
          else Alert.alert('Share the saved workout?', 'Save your edits first to include them in the invitation.', [
            {text:'Keep editing',style:'cancel'},
            {text:'Share saved workout',onPress:()=>onShareProgramme(savedRoutine.id)},
          ]);
        }} />}
      <Field label="Routine name" value={draft.name} maxLength={100} onChange={name => setDraft(current => ({ ...current, name }))} />
      <Button compact label={advancedTargets ? 'Hide advanced targets' : 'Show advanced targets'} selected={advancedTargets} onPress={() => setAdvancedTargets(value => !value)} />
      {draft.exercises.map((entry, i) => <View key={`${entry.id}-${i}`} style={s.rule}>
        <Text style={s.heading}>{i + 1}. {E.exercise(entry.id)?.name || 'Exercise unavailable'}</Text>
        <RoutineFields advanced={advancedTargets} entry={entry} patch={(key, value) => patchEntry(i, key, value)} />
        <View style={s.wrap}>
          <Button compact label="Guide" disabled={!E.exercise(entry.id)} onPress={() => openExercise(entry.id)} />
          <Button compact label="Replace" onPress={() => openLibrary(id => {
            setDraft(current => ({ ...current, exercises: current.exercises.map((item, index) =>
              index === i ? E.replaceRoutineEntry(item, id, user.profile) : item) }));
          }, 'Replace exercise')} />
          <Button compact icon="arrow-up" accessibilityLabel="Move exercise up" disabled={i === 0} onPress={() => setDraft(current => ({ ...current, exercises: W.move(current.exercises, i, -1) }))} />
          <Button compact icon="arrow-down" accessibilityLabel="Move exercise down" disabled={i === draft.exercises.length - 1} onPress={() => setDraft(current => ({ ...current, exercises: W.move(current.exercises, i, 1) }))} />
          <Button compact icon="trash-outline" accessibilityLabel="Remove exercise from routine" onPress={() => Alert.alert('Remove exercise?', 'This changes only the routine draft.', [{ text: 'Cancel' }, { text: 'Remove', onPress: () => setDraft(current => ({ ...current, exercises: current.exercises.filter((_, j) => j !== i) })) }])} />
        </View>
        {advancedTargets && <View style={s.wrap}>{['', 'A', 'B', 'C'].map(group => <Button compact key={group || 'solo'} label={group ? `Superset ${group}` : 'Solo'}
          selected={(entry.superset || '') === group} onPress={() => patchEntry(i, 'superset', group)} />)}</View>}
      </View>)}
      {!!draftError && <Text accessibilityRole="alert" style={[s.muted, s.danger]}>{draftError}</Text>}
      <Button label="Add exercise" disabled={draft.exercises.length >= 30} icon="add" onPress={() => openLibrary(id => setDraft(current => ({
        ...current, exercises: [...current.exercises, E.prescribe(id, user.profile)],
      })), 'Add to routine draft')} />
      <View style={s.wrap}><Button primary label="Save routine" onPress={save} /><Button label="Cancel" onPress={() => setPanel('')} /></View>
    </View>}
    {panel === 'tools' && <Sheet title="Workout calculators" close={() => setPanel('')}><Tools /></Sheet>}
    {panel === 'preferences' && <Sheet title="Workout preferences" close={() => setPanel('')}><Preferences user={user} update={update} /></Sheet>}
    {panel === 'import' && <Sheet title="Import routine" close={() => setPanel('')}>
      <Field label="Paste Athlune routine JSON" multiline value={importText} onChange={setImportText} />
      <Button primary label="Import" onPress={() => {
        try {
          const routine = E.routineImport(importText);
          update(current => ({ ...current, plan: [...current.plan, routine] }));
          setImportText(''); setPanel('');
        } catch (error) { Alert.alert('Import failed', error.message); }
      }} />
    </Sheet>}
    {panel === 'schedule' && <Sheet title={`Schedule ${selectedRoutine.name}`} close={() => setPanel('')}>
      <Text style={s.muted}>Choose a date for this routine. A missed date can be moved without changing workout history.</Text>
      <View style={s.wrap}>{Array.from({ length: 7 }, (_, i) => offsetDate(i)).map(date => <Button key={date} label={date} selected={scheduleDate === date} onPress={() => setScheduleDate(date)} />)}</View>
      <Button primary label="Save schedule" onPress={() => { update(current => W.planWorkout(current, selectedRoutine.id, scheduleDate)); setPanel(''); }} />
    </Sheet>}
  </Enter>;
}
