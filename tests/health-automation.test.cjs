const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const E = require('../src/engine');
const H = require('../src/health/model');
const P = require('../src/health/provider');
const A = require('../src/automation/rules');
const { movementRewards, coachingContext } = require('../src/health/integrations');
const adventure = require('../src/adventure/state');
const backup = require('../src/health/backup');

const person = id => ({ ...E.makeUser({ ...E.defaultProfile, name: id }), id });
const at = (hour, minute = 0, day = 8) => new Date(2026, 11, day, hour, minute).getTime();
const date = '2026-12-08';

test('native availability and unsupported builds are safe', async () => {
  let calls = 0;
  const broken = () => { calls++; throw Error('Native module not found'); };
  assert.equal(await P.createProvider({ OS: 'ios' }, broken).availability(), 'unavailable');
  assert.equal(await P.createProvider({ OS: 'android', Version: 27 }, broken).availability(), 'unavailable');
  assert.equal(calls, 0);
  assert.equal(await P.createProvider({ OS: 'android', Version: 34 }, broken).availability(), 'unavailable');
  assert.equal(await P.createProvider({ OS: 'android', Version: 33 }, () => ({ getSdkStatus: () => 2, initialize: async () => true })).availability(), 'update');
  assert.equal(P.manualProvider.read(person('a'), date), null);
});

test('Android provider uses single aggregate, distinguishes empty readings and deduplicates pages', async () => {
  const queries = [];
  const row = { time: new Date(at(6)).toISOString(), weight: { inKilograms: 72.5 }, metadata: { id: '1', dataOrigin: 'scale.app' } };
  const api = {
    getSdkStatus: async () => 3, initialize: async () => true,
    getGrantedPermissions: async () => [{ accessType: 'write', recordType: 'Weight' }, { accessType: 'read', recordType: 'Steps' }],
    requestPermission: async list => {
      assert.deepEqual(list, [{ accessType: 'read', recordType: 'Weight' }]);
      return list;
    },
    aggregateRecord: async config => {
      queries.push(config);
      return { COUNT_TOTAL: config.dataOriginFilter.length ? 0 : 5200, dataOrigins: config.dataOriginFilter.length ? [] : ['watch.app', 'phone.app'] };
    },
    readRecords: async (type, options) => ({ records: [row], pageToken: options.pageToken ? undefined : 'next' }),
  };
  const provider = P.createProvider({ OS: 'android', Version: 34 }, () => api);
  assert.equal(await provider.availability(), 'available');
  assert.deepEqual(await provider.permissions(), ['Steps']);
  await provider.request(['Weight', 'Invalid']);
  const day = H.daysEnding(at(7), 1)[0];
  assert.equal((await provider.readDay('Steps', day)).value, 5200);
  const fallback = await provider.readDay('Steps', day, 'watch.app');
  assert.equal(fallback.value, 5200);
  assert.equal(fallback.fallback, true);
  assert.deepEqual(queries.map(query => query.dataOriginFilter), [[], ['watch.app'], []]);
  const records = await provider.readDay('Weight', day);
  assert.equal(records.length, 1);
  assert.equal(records[0].value, 72.5);
  assert.equal(records[0].source, 'scale.app');
});

test('sync recovers individual buckets and removes revoked data', async () => {
  let checks = 0;
  const provider = { permissions: async () => ++checks === 1 ? ['Steps', 'SleepSession', 'Weight'] : ['Steps', 'Weight'],
    async readDay(type, day) {
      assert.notEqual(type, 'Weight'); // Existing OS permission is insufficient without this profile opting in.
      if (type === 'SleepSession') return [];
      if (day.date === date) throw Error('Temporary failure');
      return { value: null, origins: [] };
    } };
  const result = await P.synchronize(provider, H.daysEnding(at(10), 2), null, undefined, ['Steps','SleepSession']);
  const previous = { buckets: { Steps: { [date]: { value: 5300 }, '2026-12-07': { value: 8000 } },
    SleepSession: { [date]: [{ id: 'old' }] } } };
  const updated = H.reconcile(previous, result, at(10));
  assert.deepEqual(updated.granted, ['Steps']);
  assert.deepEqual(updated.failed, ['Steps']);
  assert.equal(updated.buckets.SleepSession, undefined);
  assert.equal(updated.buckets.Steps[date].value, 5300);
  assert.equal(updated.buckets.Steps['2026-12-07'].value, null);
  assert.equal(updated.lastSync, at(10));
  assert.equal(await P.synchronize({ ...provider, permissions: async () => ['Steps'] }, H.daysEnding(at(10), 1), null, () => false), null);
});

