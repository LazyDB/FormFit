import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { CarbonIcon, IconButton, PrimaryButton, SecondaryButton } from '../design/carbon/controls';
import { Grid, Inline, Stack } from '../design/carbon/layout';
import { ListRow, Metric, SectionHeader } from '../design/carbon/presentation';
import { CarbonText, Enter, motion, space, useCarbon } from '../design/carbon/theme';
import { BrandMark } from '../design/BrandMark';
import { TickGauge } from '../design/apex';
import { WorkoutClock } from '../workouts/ui';

const E = require('../engine');
const food = require('../nutrition/foods');
const healthModel = require('../health/model');
const coach = require('../coach/context');
const adventure = require('../adventure/state');
const { progression } = require('../adventure/levels');
const { offlineProvider } = require('../coach/provider');
const { shiftDate, weekEnding, nextAction } = require('./model');
const { trainingDays, stepSeries } = require('./presentation');

const dateText = (date, options) => new Date(date + 'T12:00:00').toLocaleDateString(undefined, options);
const shortDate = date => dateText(date, { month: 'short', day: 'numeric' });

export function TodayHeader({ date, onReset, onProfile, initials }) {
  const { color } = useCarbon();
  return <View style={[styles.headerFrame, { borderColor: color.divider }]}>
    <Inline gap={space.md} style={styles.header}>
      <Inline gap={space.xs}>
        <BrandMark size={27}/>
        <CarbonText variant="section" style={{ letterSpacing: -.7 }}>ATHLUNE</CarbonText>
      </Inline>
      {date ? <Pressable accessibilityRole="button" accessibilityLabel={`${shortDate(date)}, return to today`} onPress={onReset}
        style={({ pressed }) => [styles.date, { opacity: pressed ? motion.pressedOpacity : 1 }]}>
        <CarbonText variant="label" tone="muted">{shortDate(date)}</CarbonText>
      </Pressable> : <View style={{ flex: 1 }}/>}
      {initials ? <Pressable accessibilityRole="button" accessibilityLabel="Open profile" onPress={onProfile}
        style={({ pressed }) => [styles.avatar, { backgroundColor: pressed ? color.raised : color.surface, borderColor: color.border }]}>
        <CarbonText variant="label" tone="action">{initials}</CarbonText>
      </Pressable> : <IconButton label="Open profile" icon="person-outline" onPress={onProfile}/>}
    </Inline>
  </View>;
}

function Week({ date, today, user, onDate }) {
  const { color } = useCarbon();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const slot = fontScale > 1.3 ? 56 : 44;
  const dates = weekEnding(date, today);
  const columns = width >= slot * 7 ? 7 : 4;
  const cell = Math.max(44, Math.floor(width / columns));
  const completed = trainingDays(dates, user.history);
  const logged = completed.length;
  return <Stack gap={space.sm} style={[styles.weekPanel, { borderColor: color.border, backgroundColor: color.surface }]}>
    <Inline gap={space.sm} style={{ justifyContent: 'space-between' }}>
      <Inline style={styles.weekHeading} gap={space.sm}>
        <TickGauge states={Array.from({ length: 21 }, (_, index) => index < logged * 3)}
          size={64} label={`${logged} of seven days with a workout`}/>
        <Stack gap={space.xs} style={{ flex: 1, minWidth: 90 }}>
          <CarbonText variant="technical" accessibilityRole="header" tone="muted">TRAINING WEEK</CarbonText>
          <CarbonText variant="label" style={styles.tabular}>{logged} / 7 days trained</CarbonText>
        </Stack>
      </Inline>
      <Inline gap={0}>
        <IconButton label="Previous week" icon="chevron-back" onPress={() => onDate(shiftDate(dates[0], -1))}/>
        <IconButton label="Next week" icon="chevron-forward" disabled={dates.at(-1) === today}
          onPress={() => onDate([shiftDate(dates.at(-1), 7), today].sort()[0])}/>
      </Inline>
    </Inline>
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={styles.week}>
      {dates.map(key => {
        const selected = date === key;
        const done = completed.includes(key);
        const planned = !done && user.workoutSchedule?.date === key;
        const state = done ? 'workout logged' : planned ? 'workout scheduled' : user.days[key]?.activity?.rest ? 'recovery day' : '';
        return <Pressable key={key} accessibilityRole="button"
          accessibilityLabel={[dateText(key, { weekday: 'long', month: 'long', day: 'numeric' }), state].filter(Boolean).join(', ')}
          accessibilityState={{ selected }} onPress={() => onDate(key)}
          style={({ pressed }) => [styles.day, { width: cell, backgroundColor: selected ? color.selected : 'transparent', opacity: pressed ? motion.pressedOpacity : 1 }]}>
          <CarbonText variant="caption" tone={selected ? 'onSelected' : 'muted'}>{dateText(key, { weekday: fontScale > 1.3 ? 'narrow' : 'short' })}</CarbonText>
          <CarbonText variant="label" tone={selected ? 'onSelected' : 'text'}>{dateText(key, { day: 'numeric' })}</CarbonText>
          <View style={[styles.dot, { backgroundColor: done || planned ? color[selected ? 'onSelected' : done ? 'positive' : 'training'] : 'transparent' }]}/>
        </Pressable>;
      })}
    </View>
  </Stack>;
}

