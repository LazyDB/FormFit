const { types, normalize, finite } = require('./model');

const unavailableProvider = { availability: async () => 'unavailable', permissions: async () => [] };
const manualProvider = {
  availability: async () => 'manual',
  read: (user, date) => user.days?.[date] ?? null,
};

const samsung = 'com.sec.android.app.shealth';
const messages = {
  'unsupported-android': 'Health Connect requires Android 9 or later. Manual tracking is available.',
  'missing-native': 'Open FormFit Dev or a standalone APK with the Health Connect module included.',
  unavailable: 'Health Connect is unavailable. Check Android Settings and update Android or Google Play services.',
  update: 'Install or update Health Connect through Google Play, then check again.',
  initialization: 'Health Connect was found but could not initialize. Reopen FormFit and check for a Health Connect update.',
  configuration: 'The native Health Connect bridge or permission launcher is misconfigured. Check the installed APK and its read permissions.',
  choose: 'Select measurements for this profile. Android permissions alone do not enable local imports.',
  partial: 'Partially connected. FormFit can sync the selected measurements Android has allowed.',
  connected: 'Connected to Health Connect. Check the read result for data availability.',
  permission: 'Allow FormFit to read this metric in Health Connect → App permissions, then retry.',
  'invalid-range': 'The requested date window is invalid or outside allowed history. Check your phone date and retry.',
  retrieval: 'Health Connect could not read this metric. Check access in Android settings and retry.',
  'no-records': 'Health Connect returned no records for this date range.',
  'no-samsung': 'No Samsung Health records were returned. Allow Samsung Health to write this metric, reopen Samsung Health, then check Health Connect → Data and access.',
};

function issue(code) {
  return Object.assign(new Error(messages[code]), { healthCode: code });
}

function errorCode(error, fallback = 'retrieval') {
  if (Object.hasOwn(messages, error?.healthCode)) return error.healthCode;
  const detail = String(error?.code || '') + ' ' + String(error?.message || '');
  if (/not linked|TurboModuleRegistry|native module.*(missing|not found)|custom build required/i.test(detail)) return 'missing-native';
  if (/delegate|ActivityResult|launcher|manifest|must be declared/i.test(detail)) return 'configuration';
  if (/time.?range|start.?time|end.?time|history (limit|permission)|before.*first grant/i.test(detail)) return 'invalid-range';
  if (/permission|SecurityException|access denied/i.test(detail)) return 'permission';
  return fallback;
}

function errorDetails(error, fallback) {
  const category = errorCode(error, fallback);
  return { category, code: String(error?.code || category), message: String(error?.message || messages[category]) };
}

function range(day) {
  if (!day || !(Date.parse(day.end) > Date.parse(day.start))) throw issue('invalid-range');
  return { operator: 'between', startTime: day.start, endTime: day.end };
}

function readPermissions(list) {
  if (!Array.isArray(list)) throw issue('configuration');
  return [...new Set(list.filter(item => item?.accessType === 'read' && types.includes(item.recordType)).map(item => item.recordType))];
}

function originsOf(values) {
  return [...new Set((values || []).filter(value => typeof value === 'string' && value.length))];
}