test('profile link is explicit, async writes are checked and cache removal leaves existing profiles intact', () => {
  const a = person('a'), b = person('b');
  const legacy = { version: 1, users: [a,b], activeId: 'a' };
  assert.equal(H.connection(legacy), null);
  const linked = H.connect(legacy, 'a', 1);
  assert.equal(H.connect(linked, 'b', 2), linked);
  const switched = { ...linked, activeId: 'b' };
  assert.equal(H.changeConnection(switched, 'a', 1, () => null), switched);
  const cleared = H.changeConnection(linked, 'a', 1, () => null);
  assert.equal(H.connection(cleared), null);
  assert.equal(cleared.users, legacy.users);
  assert.equal(H.changeConnection(cleared, 'a', 1, () => ({ owner: 'a' })), cleared);
  assert.equal(H.connection({ ...linked, users: [b] }), null);
});

test('record timestamps, sleep stages, device metadata and overnight attribution are preserved', () => {
  const startTime = new Date(at(23, 0, 7)).toISOString();
  const endTime = new Date(at(7)).toISOString();
  const record = H.normalize('SleepSession', { startTime, endTime,
    metadata: { id: 'sleep', dataOrigin: 'watch.app', device: { manufacturer: 'Example', model: 'Tracker' } },
    stages: [{ startTime, endTime, stage: 4 }],
  });
  assert.equal(record.date, date);
  assert.equal(record.value, 8);
  assert.equal(record.device, 'Example Tracker');
  assert.equal(record.stages[0].stage, 4);
  assert.equal(record.start, startTime);
  assert.equal(record.end, endTime);
  assert.equal(H.recordsFor({ granted: ['SleepSession'], buckets: { SleepSession: { [date]: [record], yesterday: [record] } } }, 'SleepSession').length, 1);
  assert.equal(H.normalize('SleepSession', { startTime, endTime, metadata: {} }), null);
});

test('local day boundaries follow daylight saving while reminders retain a local wall clock', () => {
  const output = execFileSync(process.execPath, ['-e', `
    const H=require('./src/health/model'); const A=require('./src/automation/rules');
    const days = [new Date(2026,2,8,12),new Date(2026,10,1,12)].map(d => H.daysEnding(d,1)[0]);
    const now = new Date(2026,2,7,6).getTime();
    const reminders = A.schedule({id:'a',reminders:{categories:{meal:{enabled:true,time:720}}}},now);
    console.log(JSON.stringify([days.map(day=>(Date.parse(day.end)-Date.parse(day.start))/3600000),reminders.map(item=>new Date(item.at).getHours())]));
  `], { env: { ...process.env, TZ: 'America/New_York' } });
  assert.deepEqual(JSON.parse(output), [[23,25],[12,12,12,12,12,12,12]]);
});

test('step preferences never add manual to imported and unknown differs from measured zero', () => {
  const user = { days: { [date]: { steps: 1000 } } };
  const health = { granted: ['Steps'], buckets: { Steps: { [date]: { value: 5000 } } } };
  assert.deepEqual(H.stepReading(user, health, date), { value: 5000, source: 'Health Connect' });
  assert.deepEqual(H.stepReading({ ...user, healthPrefs: { steps: 'manual' } }, health, date), { value: 1000, source: 'Manual entry' });
  assert.equal(H.stepReading({ days: {} }, null, date).value, null);
  assert.equal(H.stepReading({ days: { [date]: { steps: 0, stepsLogged: true } } }, null, date).value, 0);
  assert.equal(coachingContext(user, health, date).movementDays, 1);
});

test('verified movement XP is opt-in, stable, capped and reconciles deletion and rest days', () => {
  let user = adventure.enable(person('a'), at(8));
  user = { ...user, healthPrefs: { rewardsSince: at(8), goal: 4000 } };
  const health = { granted: ['Steps'], lastSync: at(10), buckets: { Steps: { [date]: { value: 4300 } } } };
  user.healthMovement = movementRewards(user, health, at(10));
  user = adventure.reconcile(user, at(10));
  const id = 'reward/movementGoal/' + date;
  assert.equal(user.adventure.ledger.filter(item => item.id === id && item.active).length, 1);
  assert.equal(movementRewards(user, health, at(11)), user.healthMovement);
  assert.equal(movementRewards(user, null, at(11)), undefined);
  const resting = { ...user, days: { [date]: { activity: { rest: true } } } };
  assert.equal(movementRewards(resting, health, at(11)).days[date], undefined);
  const deleted = { ...health, buckets: { Steps: { [date]: { value: null } } } };
  assert.equal(movementRewards(user, deleted, at(11)).days[date], undefined);
});

