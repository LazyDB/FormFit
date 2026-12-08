import React, { useState } from 'react';
import { Modal, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { BottomNavigation, FilterChip, FormInput, IconButton, NumericInput, PrimaryButton, Progress,
  SearchField, SecondaryButton, SegmentedControl, Tabs } from './controls';
import { CarbonScreen, Grid, Inline, Stack } from './layout';
import { BottomSheet, Dialog, ListRow, Metric, ScreenHeader, SectionHeader, Status } from './presentation';
import { CarbonProvider, CarbonText, Enter, space, useCarbon } from './theme';

const modes = [{ label: 'Dark', value: 'dark' }, { label: 'Light', value: 'light' }];
const tabs = [{ label: 'Overview', value: 'overview' }, { label: 'Workout log', value: 'log' },
  { label: 'Unavailable', value: 'disabled', disabled: true }];
const navItems = [{ label: 'Today', value: 'today', icon: 'home-outline' },
  { label: 'Train', value: 'train', icon: 'barbell-outline' },
  { label: 'Fuel', value: 'fuel', icon: 'restaurant-outline' },
  { label: 'Profile', compactLabel: 'Me', value: 'profile', icon: 'person-outline' }];

function ShowcaseContent({ onClose, setMode }) {
  const { color, mode, fontError } = useCarbon();
  const [tab, setTab] = useState('overview');
  const [destination, setDestination] = useState('today');
  const [selected, setSelected] = useState(true);
  const [favorite, setFavorite] = useState(false);
  const [search, setSearch] = useState('');
  const [load, setLoad] = useState('42.5');
  const [notes, setNotes] = useState('');
  const [overlay, setOverlay] = useState(null);
  const [message, setMessage] = useState('');
  const closeOverlay = () => setOverlay(null);
  return <>
    <StatusBar style={mode === 'dark' ? 'light' : 'dark'}/>
    <CarbonScreen header={<ScreenHeader title="Carbon" subtitle="Design system showcase" onBack={onClose}/>}
      navigation={<BottomNavigation items={navItems} value={destination} onChange={setDestination} label="Preview navigation"/>}>
      <Stack gap={space.wide}>
        <SegmentedControl items={modes} value={mode} onChange={setMode} label="Preview theme"/>
        <Enter>
          <Stack gap={space.sm}>
            <View style={{ width: 40, height: 4, backgroundColor: color.action }}/>
            <CarbonText variant="display" accessibilityRole="header">Training overview</CarbonText>
            <CarbonText tone="muted">Sample metrics for a training week.</CarbonText>
            {!!fontError && <CarbonText tone="error">Local font load failed. System fonts are in use.</CarbonText>}
          </Stack>
        </Enter>
        <Grid>
          <Metric label="Training volume" value="1,240" unit="kg" tone="training"/>
          <Metric label="Active time" value="48" unit="min" tone="activity"/>
          <Metric label="Recovery" value="82" unit="%" tone="recovery"/>
        </Grid>
        <Progress label="Weekly training target" value={0.64}/>
      </Stack>

      <Stack gap={space.lg}>
        <SectionHeader title="Actions"/>
        <Grid maximum={2}>
          <PrimaryButton label="Preview training sheet" icon="arrow-forward-outline" onPress={() => setOverlay('sheet')}/>
          <SecondaryButton label="Preview confirmation" onPress={() => setOverlay('dialog')}/>
          <PrimaryButton label="Saving workout" loading/>
          <SecondaryButton label="Unavailable action" disabled/>
        </Grid>
        <Inline>
          <IconButton label={favorite ? 'Remove favourite' : 'Add favourite'} icon={favorite ? 'heart' : 'heart-outline'}
            selected={favorite} onPress={() => setFavorite(value => !value)}/>
          <IconButton label="Unavailable navigation" icon="arrow-forward-outline" disabled/>
          <FilterChip label="Dumbbells" selected={selected} onPress={() => setSelected(value => !value)}/>
          <FilterChip label="Cables" selected={!selected} onPress={() => setSelected(value => !value)}/>
          <FilterChip label="Bands" disabled/>
        </Inline>
        <CarbonText accessibilityLiveRegion="polite" tone="muted">{message || 'Preview actions use sample data.'}</CarbonText>
      </Stack>

      <Stack gap={space.lg}>
        <SectionHeader title="Navigation and rows"/>
        <Tabs items={tabs} value={tab} onChange={setTab} label="Workout preview"/>
        <ListRow title={tab === 'overview' ? 'Upper body strength' : 'Previous training session'}
          detail="Four movements · 48 minutes" icon="barbell-outline" onPress={() => setOverlay('sheet')}/>
        <ListRow title="Recovery session" detail="Selected training plan" icon="moon-outline" selected onPress={() => setOverlay('sheet')}/>
        <ListRow title="Archived session" detail="Read-only preview" icon="archive-outline" disabled onPress={() => {}}/>
      </Stack>

      <Stack gap={space.lg}>
        <SectionHeader title="Inputs"/>
        <SearchField label="Find an exercise" placeholder="Search names or equipment" value={search} onChangeText={setSearch} onClear={() => setSearch('')}/>
        <Grid maximum={2}>
          <NumericInput label="Load in kilograms" value={load} onChangeText={setLoad} hint="Use a decimal for fractional plates."/>
          <NumericInput label="Rest time in seconds" value="-1" error="Enter zero or a positive number."/>
        </Grid>
        <FormInput label="Session notes" value={notes} onChangeText={setNotes} multiline placeholder="How did the working sets feel?"/>
        <FormInput label="Archived note" value="This note cannot be edited." disabled/>
      </Stack>

      <Stack gap={space.lg}>
        <SectionHeader title="Feedback"/>
        <Status kind="loading" title="Loading workout history" detail="Recent sessions will appear here."/>
        <Status kind="empty" title="No matching exercises" detail="Try changing the equipment filter." action="Clear filters"
          onAction={() => { setSelected(false); setSearch(''); setMessage('Sample search and filters cleared.'); }}/>
        <Status kind="error" title="Workout history could not load" detail="Your existing entries are still available locally."
          action="Preview retry" onAction={() => setOverlay('dialog')}/>
      </Stack>

      <Stack gap={space.lg}>
        <SectionHeader title="Narrow layout and larger text" description="A 240 dp preview with enlarged type. Android system font scaling also applies."/>
        <Stack style={{ width: '100%', maxWidth: 240, padding: space.md, backgroundColor: color.surface }}>
          <CarbonText variant="section" style={{ fontSize: 34 }}>Single-leg strength and stability</CarbonText>
          <CarbonText style={{ fontSize: 22 }} tone="muted">Long labels wrap while their controls remain in the normal layout flow.</CarbonText>
          <SecondaryButton label="Review all previous training sessions" onPress={() => setOverlay('sheet')}/>
        </Stack>
      </Stack>
    </CarbonScreen>
    <BottomSheet visible={overlay === 'sheet'} onClose={closeOverlay} title="Training session">
      <Stack>
        <CarbonText>Review a sample session and try the keyboard inside the sheet.</CarbonText>
        <FormInput label="Preview note" value={notes} onChangeText={setNotes} multiline/>
      </Stack>
    </BottomSheet>
    <Dialog visible={overlay === 'dialog'} onClose={closeOverlay} title="Confirm preview"
      detail="Confirm to test the dialog action. This sample stays in the showcase." confirmLabel="Confirm"
      onConfirm={() => { closeOverlay(); setMessage('Confirmation received.'); }}/>
  </>;
}

export function CarbonShowcase({ onClose }) {
  const [mode, setMode] = useState('dark');
  return <Modal visible onRequestClose={onClose} presentationStyle="fullScreen">
    <CarbonProvider mode={mode}><ShowcaseContent setMode={setMode} onClose={onClose}/></CarbonProvider>
  </Modal>;
}
