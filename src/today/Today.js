import React, { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { CarbonIcon, IconButton, PrimaryButton, SecondaryButton } from '../design/carbon/controls';
import { Grid, Inline, Stack } from '../design/carbon/layout';
import { ListRow, Metric, SectionHeader } from '../design/carbon/presentation';
import { CarbonText, Enter, motion, space, useCarbon } from '../design/carbon/theme';
import { WorkoutClock } from '../workouts/ui';

const E = require('../engine');
const food = require('../nutrition/foods');
const healthModel = require('../health/model');
const coach = require('../coach/context');
const adventure = require('../adventure/state');
const { progression } = require('../adventure/levels');
const { offlineProvider } = require('../coach/provider');
const { shiftDate, weekEnding, nextAction } = require('./model');

const dateText = (date, options) => new Date(date + 'T12:00:00').toLocaleDateString(undefined, options);
const shortDate = date => dateText(date, { month: 'short', day: 'numeric' });

export function TodayHeader({ date, onReset, onProfile }) {
  const { color } = useCarbon();
  return <View style={[styles.headerFrame, { borderColor: color.divider }]}>
    <Inline gap={space.md} style={styles.header}>
      <Inline gap={space.xs}>
        <Image source={require('../../assets/brand-mark.png')} style={{ width: 32, height: 32 }} accessible={false}/>
        <CarbonText variant="section">FormFit</CarbonText>
      </Inline>
      <Pressable accessibilityRole="button" accessibilityLabel={`${shortDate(date)}, return to today`} onPress={onReset}
        style={({ pressed }) => [styles.date, { opacity: pressed ? motion.pressedOpacity : 1 }]}>
        <CarbonText variant="label" tone="muted">{shortDate(date)}</CarbonText>
      </Pressable>
      <IconButton label="Open profile" icon="person-outline" onPress={onProfile}/>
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
  const completed = new Set(user.history.map(session => session.date));
  return <Stack gap={space.xs}>
    <Inline style={{ justifyContent: 'space-between' }}>
      <CarbonText variant="label" accessibilityRole="header">Training week</CarbonText>
      <Inline gap={0}>
        <IconButton label="Previous week" icon="chevron-back" onPress={() => onDate(shiftDate(dates[0], -1))}/>
        <IconButton label="Next week" icon="chevron-forward" disabled={dates.at(-1) === today}
          onPress={() => onDate([shiftDate(dates.at(-1), 7), today].sort()[0])}/>
      </Inline>
    </Inline>
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={styles.week}>
      {dates.map(key => {
        const selected = date === key;
        const done = completed.has(key);
        const planned = !done && user.workoutSchedule?.date === key;
        const state = done ? 'workout logged' : planned ? 'workout scheduled' : user.days[key]?.activity?.rest ? 'recovery day' : '';
        return <Pressable key={key} accessibilityRole="button"
          accessibilityLabel={[dateText(key, { weekday: 'long', month: 'long', day: 'numeric' }), state].filter(Boolean).join(', ')}
          accessibilityState={{ selected }} onPress={() => onDate(key)}
          style={({ pressed }) => [styles.day, { width: cell, backgroundColor: selected ? color.selected : color.background, opacity: pressed ? motion.pressedOpacity : 1 }]}>
          <CarbonText variant="caption" tone={selected ? 'onSelected' : 'muted'}>{dateText(key, { weekday: fontScale > 1.3 ? 'narrow' : 'short' })}</CarbonText>
          <CarbonText variant="label" tone={selected ? 'onSelected' : 'text'}>{dateText(key, { day: 'numeric' })}</CarbonText>
          <View style={[styles.dot, { backgroundColor: done || planned ? color[selected ? 'onSelected' : done ? 'positive' : 'training'] : 'transparent' }]}/>
        </Pressable>;
      })}
    </View>
  </Stack>;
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
  const name = user.profile.name?.trim().split(/\s+/)[0];
  const week = <Week date={date} today={today} user={user} onDate={onDate}/>;
  return <Stack gap={space.section}>
    <Enter><Stack gap={space.md}>
      <CarbonText variant="display" accessibilityRole="header">{isToday ? name ? `Today, ${name}` : 'Today' : dateText(date, { weekday: 'long', month: 'short', day: 'numeric' })}</CarbonText>
      {!actionFirst && week}
    </Stack></Enter>

    <View style={[styles.hero, { backgroundColor: color.surface, borderColor: color[hero[5]] }]}>
      <Stack>
        <CarbonText variant="label" tone={hero[5]}>{hero[0]}</CarbonText>
        <CarbonText variant="title" accessibilityRole="header">{hero[1] || 'Workout'}</CarbonText>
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
      <SectionHeader title={isToday ? 'Daily overview' : 'Logged on this day'} action={next.kind !== 'review' &&
        <SecondaryButton label="Day details" icon="stats-chart-outline" onPress={actions.details}/>
      }/>
      <Grid minimum={94} gap={space.sm}>
        <Metric label={total.missing.kcal ? 'Known energy' : 'Energy logged'} value={day.foods.length ? Math.round(total.kcal).toLocaleString() : '—'} unit="kcal"/>
        <Metric label="Hydration" value={day.water ? day.water.toLocaleString() : '—'} unit="ml"/>
        <Metric label="Steps" value={steps.value == null ? '—' : steps.value.toLocaleString()} tone="activity"/>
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
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: space.gutter, paddingTop: space.lg, paddingBottom: space.major },
});

const styles = StyleSheet.create({
  headerFrame: { borderBottomWidth: StyleSheet.hairlineWidth },
  header: { paddingHorizontal: space.gutter, paddingVertical: space.xs, alignSelf: 'center', width: '100%', maxWidth: 720 },
  date: { flex: 1, minWidth: 52, minHeight: 48, justifyContent: 'center', alignItems: 'flex-end' },
  week: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.xs },
  day: { alignItems: 'center', justifyContent: 'center', minHeight: 52, paddingVertical: space.xs, borderRadius: 8 },
  dot: { height: 4, width: 4, borderRadius: 2, marginTop: space.xs },
  hero: { padding: space.gutter, borderRadius: 12, borderLeftWidth: 4 },
});