test('notification plan follows quiet hours, weekdays, plans, pauses and completion', () => {
  const user = { ...person('a'), reminders: { quietStart: 1320, quietEnd: 480, limit: 2,
    categories: { workout: { enabled: true, time: 660, offset: 30 }, meal: { enabled: true, days: [2], time: 420 },
      review: { enabled: true, days: [2], time: 1020 } } } };
  user.workoutSchedule = { routineId: user.plan[0].id, date };
  const planned = A.schedule(user, at(7));
  assert.deepEqual(planned.map(event => [event.kind, event.at, event.title]), [
    ['workout', at(10,30), 'FormFit'], ['review', at(17), 'FormFit'],
  ]);
  assert.equal(A.inQuietHours(new Date(at(2)), A.settings(user)), true);
  assert.equal(A.schedule({ ...user, history: [{ date }] }, at(7)).some(event => event.kind === 'workout'), false);
  assert.equal(A.schedule({ ...user, reminders: { ...user.reminders, pausedUntil: at(16) } }, at(7)).length, 1);
  assert.equal(A.schedule({ ...user, reminders: { ...user.reminders, vacation: true } }, at(7)).length, 0);
  assert.equal(A.payload({ namespace: A.namespace, profile: 'a', kind: 'workout', route: 'Train' }, 'b'), null);
  assert.equal(A.payload({ namespace: A.namespace, profile: 'a', kind: 'workout', route: 'Photos' }, 'a'), null);
  assert.equal(A.payload({ namespace: A.namespace, profile: 'a', kind: 'workout', route: 'Train' }, 'a').route, 'Train');
});

test('notification scheduling is idempotent and cancels stale rest and old profile requests', async () => {
  const user = { ...person('a'), reminders: { rest: true, restSound: true }, active: { id: 'session', restToken: 'rest', restUntil: at(9) } };
  const requests = new Map([['other', { identifier: 'other' }]]);
  const adapter = {
    list: async () => [...requests.values()],
    add: async event => requests.set(event.id, { identifier: event.id, content: { data: { signature: JSON.stringify(event) } } }),
    cancel: async id => requests.delete(id),
  };
  const events = A.schedule(user, at(8));
  assert.equal(events[0].channel, 'rest-audible-vibrate');
  await A.reconcile(adapter, events);
  const original = requests.get(events[0].id);
  await A.reconcile(adapter, events);
  assert.equal(requests.get(events[0].id), original);
  const adjusted = A.schedule({ ...user, active: { ...user.active, restUntil: at(9, 1) } }, at(8));
  await A.reconcile(adapter, adjusted);
  assert.equal(requests.has(events[0].id), false);
  await A.reconcile(adapter, A.schedule(person('b'), at(8)));
  assert.deepEqual([...requests.keys()], ['other']);
});

test('portable backup validates input and restores under new IDs without health and media', () => {
  const user = { ...person('a'), photos: [{ uri: 'private' }], healthMovement: { days: { [date]: 4000 } },
    days: { [date]: { water: 250, steps: 0, stepsLogged: true, foods: [] } } };
  const restored = backup.parseBackup(backup.exportBackup(user));
  assert.notEqual(restored.id, user.id);
  assert.equal(restored.plan.length, user.plan.length);
  assert.equal(restored.days[date].stepsLogged, true);
  assert.equal(restored.photos.length, 0);
  assert.equal(restored.healthMovement, undefined);
  assert.throws(() => backup.parseBackup('{"format":"invalid"}'), /Expected/);
  const invalid = JSON.parse(backup.exportBackup(user));
  invalid.routines[0].exercises[0].id = 'unknown';
  assert.throws(() => backup.parseBackup(JSON.stringify(invalid)), /Invalid exercise/);
});

