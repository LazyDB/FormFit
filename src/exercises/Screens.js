import { themedStyles, useTheme } from '../design/theme';
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../design/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ExercisePreview } from './studio/Preview';
import { StudioEntry } from './studio/Entry';
import { MuscleDiagram } from './Visuals';
import { SectionTabs } from '../design/apex';

const engine = require('../engine');
const library = require('./library');
const workout = require('../workouts/model');
const exerciseColors = colors => ({ ...colors, midnight: colors.bg, panel: colors.card, border: colors.line, volt: colors.lime, aqua: colors.cyan });
const previewAssets = require('./studio/preview-assets');
const empty = [];
function DevelopmentMediaDashboard(props) {
  const { MediaDashboard } = require('./studio/MediaDashboard');
  return <MediaDashboard {...props}/>;
}
const views = [
  { id: 'all', label: 'Explore' },
  { id: 'saved', label: 'Favourites' },
  { id: 'recent', label: 'Recent' },
];

function tap() {
  Haptics.selectionAsync().catch(() => {});
}

function Button({ label, onPress, emphasis = false, selected, icon }) {
  const styles = useExerciseStyles(); const colors = exerciseColors(useTheme().colors);

  return <Pressable accessibilityRole="button" accessibilityState={selected === undefined ? undefined : { selected }}
    onPress={() => { tap(); onPress(); }}
    style={({ pressed }) => [styles.button, emphasis && styles.emphasis, selected && styles.active, pressed && styles.pressed]}>
    {!!icon && <Ionicons name={icon} size={17} color={emphasis ? colors.ink : colors.aqua} />}
    <Text style={[styles.buttonText, emphasis && styles.darkText]}>{label}</Text>
  </Pressable>;
}

function IconButton({ icon, label, onPress, selected }) {
  const styles = useExerciseStyles(); const colors = exerciseColors(useTheme().colors);

  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={selected === undefined ? undefined : { selected }}
    onPress={() => { tap(); onPress(); }} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
    <Ionicons name={icon} size={22} color={selected ? colors.volt : colors.aqua} />
  </Pressable>;
}

function Fade({ children, style }) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then(reduce => {
      if (!live || reduce) return;
      opacity.setValue(0.68);
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    }).catch(() => {});
    return () => { live = false; opacity.stopAnimation(); };
  }, [opacity]);
  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}

