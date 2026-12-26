import React, { useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import { TextInput } from '../design/Text';
import { Action, Caption, Panel } from '../health/Dashboard';
const { categories, settings } = require('./rules');

const weekdays = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const clock = value => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
function TimeField({ label, value, change }) {
  const [draft, setDraft] = useState(clock(value));
  return <View style={{ flex: 1, gap: 4 }}>
    <Caption>{label}</Caption>
    <TextInput accessibilityLabel={label} value={draft} onChangeText={setDraft} maxLength={5}
      placeholder="HH:MM" placeholderTextColor="#A5B2C9"
      onEndEditing={() => {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft)) {
          setDraft(clock(value));
          Alert.alert('Use 24-hour time', 'Enter hours and minutes, for example 18:30.');
          return;
        }
        const [hour, minute] = draft.split(':').map(Number);
        change(hour * 60 + minute);
      }} style={{ color: '#F5F7FC', backgroundColor: '#233247', borderRadius: 10, padding: 10 }} />
  </View>;
}

export function ReminderControl({ user, update, automation }) {
  const [selected, select] = useState('workout');
  const prefs = settings(user);
  const entry = prefs.categories[selected] || {};
  const [, , time, weekday] = categories[selected];
  const days = entry.days || (weekday == null ? [0,1,2,3,4,5,6] : [weekday]);
  const set = (key, value) => update(person => ({ ...person, reminders: { ...person.reminders, [key]: value } }));
  const edit = patch => update(person => ({ ...person, reminders: { ...person.reminders, categories: {
    ...person.reminders?.categories, [selected]: { ...person.reminders?.categories?.[selected], ...patch },
  } } }));
  return <>
    <Panel title="Reminder control centre">
      <Caption>Optional local alerts help you remember your plans. Athlune schedules the next seven days when you open the app or change a preference.</Caption>
      <Caption>{({ enabled: 'Android notifications allowed.', permission: 'Android notification permission is needed.',
        unavailable: 'Local reminders are unavailable here.', error: 'Scheduling could not finish. Retry or review Android settings.',
        checking: 'Checking notification availability…' })[automation.status]}</Caption>
      <Action label="Allow local notifications" onPress={automation.enable} disabled={automation.status === 'unavailable' || automation.status === 'enabled'} />
      <Action label="Review Android app settings" onPress={() => Linking.openSettings().catch(automation.refresh)} />
      <Action label="Refresh scheduled reminders" onPress={automation.refresh} />
      <Action label={prefs.previews ? 'Use generic previews' : 'Show category names in previews'} selected={!!prefs.previews} onPress={() => set('previews', !prefs.previews)} />
      <Action label={prefs.vacation ? 'End vacation mode' : 'Enable vacation mode'} selected={!!prefs.vacation} onPress={() => set('vacation', !prefs.vacation)} />
      <Action label={prefs.pausedUntil > Date.now() ? 'Resume reminders' : 'Pause reminders for 24 hours'} onPress={() =>
        set('pausedUntil', prefs.pausedUntil > Date.now() ? 0 : Date.now() + 86400000)} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TimeField label="Quiet hours start" value={prefs.quietStart} change={value => set('quietStart', value)} />
        <TimeField label="Quiet hours end" value={prefs.quietEnd} change={value => set('quietEnd', value)} />
      </View>
      <Caption>Quiet hours use your phone’s local time. Matching start and end times turn quiet hours off.</Caption>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{[1,2,3,4].map(limit =>
        <Action key={limit} label={`${limit} per day`} selected={prefs.limit === limit} onPress={() => set('limit', limit)} />)}</View>
    </Panel>
    <Panel title="Reminder categories">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{Object.entries(categories).map(([kind, [label]]) =>
        <Action key={kind} label={prefs.categories[kind]?.enabled ? `${label} · on` : label} selected={selected === kind} onPress={() => select(kind)} />)}</View>
      <Action label={entry.enabled ? 'Turn this reminder off' : 'Turn this reminder on'} selected={!!entry.enabled} onPress={() => edit({ enabled: !entry.enabled })} />
      <TimeField key={selected} label="Reminder time" value={entry.time ?? time} change={value => edit({ time: value })} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{[0,15,30,60].map(offset =>
        <Action key={offset} label={offset ? `${offset} min before` : 'At reminder time'} selected={(entry.offset || 0) === offset}
          onPress={() => edit({ offset })} />)}</View>
      {selected === 'workout' ? <Action label="Remind me about overdue planned workouts" selected={!!prefs.missed}
        onPress={() => set('missed', !prefs.missed)} /> :
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{weekdays.map((day, index) =>
          <Action key={day} label={day} selected={days.includes(index)} onPress={() =>
            edit({ days: days.includes(index) ? days.filter(value => value !== index) : [...days, index] })} />)}</View>}
    </Panel>
    <Panel title="Workout rest timer">
      <Action label="Rest completion notification" selected={!!prefs.rest} onPress={() => set('rest', !prefs.rest)} />
      <Action label="Rest notification sound" selected={!!prefs.restSound} onPress={() => set('restSound', !prefs.restSound)} />
      <Caption>Rest timer alerts are separate from recurring reminders. Android may delay alerts when the app is suspended or battery restrictions apply.</Caption>
    </Panel>
  </>;
}