test('snooze respects active category, quiet hours and the daily cap', () => {
  const user = { ...person('a'), reminders: { limit: 1, categories: { meal: { enabled: true, days: [2], time: 720 } },
    snooze: { kind: 'meal', at: at(11) } } };
  assert.equal(A.schedule(user, at(9)).some(event => event.id.endsWith('/snooze')), false);
  const future = { ...user, reminders: { ...user.reminders, snooze: { kind: 'meal', at: at(13) } } };
  assert.equal(A.schedule(future, at(12,30)).filter(event => event.id.endsWith('/snooze')).length, 1);
  const quiet = { ...future, reminders: { ...future.reminders, snooze: { kind: 'meal', at: at(23) } } };
  assert.equal(A.schedule(quiet, at(12,30)).some(event => event.id.endsWith('/snooze')), false);
});

test('native config isolates the development package and declares read access only', () => {
  const { expo } = require('../app.json');
  const { build } = require('../eas.json');
  assert.equal(expo.android.package, 'com.formfit.fitness');
  assert.equal(build.development.developmentClient, true);
  assert.equal(build.development.android.buildType, 'apk');
  assert.equal(expo.runtimeVersion.policy, 'fingerprint');
  assert.equal(expo.android.permissions.length, 9);
  assert.ok(expo.android.permissions.every(permission => permission.startsWith('android.permission.health.READ_')));
  assert.ok(expo.android.blockedPermissions.includes('android.permission.SCHEDULE_EXACT_ALARM'));
  assert.ok(expo.plugins.includes('react-native-health-connect'));
  assert.ok(!expo.plugins.includes('expo-health-connect'));
});

test('record summaries handle midnight bedtimes and missing heart-rate samples', () => {
  const records = [
    { date: '2026-12-07', start: new Date(at(23, 45, 6)).toISOString(), value: 7 },
    { date, start: new Date(at(0, 15)).toISOString(), value: 8 },
    { date, start: new Date(at(14)).toISOString(), value: 1 },
  ];
  assert.deepEqual(H.bedtimeSpread(records), { nights: 2, minutes: 30 });
  const samples = [{ date, heart: { min: 60, max: 90, sum: 150, count: 2 } },
    { date, heart: { min: 120, max: 120, sum: 120, count: 1 } }, { date: '2026-12-07' }];
  assert.deepEqual(H.dailyHeartRate(samples, date), { min: 60, max: 120, average: 90, count: 3 });
  assert.equal(H.dailyHeartRate(samples, '2026-12-07'), null);
});

test('diagnostics distinguish bridge, SDK, and client initialization without granting permission', async () => {
  const platform = { OS: 'android', Version: 34 };
  assert.equal((await P.createProvider(platform, () => assert.fail(), () => false).inspect()).status, 'missing-native');
  const api = {
    getSdkStatus: async () => 3, initialize: async () => false,
    getGrantedPermissions: async () => [{ accessType: 'read', recordType: 'Steps' }, { accessType: 'write', recordType: 'SleepSession' }],
  };
  const provider = P.createProvider(platform, () => api);
  assert.deepEqual(await provider.inspect(), { androidApi: 34, native: true, sdk: 3, initialized: false, status: 'initialization' });
  api.initialize = async () => true;
  assert.equal((await provider.inspect()).status, 'available');
  assert.deepEqual(await provider.permissions(), ['Steps']);
  assert.equal(P.errorCode(Error('lateinit property requestPermission has not been initialized: ActivityResult launcher')), 'configuration');
  assert.equal(P.errorCode(Error('SecurityException with private payload')), 'permission');
});

