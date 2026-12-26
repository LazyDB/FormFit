import { StudioEntry } from '../exercises/studio/Entry';
import React, { memo, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../design/Text';
import { ProgressTrack } from '../design/apex';
import { useWorkoutTheme, palette, Button, Enter, feedback, Field, Sheet, WorkoutClock, s } from './ui';
import { Preferences, Tools } from './Dashboard';

const E = require('../engine');
const W = require('./model');
const T = require('./timing');
const gymEquipment = ['Bodyweight', 'Band', 'Barbell', 'Cable', 'Dumbbell', 'Machine'];

function confirm(title, detail, label, action) {
  Alert.alert(title, detail, [{ text: 'Cancel' }, { text: label, style: 'destructive', onPress: action }]);
}

function formatSet(set, movement) {
  const effort = set.rpe ? ` · RPE ${set.rpe}` : set.rir ? ` · RIR ${set.rir}` : '';
  const load = E.usesExternalLoad(movement) && set.weight !== '' ? `${set.weight} kg · ` : '';
  return `${load}${set.reps} ${movement.kind}${set.distance ? ` · ${set.distance} km` : ''}${effort}`;
}

function HistoryChart({ movement, history }) {
  const { s } = useWorkoutTheme();

  const points = W.performanceSeries(history, movement.id);
  const max = Math.max(1, ...points.map(point => point.value));
  const unit = E.usesExternalLoad(movement) ? movement.id === 'pullup' ? 'kg assistance' : 'kg' : movement.kind;
  return <View style={s.stack}><Text style={s.heading}>Performance history</Text>
    {points.length ? points.map(point => <View key={point.id} style={s.stack} accessible accessibilityLabel={`${point.date}, ${point.value} ${unit}`}>
      <View style={s.row}><Text style={[s.muted, s.flex]}>{point.date}</Text><Text style={s.body}>{point.value} {unit}</Text></View>
      <ProgressTrack label="Performance relative to the highest value shown" value={point.value / max}/>
    </View>) : <Text style={s.muted}>Completed sets will appear here after you save a workout.</Text>}
  </View>;
}

const SetRow = memo(function SetRow({ index, count, set, movement, previous, advanced, blocked, patch, onDone, onDelete, onMove }) {
  const { s, palette } = useWorkoutTheme();

  const canLogDistance = movement.category === 'Cardio' || movement.pattern === 'Carry';
  const completion = <Button compact primary={!set.done} icon={set.done ? 'checkmark-done' : 'checkmark'} accessibilityLabel={set.done ? 'Edit completed set' : 'Complete set'}
        disabled={blocked} onPress={onDone} />
  return <View style={s.rule}>
    <View style={s.row}>
      <View style={[layout.setNumber, { backgroundColor: set.done ? palette.selected : palette.raised }]}>
        <Text style={[s.kicker, { color: set.done ? palette.onSelected : palette.text }]}>SET {index + 1}</Text>
      </View>
      <View style={s.flex}><Text style={[s.body, layout.setType]}>{set.type}</Text>
        <Text style={s.muted}>{previous ? `Previous ${formatSet(previous, movement)}` : 'No previous set at this position'}</Text></View>
      {set.done && completion}
    </View>
    {set.done ? <Text style={[s.body, layout.numeric]}>{formatSet(set, movement)}</Text> : <View style={[s.wrap, layout.fieldRow]}>
      {E.usesExternalLoad(movement) && <Field label={movement.id === 'pullup' ? 'Assist kg' : 'Weight kg'} number value={set.weight} onChange={value => patch({ weight: value })} editable={!blocked} />}
      <Field label={movement.kind === 'reps' ? 'Reps' : movement.kind === 'seconds' ? 'Seconds' : 'Minutes'} number value={set.reps} onChange={value => patch({ reps: value })} editable={!blocked} />
      {canLogDistance && <Field label="Distance km (optional)" number value={set.distance} onChange={value => patch({ distance: value })} editable={!blocked} />}
      {completion}
    </View>}
    {!set.done && !blocked && advanced && <View style={s.stack}>
      <View style={s.wrap}>{W.types.map(type => <Button compact key={type} label={type === 'Drop' ? 'Drop set' : type} selected={set.type === type} onPress={() => patch({ type })} />)}</View>
      <View style={s.wrap}><Field label="RPE (1–10)" value={set.rpe} number onChange={value => patch({ rpe: value })} />
        <Field label="RIR (0–10)" value={set.rir} number onChange={value => patch({ rir: value })} /></View>
    </View>}
    <View style={s.wrap}>
      <Button compact icon="arrow-up" disabled={index === 0} accessibilityLabel={`Move set ${index + 1} up`} onPress={() => onMove(-1)} />
      <Button compact icon="arrow-down" disabled={index === count - 1} accessibilityLabel={`Move set ${index + 1} down`} onPress={() => onMove(1)} />
      <Button compact icon="trash-outline" danger accessibilityLabel={`Delete set ${index + 1}`} onPress={onDelete} />
    </View>
  </View>;
});

function Adjustments({ apply, session }) {
  const { s } = useWorkoutTheme();

  const [minutes, setMinutes] = useState(String(session.targetMinutes || 25));
  const [equipment, setEquipment] = useState(['Machine']);
  const [home, setHome] = useState('bodyweight');
  return <View style={s.stack}>
    <View style={s.panel}><Text style={s.heading}>Busy gym</Text>
      <Text style={s.muted}>Select equipment you cannot use. Athlune swaps remaining sets for similar movements.</Text>
      <View style={s.wrap}>{gymEquipment.map(item => <Button compact key={item} label={item} selected={equipment.includes(item)}
        onPress={() => setEquipment(current => current.includes(item) ? current.filter(value => value !== item) : [...current, item])} />)}</View>
      <Button label="Apply busy gym" disabled={!equipment.length} onPress={() => apply({ mode: 'busy', equipment: gymEquipment.filter(item => !equipment.includes(item)) })} />
    </View>
    <View style={s.panel}><Text style={s.heading}>Train at home</Text>
      <View style={s.wrap}>{Object.keys(W.homeEquipment).map(item => <Button compact key={item} label={item} selected={home === item} onPress={() => setHome(item)} />)}</View>
      <Button label="Apply home alternatives" onPress={() => apply({ mode: 'home', equipment: W.homeEquipment[home] })} />
    </View>
    <View style={s.panel}><Text style={s.heading}>Short workout</Text>
      <Field label="Total session target in minutes" number value={minutes} onChange={setMinutes} />
      <Button label="Trim remaining sets" disabled={!W.numeric(minutes, 5, 120)} onPress={() => apply({ mode: 'short', minutes })} />
    </View>
    <View style={s.panel}><Text style={s.heading}>Recovery session</Text>
      <Text style={s.muted}>Reduce remaining set counts and targets. Enter a comfortable load before logging.</Text>
      <Button label="Reduce remaining intensity" onPress={() => apply({ mode: 'recovery' })} />
    </View>
  </View>;
}

export function Live({ user, update, openLibrary, openExercise, onFeedback, onFinish }) {
  const { s, palette } = useWorkoutTheme();

  const session = user.active;
  const [expandedId, setExpandedId] = useState(null);
  const [panel, setPanel] = useState('');
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [mode, setMode] = useState('');
  const [issue, setIssue] = useState('');
  const advanced = user.workoutPrefs?.advanced ?? ['Intermediate', 'Advanced'].includes(user.profile.level);
  const paused = session.pausedAt != null;
  const completedSets = E.finishedSets(session).length;
  const totalSets = session.entries.reduce((sum, entry) => sum + entry.sets.length, 0);
  const activeEntry = session.entries.find(entry => entry.entryId === selectedEntry);
  const suggestions = useMemo(() => activeEntry ? W.substitutions(activeEntry.id, {
    easier: mode === 'Easier' || activeEntry.pain, harder: mode === 'Harder' && !activeEntry.pain,
  }).slice(0, 8) : [], [activeEntry?.id, activeEntry?.pain, mode]);
  const firstPending = session.entries.find(entry => !entry.pain && entry.sets.some(set => !set.done))?.entryId;
  const expanded = expandedId ?? firstPending;
  const change = callback => update(current => W.changeSession(current, session.id, callback));
  const changeEntry = (id, callback) => change(current => W.editEntry(current, id, callback));
  function setEntrySet(entryId, setId, patch) {
    changeEntry(entryId, entry => ({ ...entry, sets: entry.sets.map(set => set.id === setId ? { ...set, ...patch } : set) }));
  }
  function selectReplacement(entryId, exerciseId) {
    update(current => E.replaceWorkoutExercise(current, session.id, current.active?.entries.findIndex(entry => entry.entryId === entryId) ?? -1, exerciseId));
    setExpandedId(null);
    setPanel('');
    onFeedback('Remaining sets updated. Completed sets were kept.');
  }
  function openSubstitutions(entry) {
    setSelectedEntry(entry.entryId);
    setMode(entry.pain ? 'Easier' : 'Similar');
    setPanel('substitute');
  }

  return <Enter>
    <View style={s.hero}>
      <Text style={s.kicker}>{paused ? 'WORKOUT PAUSED' : 'LIVE WORKOUT'}</Text>
      <Text accessibilityRole="header" style={s.title}>{session.name}</Text>
      <View style={s.wrap}><WorkoutClock session={session} /><Text style={[s.body, layout.numeric]}>{completedSets}/{totalSets} sets · {Math.round(E.volume(session))} kg volume</Text></View>
      <ProgressTrack label="Sets completed" value={totalSets ? completedSets / totalSets : 0}/>
      <View style={s.wrap}>
        <Button compact label={paused ? 'Resume workout' : 'Pause workout'} icon={paused ? 'play' : 'pause'} onPress={() => change(current => T.togglePause(current, Date.now()))} />
        <Button compact label="Adjust" icon="options-outline" onPress={() => setPanel('adjust')} />
        {!!onFinish && <Button compact label="Finish workout" icon="checkmark" onPress={onFinish} />}
      </View>
    </View>
    {!session.entries.length && <View style={s.panel}><Text style={s.heading}>Choose your first exercise</Text><Text style={s.muted}>Open the library to add a movement to this workout.</Text></View>}
    {session.entries.map((entry, index) => {
      const movement = E.exercise(entry.id);
      if (!movement) return <View key={entry.entryId} style={s.panel}><Text style={s.heading}>Exercise unavailable</Text><Text style={s.muted}>This workout refers to {entry.id}. Its saved sets are preserved.</Text></View>;
      const done = entry.sets.filter(set => set.done).length;
      const open = expanded === entry.entryId;
      const complete = done > 0 && done === entry.sets.length;
      const past = open ? E.prior(user, entry.id) : [];
      const suggestion = open ? W.progression(user, entry, Date.now()) : null;
      return <View key={entry.entryId} style={open ? s.panel : s.rule}>
        <View style={s.row}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => { feedback(); setIssue(''); setExpandedId(open ? '' : entry.entryId); }} style={[s.flex, { minHeight: 48 }]}>
            <Text style={s.kicker}>{entry.pain ? 'STOPPED · PAIN REPORTED' : complete ? 'EXERCISE COMPLETE' : entry.superset ? `SUPERSET ${entry.superset}` : `EXERCISE ${index + 1}`}</Text>
            <Text style={s.heading}>{movement.name}</Text>
            <Text style={s.muted}>{done}/{entry.sets.length} sets · {movement.equipment}</Text>
          </Pressable>
          <Button compact icon="book-outline" accessibilityLabel={`Guide for ${movement.name}`} onPress={() => openExercise(entry.id)} />
          <Button compact icon={open ? 'chevron-up' : 'chevron-down'} accessibilityLabel={open ? 'Collapse exercise' : 'Expand exercise'}
            onPress={() => { setIssue(''); setExpandedId(open ? '' : entry.entryId); }} />
        </View>
        {open && <>
          <StudioEntry exercise={movement} />
          <Text style={[s.muted, suggestion.action === 'stop' && s.danger]}>{suggestion.message}</Text>
          {suggestion.weight != null && !paused && !entry.pain && entry.sets.some(set => !set.done) && <Button compact label={`Apply ${suggestion.weight} kg`} onPress={() =>
            Alert.alert('Apply suggested weight?', 'This changes only unfinished working sets for this exercise.', [{ text: 'Cancel' }, {
              text: 'Apply', onPress: () => changeEntry(entry.entryId, current => ({ ...current, sets: current.sets.map(set =>
                !set.done && set.type === 'Working' ? { ...set, weight: String(suggestion.weight) } : set) })),
            }])} />}
          {!!user.exerciseNotes?.[entry.id] && <Text style={s.muted}>Your note · {user.exerciseNotes[entry.id]}</Text>}
          <View style={s.wrap}>
            <Button compact label="Alternatives" icon="swap-horizontal-outline" onPress={() => openSubstitutions(entry)} />
            <Button compact label="Trend" icon="stats-chart-outline" onPress={() => { setSelectedEntry(entry.entryId); setPanel('trend'); }} />
            <Button compact label={entry.pain ? 'Review pain flag' : 'Report pain'} danger onPress={() => {
              if (entry.pain) Alert.alert('Pain flagged', 'Stop this movement if pain continues. Clear the flag only if you entered it by mistake.', [
                { text: 'Keep flag' }, { text: 'Clear mistaken flag', onPress: () => changeEntry(entry.entryId, current => ({ ...current, pain: false })) },
              ]);
              else Alert.alert('Stop this exercise?', 'Athlune will block further logging for this movement and keep your completed sets.', [
                { text: 'Cancel' }, { text: 'Stop exercise', onPress: () => changeEntry(entry.entryId, current => ({ ...current, pain: true })) },
              ]);
            }} />
          </View>
          <View style={s.wrap}>
            <Button compact icon="arrow-up" disabled={index === 0} accessibilityLabel="Move exercise up" onPress={() => change(current => ({ ...current, entries: W.move(current.entries, index, -1) }))} />
            <Button compact icon="arrow-down" disabled={index === session.entries.length - 1} accessibilityLabel="Move exercise down" onPress={() => change(current => ({ ...current, entries: W.move(current.entries, index, 1) }))} />
            <Button compact icon="trash-outline" danger accessibilityLabel="Remove exercise" disabled={complete} onPress={() => confirm('Remove exercise?', done ?
              'Only unfinished sets will be removed.' : 'This removes the exercise and its unfinished sets.', 'Remove', () => change(current => ({
                ...current, entries: current.entries.flatMap(item => item.entryId !== entry.entryId ? [item] : item.sets.some(set => set.done) ?
                  [{ ...item, originalSetCount: item.originalSetCount ?? item.sets.length, sets: item.sets.filter(set => set.done) }] : []),
              })))} />
            <Field label="Rest seconds" value={entry.rest} number onChange={rest => {
              if (rest === '' || W.numeric(rest, 0, 600)) changeEntry(entry.entryId, current => ({ ...current, rest }));
            }} />
          </View>
          {advanced && <>
            <Field label="Tempo (e.g. 3-1-1-0)" value={entry.tempo} maxLength={7} onChange={tempo => changeEntry(entry.entryId, current => ({ ...current, tempo }))} />
            <View style={s.wrap}>{['', 'A', 'B', 'C'].map(group => <Button compact key={group || 'solo'} label={group ? `Superset ${group}` : 'Solo'}
              selected={(entry.superset || '') === group} onPress={() => changeEntry(entry.entryId, current => ({ ...current, superset: group }))} />)}</View>
          </>}
          {entry.sets.map((set, setIndex) => <SetRow key={set.id} index={setIndex} count={entry.sets.length} movement={movement} set={set}
            previous={past[setIndex]} advanced={advanced} blocked={paused || entry.pain}
            patch={patch => { setIssue(''); setEntrySet(entry.entryId, set.id, patch); }}
            onDone={() => {
              if (set.done) return confirm('Edit completed set?', 'The set will count again when you mark it complete.', 'Edit', () => setEntrySet(entry.entryId, set.id, { done: false }));
              const error = W.validateSet(movement, set);
              if (error) return setIssue(error);
              setIssue(''); feedback(true); change(current => W.lockSet(current, entry.entryId, set.id, Date.now()));
            }}
            onDelete={() => confirm('Delete set?', 'This removes the set from this workout.', 'Delete', () => changeEntry(entry.entryId, current => ({
              ...current, originalSetCount: current.originalSetCount ?? current.sets.length, sets: current.sets.filter(item => item.id !== set.id),
            })))}
            onMove={delta => changeEntry(entry.entryId, current => ({ ...current, sets: W.move(current.sets, setIndex, delta) }))}
          />)}
          {!!issue && <Text accessibilityRole="alert" style={[s.muted, s.danger]}>{issue}</Text>}
          <Button label="Add set" icon="add" disabled={paused || entry.pain} onPress={() => changeEntry(entry.entryId, current => {
            const last = current.sets.at(-1);
            return { ...current, sets: [...current.sets, { id: E.uid(), weight: last?.weight || '', reps: last?.reps || String(current.target || E.prescribe(current.id, user.profile).reps),
              type: 'Working', done: false, rir: '', rpe: '', distance: '' }] };
          })} />
        </>}
      </View>;
    })}
    <Button label="Add exercise" icon="add" onPress={() => openLibrary(id => update(current =>
      current.active?.id === session.id ? E.addWorkoutExercise(current, id) : current), 'Add to workout')} />
    <View style={s.wrap}><Button compact label="Calculators" icon="calculator-outline" onPress={() => setPanel('tools')} />
      <Button compact label="Logging settings" icon="options-outline" onPress={() => setPanel('prefs')} />
      <Button compact label="Discard workout" danger onPress={() => confirm('Discard this workout?', 'All sets in this active workout will be removed.', 'Discard',
        () => update(current => current.active?.id === session.id ? { ...current, active: null } : current))} /></View>
    {panel === 'tools' && <Sheet title="Workout calculators" close={() => setPanel('')}><Tools /></Sheet>}
    {panel === 'prefs' && <Sheet title="Workout preferences" close={() => setPanel('')}><Preferences user={user} update={update} /></Sheet>}
    {panel === 'adjust' && <Sheet title="Adjust workout" close={() => setPanel('')}><Adjustments session={session} apply={options =>
      confirm('Adjust remaining work?', 'Completed sets stay in this workout. Some unfinished targets or movements may change.', 'Apply', () => {
        const now = Date.now();
        const next = W.adjustWorkout(user, session.id, { ...options, now });
        if (next === user) return Alert.alert('No change made', 'The time target may be too short for any remaining set.');
        update(current => W.adjustWorkout(current, session.id, { ...options, now }));
        const unmatched = options.equipment && next.active.entries.filter(entry => entry.sets.some(set => !set.done) &&
          !options.equipment.includes(E.exercise(entry.id)?.equipment)).length;
        setExpandedId(null); setPanel(''); onFeedback(unmatched ?
          `Completed sets kept. ${unmatched} exercises still need a manual replacement or can be skipped.` :
          'Workout adjusted. Completed sets were kept.');
      })} /></Sheet>}
    {panel === 'trend' && activeEntry && E.exercise(activeEntry.id) && <Sheet title={E.exercise(activeEntry.id).name} close={() => setPanel('')}><HistoryChart movement={E.exercise(activeEntry.id)} history={user.history} /></Sheet>}
    {panel === 'substitute' && activeEntry && <Sheet title="Choose a replacement" close={() => setPanel('')}>
      <Text style={s.muted}>Any completed sets stay with their original exercise.</Text>
      <View style={s.wrap}>{(activeEntry.pain ? ['Easier'] : ['Similar', 'Easier', 'Harder']).map(value =>
        <Button compact key={value} label={value} selected={mode === value} onPress={() => setMode(value)} />)}</View>
      {suggestions.length ? suggestions.map(item => <View key={item.id} style={s.panel}><Text style={s.heading}>{item.name}</Text>
        <Text style={s.muted}>{item.primary.join(', ')} · {item.pattern} · {item.equipment} · {item.level}</Text>
        <Button compact label="Use this exercise" onPress={() => selectReplacement(activeEntry.entryId, item.id)} /></View>) :
        <Text style={s.muted}>No matching alternatives. {activeEntry.pain ? 'Leave this exercise stopped if pain continues.' : 'Try the full library.'}</Text>}
      {!activeEntry.pain && <Button label="Search all exercises" onPress={() => {
        setPanel(''); openLibrary(id => selectReplacement(activeEntry.entryId, id), 'Replace exercise');
      }} />}
    </Sheet>}
  </Enter>;
}

const layout = StyleSheet.create({
  setNumber: { paddingVertical: 6, paddingHorizontal: 8, borderRadius: 4 },
  setType: { fontWeight: '600' },
  numeric: { fontVariant: ['tabular-nums'] },
  fieldRow: { alignItems: 'flex-end' },
});
