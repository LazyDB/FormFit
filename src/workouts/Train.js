import { KeyboardScrollView } from '../design/KeyboardScrollView';
import React, { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { Text } from '../design/Text';
import { useWorkoutTheme, palette, Button, Field, RestDock, Sheet, WorkoutOverlay, feedback, s } from './ui';
import { Dashboard } from './Dashboard';
import { Live } from './Live';

const E = require('../engine');
const W = require('./model');
const T = require('./timing');

function ReviewForm({ onSave }) {
  const { s } = useWorkoutTheme();

  const [note, setNote] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [energy, setEnergy] = useState('');
  return <View style={s.stack}>
    <Text style={s.heading}>How did it feel?</Text>
    <View style={s.wrap}>{['Easy', 'Moderate', 'Hard', 'Very hard'].map(value => <Button compact key={value} label={value}
      selected={difficulty === value} onPress={() => setDifficulty(current => current === value ? '' : value)} />)}</View>
    <Text style={s.heading}>Energy</Text>
    <View style={s.wrap}>{['Low', 'Steady', 'High'].map(value => <Button compact key={value} label={value}
      selected={energy === value} onPress={() => setEnergy(current => current === value ? '' : value)} />)}</View>
    <Field label="Session notes (optional)" multiline maxLength={1500} value={note} onChange={setNote} />
    <Button primary label="Save workout" icon="checkmark" onPress={() => onSave({ note: note.trim(), difficulty, energy })} />
  </View>;
}

function Summary({ workout, user, update, close, onShareWorkout }) {
  const { s, palette } = useWorkoutTheme();

  const metrics = useMemo(() => W.sessionMetrics(workout, user.history), [workout, user.history]);
  const index = user.history.findIndex(session => session.id === workout.id);
  const routines = user.plan.filter(routine => routine.exercises.length);
  const next = routines.find(routine => routine.id === user.workoutSchedule?.routineId) || routines[(index + 1) % routines.length];
  const [savedTemplate, setSavedTemplate] = useState(false);
  function saveTemplate() {
    const logged = workout.entries.filter(entry => E.exercise(entry.id) && entry.sets.some(set => set.done));
    const exercises = logged.slice(0, 30).map(entry => ({
      ...E.prescribe(entry.id, user.profile), sets: Math.min(10, entry.sets.filter(set => set.done).length),
      reps: entry.target || E.prescribe(entry.id, user.profile).reps, rest: Number(entry.rest) || 0,
      maxReps: entry.maxReps, tempo: /^\d-\d-\d-\d$/.test(entry.tempo || '') ? entry.tempo : undefined, superset: entry.superset,
    }));
    const id = `template-${workout.id}`;
    update(current => current.plan.some(routine => routine.id === id) ? current : { ...current, plan: [...current.plan, {
      id, name: `${workout.name.slice(0, 88)} template`, exercises,
    }] });
    setSavedTemplate(true);
  }
  return <>
    <View style={s.hero}>
      <Text style={s.kicker}>{metrics.records.length ? 'PERSONAL BEST' : 'WORKOUT COMPLETE'}</Text>
      <Text accessibilityRole="header" style={s.title}>{workout.name}</Text>
      <Text style={s.body}>{T.formatTime(metrics.duration)} · {metrics.exercises} exercises · {metrics.sets} sets</Text>
      <Text style={s.timer}>{Math.round(metrics.volume)} kg</Text>
      <Text style={s.muted}>Logged repetition-based volume</Text>
    </View>
    {!!onShareWorkout && <Button label="Share workout" icon="share-outline" onPress={()=>onShareWorkout(workout.id)} />}
    <View style={s.panel}>
      <Text style={s.heading}>Muscles trained</Text><Text style={s.body}>{metrics.muscles.join(' · ') || 'No muscle data for this workout'}</Text>
      <Text style={s.heading}>Previous comparable workout</Text>
      <Text style={s.body}>{metrics.previous ? `${metrics.previous.sets} sets and ${Math.round(metrics.previous.volume)} kg last time` : 'No previous comparable workout logged.'}</Text>
    </View>
    {!!metrics.records.length && <View style={s.panel}><Text style={s.heading}>New personal records</Text>
      {metrics.records.map(record => <Text style={s.body} key={record.id}>{record.name} · {record.value} {record.unit}</Text>)}
    </View>}
    {!!(workout.note || workout.energy || workout.difficulty) && <View style={s.panel}>
      <Text style={s.heading}>Session reflection</Text>
      {!!workout.difficulty && <Text style={s.body}>Difficulty · {workout.difficulty}</Text>}
      {!!workout.energy && <Text style={s.body}>Energy · {workout.energy}</Text>}
      {!!workout.note && <Text style={s.body}>{workout.note}</Text>}
    </View>}
    {!!next && <View style={s.panel}><Text style={s.heading}>Up next</Text>
      <Text style={s.body}>{next.name}</Text>
      {(workout.difficulty === 'Very hard' || workout.energy === 'Low') && <Text style={s.muted}>Consider more recovery or a lighter session before progressing.</Text>}
    </View>}
    <Button label={savedTemplate || user.plan.some(routine => routine.id === `template-${workout.id}`) ? 'Template saved' : 'Save as routine template'}
      disabled={savedTemplate || user.plan.some(routine => routine.id === `template-${workout.id}`)} icon="bookmark-outline" onPress={saveTemplate} />
    <Button primary label="Done" onPress={close} />
  </>;
}

export function Train({ user, update, openLibrary, openExercise, openSkills, onShareProgramme, onShareWorkout, keyboard = false }) {
  const { s } = useWorkoutTheme();

  const [review, setReview] = useState(null);
  const [summaryId, setSummaryId] = useState(null);
  const [message, setMessage] = useState('');
  const active = user.active;
  const summary = user.history.find(session => session.id === summaryId);
  const canFinish = !!active && E.finishedSets(active).length > 0;
  const dock = <RestDock session={active} preferences={user.workoutPrefs} monitor={false} show={!keyboard} onAction={(action, delta) => {
    if (active) update(current => W.changeSession(current, active.id, session => T.restAction(session, action, Date.now(), delta)));
  }} />;
  return <WorkoutOverlay.Provider value={dock}><View style={s.flex}>
    <KeyboardScrollView style={s.scroll} key={active?.id || 'dashboard'} keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheet}>
      {!!message && <Text accessibilityLiveRegion="polite" style={s.muted}>{message}</Text>}
      {active ? <Live key={active.id} user={user} update={update} openLibrary={openLibrary} openExercise={openExercise} onFeedback={setMessage} onFinish={canFinish ? ()=>setReview({ id:active.id, ended:Date.now() }) : null} /> :
        <Dashboard user={user} update={update} openSkills={openSkills} openLibrary={openLibrary} openExercise={openExercise} onShareProgramme={onShareProgramme} onReview={setSummaryId} onStart={routine => {
          setMessage('');
          update(current => current.active || !routine.exercises.length ? current : { ...current, active: E.startSession(routine) });
        }} />}
    {!!active && <View style={s.rule}>
      <Button primary label="Finish workout" icon="checkmark" disabled={!canFinish}
        onPress={() => setReview({ id: active.id, ended: Date.now() })} />
      {!canFinish && <Text style={s.muted}>Complete at least one set to finish.</Text>}
    </View>}
    </KeyboardScrollView>
    {!!review && active?.id === review.id && <Sheet title="Finish workout" close={() => setReview(null)}>
      <Text style={s.muted}>Completed sets count toward your results. Unfinished sets stay in the record for progression review.</Text>
      <ReviewForm onSave={details => {
        update(current => W.saveWorkout(current, review.id, details, review.ended));
        feedback(true); setMessage(''); setSummaryId(review.id); setReview(null);
      }} />
    </Sheet>}
    {!!summary && <Sheet title="Athlune workout summary" close={() => setSummaryId(null)}>
      <Summary workout={summary} user={user} update={update} close={() => setSummaryId(null)}
        onShareWorkout={onShareWorkout ? id=>{setSummaryId(null);onShareWorkout(id);} : undefined} />
    </Sheet>}
  </View></WorkoutOverlay.Provider>;
}