test('unfiltered Steps probe detects Samsung across pages without exporting readings', async () => {
  const day = H.readWindows(at(10), 1)[0];
  assert.equal(day.end, new Date(at(10)).toISOString());
  const provider = P.createProvider({ OS: 'android', Version: 34 }, () => ({
    getSdkStatus: async () => 3, initialize: async () => true,
    readRecords: async (type, options) => {
      assert.equal(type, 'Steps');
      assert.deepEqual(options.dataOriginFilter, []);
      return options.pageToken ? { records: [{ count: 98765, metadata: { dataOrigin: P.samsung } }] }
        : { records: [{ count: 45678, metadata: { dataOrigin: 'other.app' } }], pageToken: 'next' };
    },
    aggregateRecord: async ({ dataOriginFilter }) => dataOriginFilter.length
      ? { COUNT_TOTAL: 0, dataOrigins: [] } : { COUNT_TOTAL: 123456, dataOrigins: [] },
  }));
  await provider.inspect();
  const result = await provider.probe('Steps', day, 'old.source');
  assert.equal(result.records, 2);
  assert.equal(result.samsung, true);
  assert.equal(result.aggregate, true);
  assert.equal(result.filteredEmpty, true);
  assert.equal((await provider.readDay('Steps', day)).value, 123456);
  assert.equal(P.errorCode(await provider.readDay('Steps', { ...day, end: day.start }).catch(error => error)), 'invalid-range');
  const { report } = require('../src/health/diagnostics');
  const text = report({ probes: { Steps: result }, error: 'RAW PRIVATE ERROR' }, { lastDataSync: at(10) }, 'development-client');
  assert.match(text, /Environment Custom development client/);
  assert.match(text, /Granted read types unchecked/);
  assert.match(text, /records 2; Samsung Health observed yes/);
  assert.doesNotMatch(text, /98765|45678|123456|other.app|RAW PRIVATE ERROR/);
});

test('sync prioritizes Steps, retains partial failures and distinguishes empty reads from data', async () => {
  const calls = [];
  const found = { value: 0, origins: [P.samsung] };
  const provider = { permissions: async () => ['SleepSession', 'Steps'], async readDay(type) {
    calls.push(type);
    if (type === 'SleepSession') throw Error('access denied');
    return found;
  } };
  const result = await P.synchronize(provider, H.daysEnding(at(10), 1), null);
  assert.deepEqual(calls, ['Steps', 'SleepSession']);
  assert.deepEqual(result.errors, { SleepSession: 'permission' });
  const previous = { buckets: {} };
  const empty = H.reconcile(previous, { granted: ['Steps'], updates: { Steps: { [date]: { value: null } } }, failed: [] }, at(10));
  assert.equal(empty.lastDataSync, undefined);
  assert.equal(empty.lastRead.dataDays, 0);
  const withData = H.reconcile(empty, result, at(11));
  assert.equal(withData.lastDataSync, at(11));
  assert.equal(withData.lastRead.dataDays, 1);
});

test('OS grants and profile consent are separate and optional denied metrics never block Steps', () => {
  const { permissionPlan } = require('../src/health/permissions');
  assert.deepEqual(permissionPlan([], ['Steps']), { allowed: [], missing: [], status: 'choose' });
  assert.deepEqual(permissionPlan(['Steps','SleepSession'], ['Steps']), {
    allowed: ['Steps'], missing: ['SleepSession'], status: 'partial',
  });
  assert.equal(permissionPlan(['Steps'], []).status, 'permission');
  assert.equal(permissionPlan(['Steps'], ['Steps']).status, 'connected');
});

test('permission refresh trusts fresh Android objects over permission-dialog results', async () => {
  const { requestAndRefresh } = require('../src/health/permissions');
  let actual = [
    { accessType: 'read', recordType: 'Steps' },
    { accessType: 'write', recordType: 'SleepSession' },
    { accessType: 'read', recordType: 'StepCount' },
  ];
  let requests = 0;
  const provider = P.createProvider({ OS: 'android', Version: 34 }, () => ({
    getSdkStatus: async () => 3, initialize: async () => true,
    getGrantedPermissions: async () => actual,
    requestPermission: async payload => {
      requests++;
      assert.deepEqual(payload, [{ accessType: 'read', recordType: 'Steps' }]);
      return [];
    },
  }));
  await provider.inspect();
  const refresh = await requestAndRefresh(provider, ['Steps']);
  assert.equal(requests, 1);
  assert.deepEqual(refresh.returned, []);
  assert.deepEqual(refresh.actual.granted, ['Steps']);
  assert.deepEqual(refresh.actual.raw, actual);
  assert.ok(refresh.actual.at > 0);
  actual = actual.slice(1);
  assert.deepEqual((await provider.permissionSnapshot()).granted, []);
});

test('foreground return queues exactly one fresh permission check behind a running request', () => {
  const { createRefreshGate } = require('../src/health/permissions');
  const gate = createRefreshGate();
  assert.equal(gate.start(false), true);
  assert.equal(gate.start(true), false);
  assert.equal(gate.start(true), false);
  assert.equal(gate.finish(), true);
  assert.equal(gate.start(true), true);
  assert.equal(gate.finish(), false);
});
