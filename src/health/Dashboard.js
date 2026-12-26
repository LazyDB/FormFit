import { themedStyles, useTheme } from '../design/theme';
import React, { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, TurboModuleRegistry, View } from 'react-native';
import { Text, TextInput } from '../design/Text';
import { SectionTabs } from '../design/apex';
import Svg, { Circle } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
const E = require('../engine');
const { messages, samsung } = require('./provider');
const { report, metricList, environments } = require('./diagnostics');
const { metrics, daysEnding, recordsFor, stepReading, dailyHeartRate, bedtimeSpread } = require('./model');

const descriptions = {
  checking: 'Checking Health Connect…', available: 'Health Connect is ready to read. Check the sync result below for data availability.',
  permission: 'Choose which measurements to share or review your Android permissions.',
  unavailable: 'Health Connect needs a supported Android device and a Athlune development or standalone build. Manual logs are available below.',
  update: 'Install or update Health Connect on Android and retry.',
  error: 'Health Connect could not be accessed. Review permissions and retry.',
};
const units = { SleepSession: 'h', Weight: 'kg', HeartRate: 'bpm', RestingHeartRate: 'bpm',
  ActiveCaloriesBurned: 'kcal estimated', Hydration: 'ml', ExerciseSession: 'min' };
const stages = ['Unknown', 'Awake', 'Asleep', 'Out of bed', 'Light', 'Deep', 'REM'];
const format = value => Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 1 }) : 'Unavailable';

export function Action({ label, onPress, selected, disabled }) {
  const styles = useLocalStyles();

  return <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled}
    onPress={() => { Haptics.selectionAsync().catch(() => {}); onPress(); }}
    style={({ pressed }) => [styles.button, selected && styles.selected, (pressed || disabled) && styles.faded]}>
    <Text style={[styles.text, selected && styles.selectedText]}>{label}</Text>
  </Pressable>;
}

export function Panel({ title, children, featured = false }) {
  const styles = useLocalStyles();

  return <View style={featured ? styles.feature : styles.panel}><Text accessibilityRole="header" style={styles.heading}>{title}</Text>{children}</View>;
}

export function Caption({ children }) {
  const styles = useLocalStyles();

  return <Text style={styles.caption}>{children}</Text>;
}