function StepsMonitor({ user, health, date, reading, open }) {
  const { color } = useCarbon();
  const history = stepSeries(user, health, date);
  const recorded = history.filter(item => item.value != null);
  const peak = Math.max(1, ...recorded.map(item => item.value));
  return <View style={[styles.monitor, { borderColor: color.divider }]}>
    <Stack gap={space.xs} style={{ flex: 1, minWidth: 120 }}>
      <CarbonText variant="technical" tone="muted">STEPS</CarbonText>
      <CarbonText variant="metric" tone="activity">{reading.value == null ? '—' : reading.value.toLocaleString()}</CarbonText>
      <CarbonText variant="label" tone="muted">{reading.value == null ? 'No steps recorded' : reading.source}</CarbonText>
    </Stack>
    {recorded.length > 1 ? <View style={styles.stepHistory} accessible accessibilityLabel={recorded
      .map(({ key, value }) => `${shortDate(key)}, ${value} steps`).join('. ')}>
      <View style={styles.bars}>
        {history.map(({ key, value }) => <View key={key} style={[styles.bar, {
          height: value == null ? 0 : Math.max(2, 36 * value / peak),
          backgroundColor: key === date ? color.action : color.outline,
        }]}/>)}
      </View>
      <CarbonText variant="technical" tone="muted">LAST 7 DAYS</CarbonText>
    </View> : <IconButton label="Open activity sources" icon="pulse-outline" onPress={open}/>}
  </View>;
}

