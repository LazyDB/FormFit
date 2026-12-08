import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { healthEnvironment, healthProvider, healthRuntime } from './native';
const { readWindows, reconcile } = require('./model');
const { errorDetails, issue, synchronize, samsung } = require('./provider');

const { permissionPlan, createRefreshGate, requestAndRefresh } = require('./permissions');

export function useHealth(owner, health, commit) {
  const [state, setState] = useState({});
  const [busy, setBusy] = useState(false);
  const epoch = health?.epoch;
  const current = useRef(null);
  const [gate] = useState(createRefreshGate);
  current.current = { owner, health, commit };
  const diagnostics = state.owner === owner && state.epoch === epoch ? state : {};
  const status = diagnostics.status || 'checking';

  async function run({ full = false, selection, foreground = false, probe, stepsOnly = false } = {}) {
    const snapshot = current.current;
    const token = { owner: snapshot.owner, epoch: snapshot.health?.epoch };
    const same = () => current.current.owner === token.owner && current.current.health?.epoch === token.epoch;
    const patch = fields => {
      if (same()) setState(previous => ({
        ...(previous.owner === token.owner && previous.epoch === token.epoch ? previous : {}),
        ...token, ...fields,
      }));
    };
    if (!gate.start(foreground)) return;
    setBusy(true);
    let requesting = false;
    try {
      const inspection = await healthProvider.inspect();
      patch({ inspection, status: inspection.status, failure: inspection.failure || null, ...(!probe && { error: null }) });
      if (!same() || inspection.status !== 'available') return;
      let actual = await healthProvider.permissionSnapshot();
      if (!same()) return;
      const showGrants = snapshot => patch({ granted: snapshot.granted, actual: snapshot });
      showGrants(actual);
      if (!snapshot.health) return;
      const enabled = selection ?? snapshot.health.enabled ?? [];
      const requested = (probe === 'Steps' || stepsOnly ? ['Steps'] : selection ?? []).filter(type => !actual.granted.includes(type));
      if (selection !== undefined || probe === 'Steps') {
        patch({ requested, requestResult: { state: requested.length ? 'pending' : 'already-set', granted: [] } });
        if (requested.length) {
          requesting = true;
          const result = await requestAndRefresh(healthProvider, requested);
          actual = result.actual;
          const failure = result.error ? errorDetails(result.error, 'configuration') : null;
          patch({ requestResult: {
            state: requested.every(type => actual.granted.includes(type)) ? 'granted' : failure?.category || 'partial-or-denied',
            granted: result.returned,
          }, ...(failure && { failure }) });
          requesting = false;
        }
      }
      if (!same()) return;
      showGrants(actual);
      const access = permissionPlan(enabled, actual.granted);
      patch({ status: access.status });
      const relevant = access.allowed;
      const now = Date.now();
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const changedZone = snapshot.health.zone && snapshot.health.zone !== zone;
      const commitResult = result => snapshot.commit(token.epoch, value => reconcile({
        ...value, enabled, zone, ...(changedZone && { buckets: {}, lastSync: null, lastDataSync: null }),
      }, result, now));
      // Persist choices and invalidate revoked data before starting a read. Returning
      // from Android's consent screen can briefly leave React Native backgrounded.
      const addedGrant = relevant.some(type => !snapshot.health.granted.includes(type));
      if (selection !== undefined || relevant.length !== snapshot.health.granted.length || addedGrant || changedZone) {
        commitResult({ granted: relevant, updates: {}, failed: snapshot.health.failed || [], errors: snapshot.health.syncErrors || {} });
      }
      if (probe) {
        if (probe === 'Steps') {
          if (!actual.granted.includes('Steps')) throw issue('permission');
          const [today] = readWindows(now, 1);
          const total = await healthProvider.stepsToday(today);
          patch({ probes: { ...diagnostics.probes, Steps: { result: total.value == null ? 'no-records' : 'data', aggregate: true,
            sources: total.origins, samsung: total.origins.includes(samsung) } } });
        } else {
          const type = probe === 'steps-sources' ? 'Steps' : probe;
          if (!actual.granted.includes(type)) throw issue('permission');
          if (!enabled.includes(type)) throw issue('choose');
          const windows = readWindows(now, 7);
          const result = await healthProvider.probe(type, { start: windows[0].start, end: new Date(now).toISOString() }, snapshot.health.stepOrigin);
          patch({ probes: { ...diagnostics.probes, [probe]: result } });
        }
        return;
      }
      if (!relevant.length) return;
      const lacksCoverage = relevant.some(type => !Object.keys(snapshot.health.buckets?.[type] || {}).length);
      const throttled = foreground && (!snapshot.health.auto || !changedZone && !addedGrant && !lacksCoverage && now - snapshot.health.lastSync < 5 * 60 * 1000);
      if (throttled) return;
      const count = full || selection || addedGrant || changedZone || lacksCoverage || !snapshot.health.lastSync ? 14 : 2;
      const result = await synchronize(healthProvider, readWindows(now, stepsOnly ? 1 : count), stepsOnly ? null : snapshot.health.stepOrigin,
        () => same() && AppState.currentState !== 'background', stepsOnly ? ['Steps'] : enabled, actual.granted);
      if (!same() || !result) return;
      if (result.actual) showGrants(result.actual);
      const resultingAccess = permissionPlan(enabled, result.actual?.granted ?? actual.granted);
      commitResult(stepsOnly ? { ...result, granted: resultingAccess.allowed } : result);
      patch({
        status: Object.keys(result.updates).length ? resultingAccess.status : result.failed.length ? 'error' : resultingAccess.status,
        failure: Object.values(result.failures)[0] || null,
      });
    } catch (error) {
      const failure = errorDetails(error, requesting ? 'configuration' : 'retrieval');
      if (probe) patch({ probes: { ...diagnostics.probes, [probe]: { result: failure.category, failure } } });
      else patch({ status: 'error', error: failure.category, failure,
        ...(requesting && { requestResult: { state: failure.category, granted: [] } }) });
    } finally {
      setBusy(false);
      if (gate.finish() && AppState.currentState === 'active') setTimeout(() => run({ foreground: true }), 0);
    }
  }

  useEffect(() => {
    if (!owner) return;
    run({ foreground: true });
    const listener = AppState.addEventListener('change', value => {
      if (value === 'active') run({ foreground: true });
    });
    return () => listener.remove();
  }, [owner, epoch]);

  return { status, busy, environment: healthEnvironment, runtime: healthRuntime, diagnostics, refresh: run, probe: type => run({ probe: type }),
    enableSteps: () => run({ selection: [...new Set([...(current.current.health?.enabled || []), 'Steps'])], stepsOnly: true }),
    hourly: (day, source) => healthProvider.hourly({
      ...day, end: new Date(Math.min(Date.parse(day.end), Date.now())).toISOString(),
    }, source),
    settings: async () => {
      try { await healthProvider.settings(); }
      catch (error) { setState(previous => ({ ...previous, owner, epoch, failure: errorDetails(error, 'configuration') })); }
    },
  };
}