function Diagnostics({ service, health, sources }) {
  const { diagnostics, busy } = service;
  const { inspection, probes, requestResult, actual, failure } = diagnostics;
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const native = inspection?.native;
  const status = { 1: 'unavailable', 2: 'provider update required', 3: 'available' }[inspection?.sdk];
  const sourceList = [...new Set([...sources, ...Object.values(probes || {}).flatMap(item => item.sources || [])])];
  function copy() {
    const clipboard = TurboModuleRegistry.get('Clipboard');
    if (!clipboard?.setString) return Alert.alert('Clipboard unavailable', 'Copy the report from a Athlune Android build.');
    clipboard.setString(report(diagnostics, health, service.environment, service.runtime));
    setCopied(true);
  }
  return <Panel title="Health Connect Diagnostics">
    <Caption>Environment · {environments[service.environment]}</Caption>
    {service.environment === 'expo-go' && <Caption>Health Connect requires a custom Android development build. Open Athlune Dev to run these checks. Manual tracking is available in Expo Go.</Caption>}
    <Action label={expanded ? 'Hide diagnostics' : 'Show diagnostics'} onPress={() => setExpanded(!expanded)} />
    {expanded && <>
      <Caption>Health Connect library · {service.runtime.libraryVersion}</Caption>
      <Caption>Android · {service.runtime.androidVersion ?? 'unavailable'}{inspection?.androidApi ? ` · API ${inspection.androidApi}` : ''}</Caption>
      <Caption>Application package · {service.runtime.packageName ?? 'unavailable'}</Caption>
      <Caption>Native module {native == null ? 'unchecked' : native ? 'available' : 'missing'}</Caption>
      <Caption>Health Connect SDK {status ? `${inspection.sdk} · ${status}` : inspection?.sdk ?? 'unchecked'}</Caption>
      <Caption>Initialization {inspection?.initialized == null ? 'unchecked' : inspection.initialized ? 'succeeded' : 'failed'}</Caption>
      <Caption>Enabled for this profile · {metricList(health?.enabled)}</Caption>
      <Caption>Last Android request · {diagnostics.requested?.length ? diagnostics.requested.map(type => `read ${type}`).join(', ') : 'None needed or sent'}</Caption>
      <Caption>Last permission refresh · {actual?.at ? new Date(actual.at).toLocaleString() : 'Not checked'}</Caption>
      <Caption>Actual Android grants · {actual ? actual.raw.map(item => `${item.accessType} ${item.recordType}`).join(', ') || 'None' : 'Unchecked'}</Caption>
      <Caption>Steps permission validation · {actual ? actual.granted.includes('Steps') ? 'Read granted' : 'Read denied' : 'Unchecked'}</Caption>
      <Caption>Android-granted read permissions · {diagnostics.granted == null ? 'Unchecked' : metricList(diagnostics.granted)}</Caption>
      <Caption>Last permission request · {requestResult?.state || 'none this session'}{requestResult ? ` · returned ${metricList(requestResult.granted)}` : ''}</Caption>
      <Caption>Last successful sync with data · {health?.lastDataSync ? new Date(health.lastDataSync).toLocaleString() : 'none verified'}</Caption>
      {!!health?.lastRead && <Caption>Last sync checked {health.lastRead.days} metric-day windows. {health.lastRead.dataDays} contained data.</Caption>}
      <Caption>Available source applications · {sourceList.map(source => source === samsung ? 'Samsung Health' : source).join(', ') || 'none observed'}</Caption>
      <Caption>Last sync error · {messages[diagnostics.error] || Object.entries(health?.syncErrors || {}).map(([type, code]) => `${type}: ${messages[code]}`).join(' ') || 'none reported'}</Caption>
      {failure && <Caption>Error {failure.code} · {failure.message}</Caption>}
      <Caption>Test Steps checks only today’s Android-priority aggregate. If needed, it requests Steps read access. The source and Sleep probes check seven days.</Caption>
      {['Steps', 'steps-sources', 'SleepSession'].map(type => {
        const probe = probes?.[type];
        return <View key={type}>
          <Action label={type === 'Steps' ? 'Test Steps API' : type === 'steps-sources' ? 'Check Steps sources' : 'Test Sleep API'} disabled={busy || !health || inspection?.status !== 'available'} onPress={() => service.probe(type)} />
          {probe && <Caption>{probe.records == null ? '' : `${probe.records}${probe.truncated ? '+' : ''} records retrieved. `}
            {probe.result === 'data' ? type === 'Steps' ? 'Steps API succeeded and returned data.' : 'Samsung Health records found.' : messages[probe.result]}
            {probe.failure ? ` Error ${probe.failure.code} · ${probe.failure.message}` : ''}
            {probe.aggregate === true ? ' Steps aggregate call completed.' : probe.aggregate === false ? ' Android returned no Steps aggregate.' : ''}
            {probe.filteredEmpty ? ' The preferred source returned no totals. Android priority has data.' : ''}</Caption>}
        </View>;
      })}
      <Action label="Open Health Connect settings" disabled={inspection?.sdk !== 3} onPress={service.settings} />
      <Action label={copied ? 'Copy Diagnostics again' : 'Copy Diagnostics'} onPress={copy} />
    </>}
  </Panel>;
}