function createProvider(platform, load, linked = () => true) {
  let api;
  async function inspect() {
    const result = { native: null, sdk: null, initialized: null, androidApi: platform.OS === 'android' ? Number(platform.Version) : null };
    if (platform.OS !== 'android' || result.androidApi < 28) return { ...result, status: 'unsupported-android' };
    try {
      result.native = linked();
      if (!result.native) return { ...result, status: 'missing-native' };
      api ??= load();
      if (typeof api.getSdkStatus !== 'function' || typeof api.initialize !== 'function') throw issue('configuration');
      result.sdk = await api.getSdkStatus();
      if (result.sdk === 2) return { ...result, status: 'update' };
      if (result.sdk !== 3) return { ...result, status: result.sdk === 1 ? 'unavailable' : 'configuration' };
      result.initialized = (await api.initialize()) === true;
      return { ...result, status: result.initialized ? 'available' : 'initialization' };
    } catch (error) {
      const status = errorCode(error, result.sdk === 3 ? 'initialization' : 'configuration');
      return { ...result, ...(status === 'missing-native' && { native: false }), status, failure: errorDetails(error, status) };
    }
  }

  async function pages(type, day, visit, pageLimit = 50) {
    const timeRangeFilter = range(day);
    const tokens = new Set();
    let pageToken;
    for (let index = 0; index < pageLimit; index++) {
      const page = await api.readRecords(type, { timeRangeFilter, dataOriginFilter: [], ascendingOrder: false, pageSize: 500, ...(pageToken && { pageToken }) });
      if (!Array.isArray(page?.records)) throw issue('configuration');
      for (const item of page.records) visit(item);
      pageToken = page.pageToken;
      if (!pageToken) return false;
      if (tokens.has(pageToken)) throw issue('retrieval');
      tokens.add(pageToken);
    }
    return true;
  }

  async function aggregate(type, day, source) {
    const result = await api.aggregateRecord({ recordType: type, timeRangeFilter: range(day), dataOriginFilter: source ? [source] : [] });
    if (!result || !Array.isArray(result.dataOrigins)) throw issue('configuration');
    const origins = originsOf(result.dataOrigins);
    const total = finite(type === 'Steps' ? result.COUNT_TOTAL : result.DISTANCE?.inMeters);
    return { value: origins.length || total > 0 ? total : null, origins, start: day.start, end: day.end };
  }

  async function permissionSnapshot() {
    const raw = await api.getGrantedPermissions();
    const granted = readPermissions(raw);
    return { granted, raw: raw.filter(item => ['read', 'write'].includes(item?.accessType) && typeof item.recordType === 'string')
      .map(({ accessType, recordType }) => ({ accessType, recordType })), at: Date.now() };
  }

  return {
    inspect,
    permissionSnapshot,
    async availability() {
      const { status } = await inspect();
      return ['unsupported-android', 'missing-native'].includes(status) ? 'unavailable' : status;
    },
    async permissions() {
      return (await permissionSnapshot()).granted;
    },
    async request(selected) {
      return readPermissions(await api.requestPermission(types.filter(type => selected.includes(type)).map(recordType => ({ recordType, accessType: 'read' }))));
    },
    settings() { return api.openHealthConnectSettings(); },
    stepsToday(day) { return aggregate('Steps', day); },
    async probe(type, day, source) {
      if (!['Steps', 'SleepSession'].includes(type)) throw issue('configuration');
      const origins = new Set();
      let records = 0;
      const truncated = await pages(type, day, item => {
        records++;
        if (typeof item?.metadata?.dataOrigin === 'string') origins.add(item.metadata.dataOrigin);
      }, 10);
      const result = type === 'Steps' ? await aggregate(type, day) : null;
      const selected = type === 'Steps' && source ? await aggregate(type, day, source) : null;
      const sources = originsOf([...origins, ...(result?.origins || [])]);
      return {
        records, truncated, sources, samsung: sources.includes(samsung),
        ...(result && { aggregate: result.value != null, filteredEmpty: !!selected && selected.value == null && result.value != null }),
        result: !records && result?.value == null ? 'no-records' : !sources.includes(samsung) ? 'no-samsung' : 'data',
      };
    },
    async hourly(day, source) {
      const timeRangeFilter = range(day);
      const read = async origin => {
        const groups = await api.aggregateGroupByDuration({ recordType: 'Steps', timeRangeFilter,
          timeRangeSlicer: { duration: 'HOURS', length: 1 }, dataOriginFilter: origin ? [origin] : [] });
        return groups.filter(group => group.result.dataOrigins?.length || group.result.COUNT_TOTAL > 0)
          .map(group => ({ start: group.startTime, value: finite(group.result.COUNT_TOTAL) }));
      };
      const hours = await read(source);
      return !hours.length && source ? read(null) : hours;
    },
    async readDay(type, day, source) {
      if (type === 'Steps' || type === 'Distance') {
        const selected = type === 'Steps' ? source : null;
        const result = await aggregate(type, day, selected);
        if (!selected || result.value != null) return result;
        const automatic = await aggregate(type, day);
        return automatic.value == null ? result : { ...automatic, fallback: true };
      }
      const records = new Map();
      const truncated = await pages(type, day, item => {
        const normalized = normalize(type, item);
        if (normalized) records.set(normalized.id, normalized);
      });
      if (truncated) throw issue('retrieval');
      // The cache shares a legacy AsyncStorage snapshot. Bound high-frequency sources so
      // a device that writes one record per sample cannot make that snapshot unreadable.
      const sorted = [...records.values()].sort((a, b) => Date.parse(b.end) - Date.parse(a.end) || a.id.localeCompare(b.id));
      const bounded = [];
      let remaining = 4800;
      for (const record of sorted) {
        const size = JSON.stringify(record).length + 2;
        if (size > remaining) break;
        bounded.push(record);
        remaining -= size;
      }
      return bounded;
    },
  };
}

async function synchronize(provider, days, source, active = () => true, enabled = types, initial) {
  const granted = (initial ?? await provider.permissions()).filter(type => enabled.includes(type));
  const updates = {};
  const failed = [];
  const errors = {};
  const failures = {};
  for (const type of types.filter(type => granted.includes(type))) {
    for (const day of days) {
      if (!active()) return null;
      try {
        const values = await provider.readDay(type, day, source);
        (updates[type] ??= {})[day.date] = values;
      } catch (error) {
        failures[type] ||= errorDetails(error);
        errors[type] ||= failures[type].category;
        if (!failed.includes(type)) failed.push(type);
      }
    }
  }
  if (!active()) return null;
  const actual = provider.permissionSnapshot ? await provider.permissionSnapshot() : null;
  const current = (actual?.granted ?? await provider.permissions()).filter(type => enabled.includes(type));
  for (const type of Object.keys(updates)) if (!current.includes(type)) delete updates[type];
  return { granted: current, updates, failed, errors, failures, actual };
}

module.exports = { createProvider, synchronize, unavailableProvider, manualProvider, messages, issue, errorCode, errorDetails, samsung };