const Card = memo(function ExerciseCard({ exercise, saved, onOpen, onFavourite, onSelect, purpose }) {
  const styles = useExerciseStyles(); const colors = exerciseColors(useTheme().colors);

  const icon = exercise.category === 'Cardio' ? 'pulse-outline' : exercise.category === 'Mobility' ? 'body-outline' : 'barbell-outline';
  return <View style={styles.cardRow}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${exercise.name}, ${exercise.equipment}, ${exercise.level}`}
      onPress={() => { tap(); onOpen(exercise.id); }} style={({ pressed }) => [styles.cardBody, pressed && styles.pressed]}>
      <View style={styles.glyph}>{previewAssets[exercise.id] ? <ExercisePreview id={exercise.id} /> : <Ionicons name={icon} size={23} color={colors.aqua} />}</View>
      <View style={styles.flex}>
        <Text style={styles.cardTitle}>{exercise.name}</Text>
        <Text style={styles.meta}>{exercise.primary.join(', ')} · {exercise.equipment} · {exercise.level}</Text>
      </View>
    </Pressable>
    <IconButton icon={saved ? 'bookmark' : 'bookmark-outline'} selected={saved}
      label={`${saved ? 'Remove from' : 'Add to'} favourites: ${exercise.name}`} onPress={() => onFavourite(exercise.id)} />
    {!!onSelect && <IconButton icon={purpose === 'Replace exercise' ? 'swap-horizontal' : 'add'} label={`${purpose}: ${exercise.name}`} onPress={() => onSelect(exercise.id)} />}
  </View>;
});

function Library({ user, onOpen, onFavourite, onSelect, purpose }) {
  const styles = useExerciseStyles(); const colors = exerciseColors(useTheme().colors);

  const [query, setQuery] = useState('');
  const [view, setView] = useState('all');
  const [filters, setFilters] = useState(library.emptyFilters);
  const [expandedFilter, setExpandedFilter] = useState('');
  const list = useRef(null);
  const saved = user.saved || empty;
  const recent = user.exerciseRecent || empty;
  const results = useMemo(() => library.searchExercises({ query, view, filters, saved, recent }), [query, view, filters, saved, recent]);
  const favourites = useMemo(() => new Set(saved), [saved]);
  const collection = library.collections.find(entry => entry.id === view);
  const filtersInUse = Object.values(filters).some(Boolean);
  const clear = () => { setQuery(''); setFilters(library.emptyFilters); setExpandedFilter(''); setView('all'); };
  function selectView(id) {
    setView(id);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }

  return <FlatList
    ref={list}
    style={styles.flex}
    contentContainerStyle={styles.list}
    data={results}
    keyExtractor={exercise => exercise.id}
    keyboardShouldPersistTaps="handled"
    initialNumToRender={10}
    maxToRenderPerBatch={10}
    windowSize={7}
    renderItem={({ item }) => <Card exercise={item} saved={favourites.has(item.id)} onOpen={onOpen} onFavourite={onFavourite} onSelect={onSelect} purpose={purpose} />}
    ListHeaderComponent={<View style={styles.stack}>
      <View style={styles.intro}>
        <Text style={styles.kicker}>{purpose || 'MOVEMENT LIBRARY'}</Text>
      <Text style={styles.title}>{purpose ? 'Find an exercise' : 'Browse exercises'}</Text>
      </View>
      <View style={styles.search}>
        <Ionicons name="search-outline" size={20} color={colors.aqua} />
        <TextInput accessibilityLabel="Search exercises" autoCorrect={false} returnKeyType="search"
          placeholder="Search exercise, muscle or equipment" placeholderTextColor={colors.muted}
          value={query} onChangeText={setQuery} style={[styles.input, styles.searchInput]} />
        {!!query && <IconButton icon="close-circle-outline" label="Clear search" onPress={() => setQuery('')} />}
      </View>
    <SectionTabs label="Library views" items={views.map(entry => entry.label)}
      selected={views.find(entry => entry.id === view)?.label}
      onChange={label => selectView(views.find(entry => entry.label === label).id)}/>
      {(view === 'all' || !!collection) && <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.wrapHorizontal}>
        {library.collections.map(entry => <Button key={entry.id} label={entry.label} icon={entry.icon} selected={view === entry.id}
          onPress={() => selectView(view === entry.id ? 'all' : entry.id)} />)}
      </ScrollView>}
      {!!collection && <Text style={styles.meta}>{collection.description}</Text>}
      <View style={styles.wrap}>
        {[['muscle', 'Muscle'], ['equipment', 'Equipment'], ['level', 'Difficulty']]
          .map(([key, label]) => <Button key={key} label={filters[key] || label} icon={expandedFilter === key ? 'chevron-up' : 'chevron-down'}
            selected={!!filters[key] || expandedFilter === key} onPress={() => setExpandedFilter(current => current === key ? '' : key)} />)}
      </View>
      {!!expandedFilter && <Fade style={styles.filterPanel}>
        <View style={styles.wrap}>
          {['', ...(expandedFilter === 'muscle' ? library.muscles : expandedFilter === 'equipment' ? library.equipment : library.levels)].map(value =>
            <Button key={value || 'any'} label={value || 'Any'} selected={filters[expandedFilter] === value} onPress={() => {
              setFilters(current => ({ ...current, [expandedFilter]: value }));
              setExpandedFilter('');
            }} />)}
        </View>
      </Fade>}
      <View style={styles.resultRow}>
        <Text accessibilityLiveRegion="polite" style={styles.meta}>{results.length} {results.length === 1 ? 'exercise' : 'exercises'}</Text>
        {filtersInUse && <Button label="Clear filters" onPress={() => { setFilters(library.emptyFilters); setExpandedFilter(''); }} />}
      </View>
    </View>}
    ListEmptyComponent={<View style={styles.panel}>
      <Text style={styles.heading}>{view === 'saved' && !saved.length ? 'No favourites yet' : view === 'recent' && !recent.length ? 'No recent exercises' : 'No matches'}</Text>
      <Text style={styles.meta}>{view === 'saved' && !saved.length ? 'Use the bookmark on an exercise to save it here.' :
        view === 'recent' && !recent.length ? 'Open an exercise and it will appear here.' : 'Try a different search or clear the filters.'}</Text>
      <Button label="Browse all exercises" onPress={clear} />
    </View>}
  />;
}

function Steps({ title, steps }) {
  const styles = useExerciseStyles();

  return <View style={styles.panel}><Text style={styles.heading}>{title}</Text>
    {steps.map((step, index) => <View style={styles.step} key={step}>
      <Text style={styles.stepNumber}>{index + 1}</Text><Text style={[styles.body, styles.flex]}>{step}</Text>
    </View>)}
  </View>;
}

function AddToWorkout({ user, onAdd }) {
  const styles = useExerciseStyles();

  const [expanded, setExpanded] = useState(false);
  if (user.active) return <Button label="Add to active workout" icon="add" emphasis onPress={() => onAdd(null)} />;
  return <>
    <Button label={expanded ? 'Hide workout options' : 'Add to workout'} icon={expanded ? 'chevron-up' : 'add'} emphasis onPress={() => setExpanded(value => !value)} />
    {expanded && <Fade style={styles.panel}>
      <Text style={styles.heading}>Choose a workout</Text>
      <Button label="Start a workout with this exercise" onPress={() => onAdd(null)} />
      {user.plan.map(routine => <Button key={routine.id} label={`Add to ${routine.name}`} onPress={() => onAdd(routine.id)} />)}
    </Fade>}
  </>;
}

function Detail({ exercise, user, onOpen, onFavourite, onSaveNote, onAdd, onSelect, actionLabel }) {
  const styles = useExerciseStyles(); const colors = exerciseColors(useTheme().colors);

  const persisted = user.exerciseNotes?.[exercise.id] || '';
  const [note, setNote] = useState(persisted);
  const [savedNote, setSavedNote] = useState(false);
  const saved = user.saved?.includes(exercise.id) || false;
  const previous = useMemo(() => engine.prior(user, exercise.id), [user.history, exercise.id]);
  const currentEntry = user.active?.entries.find(entry => entry.id === exercise.id && entry.pain) ||
    user.active?.entries.find(entry => entry.id === exercise.id);
  const guidance = workout.progression(user, currentEntry || { id: exercise.id, target: engine.prescribe(exercise.id, user.profile).reps }, Date.now());
  const variants = [['Easier', exercise.easier], ['Harder', exercise.harder], ['Alternative', exercise.alt]];
  const showsLoad = engine.usesExternalLoad(exercise);
  return <ScrollView style={styles.flex} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={styles.detail}>
    <Fade style={styles.stack}>
      <View style={styles.cardBody}>
        <View style={styles.flex}>
          <Text style={styles.kicker}>{exercise.category.toUpperCase()} · {exercise.level.toUpperCase()}</Text>
          <Text accessibilityRole="header" style={styles.title}>{exercise.name}</Text>
          <Text style={styles.meta}>{exercise.equipment} · {exercise.pattern}</Text>
        </View>
        <IconButton icon={saved ? 'bookmark' : 'bookmark-outline'} selected={saved} label={saved ? 'Remove favourite' : 'Favourite exercise'}
          onPress={() => onFavourite(exercise.id)} />
      </View>
      <StudioEntry exercise={exercise} showUnavailable />
      {onSelect ? <Button label={actionLabel} icon={actionLabel === 'Replace exercise' ? 'swap-horizontal' : 'add'} emphasis onPress={() => onSelect(exercise.id)} />
        : <AddToWorkout user={user} onAdd={routineId => onAdd(exercise.id, routineId)} />}
      <Steps title="Equipment and setup" steps={exercise.setup} />
      <Steps title="How to move" steps={exercise.execution} />
      <View style={styles.panel}>
        <Text style={styles.heading}>Breathing</Text><Text style={styles.body}>{exercise.breathing}</Text>
        <Text style={styles.heading}>Common mistakes</Text><Text style={styles.body}>{exercise.mistake}</Text>
        <Text style={styles.heading}>Safety</Text><Text style={styles.body}>{exercise.safety}</Text>
        <Text style={styles.meta}>Stop if you feel sharp pain, dizziness or unusual symptoms. Ask gym staff to show you unfamiliar equipment.</Text>
      </View>
      <View style={styles.panel}><Text style={styles.heading}>Muscles worked</Text>
        <MuscleDiagram primary={exercise.primary} secondary={exercise.secondary} />
      </View>
      <View style={styles.panel}><Text style={styles.heading}>Variations and alternatives</Text>
        {variants.map(([label, id]) => {
          const next = engine.exercise(id);
          return next ? <Button key={label} label={`${label} · ${next.name}`} icon="arrow-forward-outline" onPress={() => onOpen(id)} /> : null;
        })}
      </View>
      <View style={styles.panel}>
        <Text style={styles.heading}>Previous personal performance</Text>
        {previous.length ? previous.map((set, index) => <Text style={styles.body} key={set.id}>
          {index + 1}. {showsLoad && set.weight !== '' ? `${set.weight} kg${exercise.id === 'pullup' ? ' assistance' : ''} × ` : ''}{set.reps} {exercise.kind} · {set.type}
          {set.rir !== '' && set.rir != null ? ` · RIR ${set.rir}` : ''}
        </Text>) : <Text style={styles.meta}>Complete and save a workout with this exercise to see your last sets.</Text>}
        <Text style={styles.meta}>{guidance.message}</Text>
      </View>
      <View style={styles.panel}>
        <Text style={styles.heading}>Personal notes</Text>
        <TextInput accessibilityLabel="Personal exercise notes" maxLength={1500} multiline value={note}
          placeholder="Save a setup cue or a reminder" placeholderTextColor={colors.muted}
          onChangeText={value => { setNote(value); setSavedNote(false); }} style={[styles.input, styles.note]} />
        <Button label="Save note" icon="checkmark-outline" onPress={() => {
          onSaveNote(exercise.id, note); setNote(note.trim()); setSavedNote(true); Keyboard.dismiss();
        }} />
        {savedNote && <Text accessibilityLiveRegion="polite" style={styles.meta}>{note ? 'Note saved on this profile.' : 'Note cleared from this profile.'}</Text>}
      </View>
    </Fade>
  </ScrollView>;
}

export function ExerciseHub({ route, user, onClose, onBack, onOpen, onFavourite, onSaveNote, onAdd, footer }) {
  const styles = useExerciseStyles();
  const [audit, setAudit] = useState(false);

  const exercise = engine.exercise(route.path.at(-1));
  const detailOpen = route.path.length > 0;
  const canGoBack = detailOpen && (route.fromLibrary || route.path.length > 1);
  return <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={canGoBack ? onBack : onClose}>
    <SafeAreaView style={styles.shell}>
      <View style={styles.header}>
        {canGoBack && <IconButton icon="arrow-back" label="Back" onPress={onBack} />}
        <Text accessibilityRole="header" style={[styles.heading, styles.flex]}>{detailOpen ? 'Exercise guide' : 'Exercise library'}</Text>
        <IconButton icon="close" label="Close exercise library" onPress={onClose} />
      </View>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {route.fromLibrary && <View style={detailOpen ? styles.hidden : styles.flex} accessibilityElementsHidden={detailOpen} importantForAccessibility={detailOpen ? 'no-hide-descendants' : 'auto'}>
          {__DEV__ && !route.onSelect && <Button label="Media audit" onPress={() => setAudit(true)}/>}
          <Library user={user} onOpen={onOpen} onFavourite={onFavourite} onSelect={route.onSelect} purpose={route.actionLabel} />
        </View>}
        {detailOpen && (exercise ? <Detail key={exercise.id} exercise={exercise} user={user} onOpen={onOpen} onFavourite={onFavourite}
          onSaveNote={onSaveNote} onAdd={onAdd} onSelect={route.onSelect} actionLabel={route.actionLabel} /> :
          <View style={styles.panel}><Text accessibilityRole="alert" style={styles.heading}>Exercise unavailable</Text>
            <Button label="Go back" onPress={canGoBack ? onBack : onClose} /></View>)}
      </KeyboardAvoidingView>
      {footer}
      {__DEV__ && audit && <DevelopmentMediaDashboard close={() => setAudit(false)} open={onOpen}/>}
    </SafeAreaView>
  </Modal>;
}

const useExerciseStyles = themedStyles(theme => {
  const colors = exerciseColors(theme);
  return StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.midnight },
  flex: { flex: 1, minWidth: 0 },
  hidden: { display: 'none' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingVertical: 4, borderBottomWidth: 1, borderColor: colors.divider },
  list: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32 },
  detail: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 20, paddingBottom: 32 },
  stack: { gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wrapHorizontal: { flexDirection: 'row', gap: 8, paddingRight: 8 },
  intro: { paddingVertical: 8, gap: 4 },
  title: { color: colors.text, fontSize: 28, fontWeight: '700', letterSpacing: -.6 },
  heading: { color: colors.text, fontSize: 18, fontWeight: '600' },
  kicker: { color: colors.secondary, fontSize: 11, fontWeight: '600', letterSpacing: 1.15 },
  body: { color: colors.text, fontSize: 15, lineHeight: 23 },
  meta: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  panel: { borderColor: colors.divider, borderTopWidth: 1, paddingVertical: 16, gap: 12 },
  search: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.field, borderColor: colors.outline, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, gap: 8 },
  input: { color: colors.text, fontSize: 15 },
  searchInput: { flex: 1, minWidth: 0, minHeight: 50 },
  note: { minHeight: 96, textAlignVertical: 'top', padding: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.outline, backgroundColor: colors.field },
  button: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: colors.border,
    borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: colors.panel, flexShrink: 1 },
  emphasis: { backgroundColor: colors.volt, borderColor: colors.volt },
  active: { backgroundColor: colors.selected, borderColor: colors.accent },
  buttonText: { color: colors.text, fontSize: 14, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  darkText: { color: colors.ink },
  iconButton: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.67 },
  resultRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 3 },
  filterPanel: { padding: 12, backgroundColor: colors.surface, borderRadius: 8 },
  cardRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: colors.divider },
  cardBody: { flex: 1, minWidth: 0, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  glyph: { width: 48, height: 44, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.interactive },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  stepNumber: { color: colors.volt, fontWeight: '800', minWidth: 23, lineHeight: 23 },
});
});