export function HealthDashboard({ user, health, linkedElsewhere, service, date, update, connect, commit, onRecovery, onRetry }) {
  const styles = useLocalStyles();
  const { colors } = useTheme();

  const [selection, select] = useState(health?.enabled || []);
  useEffect(() => { select(health?.enabled || []); }, [health?.enabled]);
  const [hourly, setHourly] = useState(null);
  const [trend, setTrend] = useState('steps');
  const [range, setRange] = useState(7);
  const [metric, setMetric] = useState('SleepSession');
  const [focused, focus] = useState(null);
  const goal = user.healthPrefs?.goal || 6000;
  const [manualSteps, setManualSteps] = useState(String(user.days?.[date]?.stepsLogged ? user.days[date].steps : user.days?.[date]?.steps || ''));
  const [goalDraft, setGoalDraft] = useState(String(goal));
  const reading = stepReading(user, health, date);
  const buckets = health?.buckets;
  const distance = buckets?.Distance?.[date]?.value;
  const history = recordsFor(health, metric);
  const sources = new Set();
  for (const type of Object.keys(metrics)) {
    for (const bucket of Object.values(buckets?.[type] || {})) {
      for (const source of bucket.origins || (Array.isArray(bucket) ? bucket.map(record => record.source) : [])) sources.add(source);
    }
  }
  const chartDays = daysEnding(new Date(date + 'T12:00'), range);
  const focusedDistance = !focused ? null : buckets?.Distance?.[focused]?.value;
  const maxDistance = Math.max(1000, ...chartDays.map(day => buckets?.Distance?.[day.date]?.value || 0));
  const ratio = Math.min(1, (reading.value ?? 0) / goal);
  const sleeps = recordsFor(health, 'SleepSession');
  const latestSleep = sleeps.find(record => record.date === date);
  const sleepConsistency = bedtimeSpread(sleeps);
  const heartRecords = metric === 'HeartRate' ? history : metric === 'ExerciseSession' ? recordsFor(health, 'HeartRate') : [];
  const dailyHeart = metric === 'HeartRate' ? dailyHeartRate(heartRecords, date) : null;
  const stepOrigins = [...new Set([...(health?.stepSources || []), ...Object.values(buckets?.Steps || {}).flatMap(bucket => bucket.origins)])];
  const currentHourly = hourly?.date === date && hourly?.epoch === health?.epoch && health?.granted.includes('Steps') ? hourly : null;
  async function readHours() {
    try {
      const records = await service.hourly(daysEnding(new Date(date + 'T12:00'), 1)[0], health.stepOrigin);
      setHourly({ date, epoch: health.epoch, records });
    } catch {
      setHourly({ date, epoch: health.epoch, records: null });
    }
  }
  function confirm(title, message, change) {
    Alert.alert(title, message, [{ text: 'Cancel' }, { text: 'Continue', style: 'destructive', onPress: () => commit(health.epoch, change) }]);
  }
  return <>
    <Panel title="Daily movement" featured>
      <View style={styles.summary}>
      <View accessible accessibilityLabel={`${format(reading.value)} steps. Goal ${goal}. ${reading.source}`} style={styles.ring}>
        <Svg width={112} height={112} viewBox="0 0 112 112">
          <Circle cx={56} cy={56} r={47} fill="none" stroke={colors.outline} strokeOpacity={.6} strokeWidth={6} />
          {ratio > 0 && <Circle cx={56} cy={56} r={47} fill="none" stroke={colors.health} strokeWidth={6}
            strokeDasharray={[295.31 * ratio, 295.31]} transform="rotate(-90 56 56)" strokeLinecap="round" />}
        </Svg>
        <Text style={styles.ringText}>{reading.value == null ? '—' : format(reading.value)}</Text>
      </View>
      <View style={styles.summaryDetails}>
        <Caption>{date}</Caption>
        <Text style={styles.text}>{reading.source}</Text>
        <Caption>Goal {format(goal)} steps</Caption>
        <Caption>Recorded distance {distance == null ? 'unavailable' : `${format(distance / 1000)} km`}</Caption>
      </View>
      </View>
      <Caption>Sleep session {latestSleep ? `${format(latestSleep.value)} h · ${latestSleep.source}` : 'unavailable'}. Manual sleep {user.days?.[date]?.sleep ? `${user.days[date].sleep} h` : 'unavailable'}.</Caption>
      {health?.granted.includes('Steps') && <Action label="Load hourly step counts" disabled={service.busy} onPress={readHours} />}
      {currentHourly && (currentHourly.records?.length ? <>
        <Caption>Hourly steps · select an hour</Caption>
        <View style={styles.chart}>{currentHourly.records.map(record => {
          const label = new Date(record.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
          return <Pressable key={record.start} accessibilityRole="button" accessibilityLabel={`${label} · ${format(record.value)} steps`}
            onPress={() => setHourly(value => ({ ...value, selected: `${label} · ${format(record.value)} steps` }))} style={styles.barHit}>
            <View style={[styles.bar, { height: Math.max(2, 62 * (record.value || 0) / Math.max(1, ...currentHourly.records.map(item => item.value || 0))), backgroundColor: colors.cyan }]} />
          </Pressable>;
        })}</View>
        {currentHourly.selected && <Caption>{currentHourly.selected}</Caption>}
      </> : <Caption>Hourly records unavailable.</Caption>)}
      <TextInput accessibilityLabel="Manual step count" value={manualSteps} onChangeText={setManualSteps}
        keyboardType="number-pad" maxLength={6} placeholder="Manual steps" placeholderTextColor={colors.secondary} style={styles.buttonInput} />
      <Action label="Save manual steps" onPress={() => {
        if (manualSteps && !/^\d{1,6}$/.test(manualSteps) || Number(manualSteps) > 100000) return Alert.alert('Check steps', 'Enter a step count between 0 and 100,000.');
        update(person => ({ ...person, days: { ...person.days, [date]: { ...E.getDay(person, date),
          steps: Number(manualSteps), stepsLogged: manualSteps !== '' } } }));
      }} />
      <Action label="Compare with manual recovery check-in" onPress={onRecovery} />
    </Panel>
    <Panel title="Movement trends">
      <SectionTabs label="Movement metric" items={['Steps','Distance']} selected={trend === 'steps' ? 'Steps' : 'Distance'}
        onChange={option => setTrend(option.toLowerCase())}/>
      <View style={styles.row}>{[1, 7, 30].map(days => <Action key={days} label={days === 1 ? 'Daily' : days === 7 ? 'Weekly' : 'Monthly'} selected={range === days}
        onPress={() => { setRange(days); focus(null); }} />)}</View>
      <View style={styles.chart}>{chartDays.map(day => {
        const value = trend === 'steps' ? stepReading(user, health, day.date).value : buckets?.Distance?.[day.date]?.value;
        const valueLabel = trend === 'steps' ? format(value) + ' steps' : value == null ? 'Distance unavailable' : format(value / 1000) + ' km';
        return <Pressable key={day.date} accessibilityRole="button" accessibilityLabel={`${day.date}, ${valueLabel}`}
          onPress={() => focus(day.date)} style={styles.barHit}>
          <View style={[styles.bar, { height: value == null ? 2 : Math.max(3, Math.min(62, 62 * value / (trend === 'steps' ? goal : maxDistance))),
            backgroundColor: focused === day.date ? colors.lime : value == null ? colors.line : colors.cyan }]} />
        </Pressable>;
      })}</View>
      {focused && <Caption>{focused} · {format(stepReading(user, health, focused).value)} steps · {focusedDistance == null ? 'Distance unavailable' : `${format(focusedDistance / 1000)} km`}</Caption>}
      <Caption>Tap a day to review its count and recorded distance. Imported history covers up to 14 days.</Caption>
      <TextInput accessibilityLabel="Personal step goal" value={goalDraft} onChangeText={setGoalDraft}
        keyboardType="number-pad" maxLength={5} style={styles.buttonInput} />
      <Action label="Save personal step goal" onPress={() => {
        const value = Number(goalDraft);
        if (!Number.isInteger(value) || value < 100 || value > 20000) return Alert.alert('Check step goal', 'Enter a personal goal between 100 and 20,000 steps.');
        update(person => ({ ...person, healthPrefs: { ...person.healthPrefs, goal: value } }));
      }} />
      <View style={styles.row}>{['automatic', 'manual'].map(choice => <Action key={choice} label={choice === 'manual' ? 'Manual steps only' : 'Prefer Health Connect'}
        selected={(user.healthPrefs?.steps || 'automatic') === choice}
        onPress={() => update(person => ({ ...person, healthPrefs: { ...person.healthPrefs, steps: choice } }))} />)}</View>
    </Panel>
    <Panel title="Connection and privacy">
      <Caption>{linkedElsewhere ? 'Another local profile is linked. Switch to that profile to manage the connection.' : messages[service.diagnostics.error] || messages[service.status] || descriptions[service.status]}</Caption>
      <Caption>{health?.lastSync ? `Last completed read ${new Date(health.lastSync).toLocaleString()}` : 'No completed read yet.'}</Caption>
      {!health && !linkedElsewhere && service.status === 'available' && <Action label="Link this profile" onPress={() =>
        Alert.alert('Link Health Connect?', 'The Android device owner should link their own profile. Selected readings are cached on this device. Anyone who can unlock this device and switch to this profile can view them.',
          [{ text: 'Cancel' }, { text: 'Link', onPress: connect }])} />}
      {service.status === 'update' && <Action label="Open Google Play" onPress={() => Linking.openURL('https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata').catch(onRetry)} />}
      {!linkedElsewhere && <Action label={service.busy ? 'Checking…' : 'Check connection'} disabled={service.busy} onPress={onRetry} />}
      {health && <>
        <Caption>Select individual measurements to request. Use Android settings to remove access.</Caption>
        <View style={styles.row}>{Object.entries(metrics).map(([type, label]) => <Action key={type}
          label={service.diagnostics.granted?.includes(type) ? `${label} · Android allowed` : label} selected={selection.includes(type)}
          onPress={() => select(items => items.includes(type) ? items.filter(item => item !== type) : [...items, type])} />)}</View>
        {service.diagnostics.granted?.includes('Steps') && !health.enabled?.includes('Steps') &&
          <Action label="Use Android-granted Steps for this profile" disabled={service.busy} onPress={service.enableSteps} />}
        <Action label="Apply measurement choices" disabled={service.busy || service.diagnostics.inspection?.status !== 'available'}
          onPress={() => service.refresh({ selection })} />
        {!!stepOrigins.length && <View style={styles.row}>{['', ...stepOrigins].map(origin => <Action key={origin || 'platform'}
          label={origin === samsung ? 'Samsung Health' : origin || 'Android source priority'} selected={(health.stepOrigin || '') === origin}
          onPress={() => commit(health.epoch, state => ({ ...state, stepSources: stepOrigins, stepOrigin: origin,
            epoch: Math.max(Date.now(), state.epoch + 1), lastSync: null, buckets: { ...state.buckets, Steps: {} } }))} />)}</View>}
        <Action label="Review Android permissions" onPress={service.settings} />
        <Action label={service.busy ? 'Syncing…' : 'Sync and refresh history'} disabled={service.busy} onPress={() => service.refresh({ full: true })} />
        {Object.entries(health.syncErrors || {}).map(([type, code]) => <Caption key={type}>{metrics[type]} · {messages[code]}</Caption>)}
        {buckets?.Steps?.[date]?.fallback && <Caption>The preferred source had no total for this day. Showing Android’s priority aggregate.</Caption>}
        {health.lastRead?.dataDays === 0 && <Caption>No data was returned in the last sync. For Samsung Health, allow write access in Health Connect and reopen Samsung Health.</Caption>}
        <Action label={health.auto ? 'Pause automatic sync' : 'Enable automatic sync'} selected={health.auto}
          onPress={() => commit(health.epoch, state => ({ ...state, epoch: Math.max(Date.now(), state.epoch + 1), auto: !state.auto }))} />
        {user.adventure?.settings.enabled && <Action label={user.healthPrefs?.rewardsSince ? 'Disable movement goal XP' : 'Allow movement goal XP'}
          selected={!!user.healthPrefs?.rewardsSince} onPress={() => update(person => ({ ...person,
            healthPrefs: { ...person.healthPrefs, rewardsSince: person.healthPrefs?.rewardsSince ? null : Date.now() } }))} />}
        <Action label="Clear imported data" onPress={() => confirm('Clear imported health data?', 'This clears Athlune’s cache and pauses automatic import. Original Health Connect records stay in Android.',
          state => ({ ...state, epoch: Math.max(Date.now(), state.epoch + 1), auto: false, buckets: {}, granted: [], stepSources: [], stepOrigin: '', failed: [], syncErrors: {}, lastRead: null, lastSync: null, lastDataSync: null }))} />
        <Action label="Disconnect and clear cache" onPress={() => confirm('Disconnect Health Connect?', 'Athlune will stop importing and clear its cache. Manage existing OS permissions in Android settings.', () => null)} />
      </>}
    </Panel>
    <Diagnostics service={service} health={health} sources={sources} />
    <Panel title="Imported activity and measurements">
      <Caption>{sources.size ? `Source apps · ${[...sources].sort().join(', ')}` : 'No contributing source apps yet.'}</Caption>
      <View style={styles.row}>{Object.keys(units).map(type => <Action key={type} label={metrics[type]} selected={metric === type} onPress={() => setMetric(type)} />)}</View>
      {dailyHeart && <Caption>{date} · recorded heart-rate range {dailyHeart.min}–{dailyHeart.max} bpm · mean {format(dailyHeart.average)} bpm from {dailyHeart.count} cached samples. Multiple sources may report overlapping samples.</Caption>}
      {!history.length && <Caption>No authorised records available for this measurement.</Caption>}
      {history.slice(0, 12).map(record => <View key={record.id} style={styles.record}>
        <Text style={styles.text}>{record.title ? record.title + ' · ' : ''}{format(record.value)} {record.value == null ? '' : units[metric]}</Text>
        <Caption>{new Date(record.measured || record.start).toLocaleString()}{record.start !== record.end && metric !== 'HeartRate' ? ` → ${new Date(record.end).toLocaleString()}` : ''} · {record.source}{record.device ? ` · ${record.device}` : ''}</Caption>
        {record.heart && <Caption>Recorded sample range {record.heart.min}–{record.heart.max} bpm · average {format(record.heart.sum / record.heart.count)} bpm</Caption>}
        {metric === 'ExerciseSession' && heartRecords.some(item => Date.parse(item.measured) >= Date.parse(record.start) && Date.parse(item.measured) <= Date.parse(record.end)) &&
          <Caption>Health Connect has a heart-rate reading recorded during this session.</Caption>}
        {metric === 'SleepSession' && <Caption>{record.stages?.length ? `Source stages · ${[...new Set(record.stages.map(stage => stages[stage.stage] || 'Unknown'))].join(', ')}` : 'Stage data unavailable'}</Caption>}
      </View>)}
      {metric === 'SleepSession' && <Caption>{sleepConsistency ? `Recorded start times span ${sleepConsistency.minutes} min across ${sleepConsistency.nights} nights, using the longest reported session per night.` : 'Bedtime consistency requires sessions on at least two nights.'}</Caption>}
      <Caption>History shows recent cached records from your companion apps. Estimated active energy does not change nutrition targets.</Caption>
    </Panel>
  </>;
}

const useLocalStyles = themedStyles(colors => StyleSheet.create({
  panel: { paddingVertical: 12, gap: 12, borderTopWidth: 1, borderColor: colors.divider },
  feature: { backgroundColor: colors.surface, borderRadius: 12, padding: 16, gap: 12, borderWidth: 1, borderColor: colors.border },
  heading: { color: colors.text, fontSize: 20, fontWeight: '600' },
  text: { color: colors.text, fontSize: 14, fontWeight: '600' },
  caption: { color: colors.secondary, fontSize: 13, lineHeight: 20 },
  button: { borderRadius: 8, padding: 12, minHeight: 48, justifyContent: 'center',
    backgroundColor: colors.interactive, borderWidth: 1, borderColor: colors.border },
  selected: { backgroundColor: colors.selected, borderColor: colors.accent }, selectedText: { color: colors.onSelected }, faded: { opacity: 0.65 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  ring: { alignSelf: 'center', justifyContent: 'center', alignItems: 'center' },
  ringText: { position: 'absolute', color: colors.health, fontSize: 22, fontWeight: '600', fontVariant: ['tabular-nums'] },
  summary: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 },
  summaryDetails: { flexGrow: 1, flexShrink: 1, flexBasis: 120, gap: 4 },
  chart: { flexDirection: 'row', height: 74, gap: 2, alignItems: 'flex-end' },
  barHit: { flex: 1, minHeight: 65, justifyContent: 'flex-end' },
  bar: { borderRadius: 4 },
  buttonInput: { color: colors.text, backgroundColor: colors.field, borderColor: colors.outline, borderWidth: 1,
    minHeight: 48, borderRadius: 8, padding: 12, fontVariant: ['tabular-nums'] },
  record: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 7 },
}));