export function TodayDashboard({ user, health, date, onDate, onPrimary, actions }) {
  const { color } = useCarbon();
  const { width, fontScale } = useWindowDimensions();
  const actionFirst = width < 350 || fontScale >= 1.35;
  const today = E.dateKey();
  const isToday = date === today;
  const day = E.getDay(user, date);
  const total = food.totals(day.foods);
  const steps = healthModel.stepReading(user, health, date);
  const next = nextAction(user, date, today);
  const recommendation = useMemo(() => {
    if (date !== today || !coach.prefs(user).briefing) return null;
    const brief = offlineProvider.brief(user, coach.build(user, today, 7, health));
    return brief.cards[0]?.title ?? null;
  }, [user, health, date, today]);

  const completed = next.session ? E.finishedSets(next.session).length : 0;
  const hero = {
    resume: ['Workout in progress', next.session?.name, next.session && `${completed} ${completed === 1 ? 'set' : 'sets'} completed`, 'Resume workout', 'play-outline', 'training'],
    start: ['Next workout', next.routine?.name, next.routine && `${next.routine.exercises.length} exercises · ${user.profile.minutes} min planned`, 'Start workout', 'arrow-forward-outline', 'training'],
    recovery: ['Recovery day', 'Make room for recovery', next.upcoming && `Next workout on ${shortDate(next.upcoming)}`, 'Open recovery', 'moon-outline', 'recovery'],
    plan: ['Training', 'Build your next workout', null, 'Open training lab', 'arrow-forward-outline', 'training'],
    review: ['Daily record', 'Review this day', null, 'View day details', 'reader-outline', 'activity'],
  }[next.kind];

  const quick = [
    ['Log food', 'restaurant-outline', actions.food], ['Log water', 'water-outline', actions.water],
    ['Scan barcode', 'barcode-outline', actions.barcode], ['Log measurements', 'resize-outline', actions.measure],
  ];
  const level = user.adventure?.settings.enabled ? progression(adventure.total(user.adventure.ledger)) : null;
  const week = <Week date={date} today={today} user={user} onDate={onDate}/>;
  return <Stack gap={space.section}>
    <Enter><Stack gap={space.xs}>
      <CarbonText variant="technical" tone="muted">{dateText(date, { weekday: 'long', month: 'short', day: 'numeric' }).toLocaleUpperCase()}</CarbonText>
      <CarbonText variant="display" accessibilityRole="header">{isToday ? 'Today' : 'Daily record'}</CarbonText>
    </Stack></Enter>
    {!actionFirst && week}

    <View style={[styles.hero, { backgroundColor: color.surface, borderColor: color[hero[5]] }]}>
      <Stack>
        <CarbonText variant="technical" tone={hero[5]}>{hero[0].toUpperCase()}</CarbonText>
        <CarbonText variant="section" accessibilityRole="header">{hero[1] || 'Workout'}</CarbonText>
        {!!hero[2] && <Inline>
          <CarbonText tone="muted">{hero[2]}</CarbonText>
          {next.kind === 'resume' && <WorkoutClock session={next.session} render={label =>
            <CarbonText variant="label" tone="training" style={{ fontVariant: ['tabular-nums'] }}>{label}</CarbonText>}/>}
        </Inline>}
        <PrimaryButton label={hero[3]} icon={hero[4]} onPress={() => onPrimary(next)}/>
      </Stack>
    </View>
    {actionFirst && week}

    <Stack gap={space.lg}>
      <SectionHeader title={isToday ? 'Daily activity' : 'Logged on this day'} action={next.kind !== 'review' &&
        <SecondaryButton label="Day details" onPress={actions.details}/>}/>
      <StepsMonitor user={user} health={health} date={date} reading={steps} open={actions.health}/>
      <Grid minimum={116} maximum={2} gap={space.md}>
        <Metric label={total.missing.kcal ? 'Known energy' : 'Energy logged'} value={day.foods.length ? Math.round(total.kcal).toLocaleString() : '—'} unit="kcal"/>
        <Metric label="Hydration" value={day.water ? day.water.toLocaleString() : '—'} unit="ml"/>
      </Grid>
      {!day.foods.length && !day.water && steps.value == null && <CarbonText tone="muted">No entries yet. Log food or water below, or connect activity data.</CarbonText>}
    </Stack>

    <Stack gap={space.md}>
      <SectionHeader title="Quick log"/>
      <Grid minimum={126} maximum={2} gap={space.sm}>
        {quick.map(([label, icon, onPress]) => <SecondaryButton key={label} label={label} icon={icon} onPress={onPress}/>)}
      </Grid>
    </Stack>

    <Stack gap={space.md}>
      <SectionHeader title="Coach"/>
      <ListRow title={recommendation || 'Open your coach'} icon="compass-outline" onPress={actions.coach}/>
    </Stack>

    <Stack gap={space.xs}>
      <SectionHeader title={isToday ? "More for today" : "More tools"}/>
      <ListRow title="Recovery check-in" icon="heart-outline" onPress={actions.checkIn}/>
      <ListRow title="Recovery details" icon="moon-outline" onPress={actions.recovery}/>
      <ListRow title="Connected Health" detail={steps.value != null ? steps.source : undefined} icon="pulse-outline" onPress={actions.health}/>
      <ListRow title="Fitness adventure" detail={level ? `${level.rank.name} · Level ${level.level}` : undefined} icon="trail-sign-outline" onPress={actions.adventure}/>
    </Stack>
  </Stack>;
}

export const todayScreen = StyleSheet.create({
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: space.gutter, paddingTop: space.lg, paddingBottom: space.major },
});

const styles = StyleSheet.create({
  headerFrame: { borderBottomWidth: StyleSheet.hairlineWidth },
  header: { paddingHorizontal: space.gutter, paddingVertical: space.xs, alignSelf: 'center', width: '100%', maxWidth: 760 },
  date: { flex: 1, minWidth: 52, minHeight: 48, justifyContent: 'center', alignItems: 'flex-end' },
  avatar: { minHeight: 48, minWidth: 48, padding: 4, borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  weekPanel: { borderWidth: 1, borderRadius: 12, padding: 8 },
  weekHeading: { flex: 1, minWidth: 150 },
  tabular: { fontVariant: ['tabular-nums'] },
  week: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.xs },
  day: { alignItems: 'center', justifyContent: 'center', minHeight: 48, paddingVertical: space.xs, borderRadius: 6 },
  dot: { height: 3, width: 12, borderRadius: 1, marginTop: space.xs },
  hero: { padding: space.lg, borderRadius: 12, borderLeftWidth: 3 },
  monitor: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md,
    paddingBottom: space.md, borderBottomWidth: 1 },
  stepHistory: { alignItems: 'flex-end', gap: space.xs },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xs, minHeight: 38 },
  bar: { width: 8, borderTopLeftRadius: 2, borderTopRightRadius: 2 },
});
