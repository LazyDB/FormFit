const { types } = require('./model');

function permissionPlan(enabled, grants) {
  const included = types.filter(type => enabled.includes(type));
  const allowed = included.filter(type => grants.includes(type));
  return {
    allowed,
    missing: included.filter(type => !grants.includes(type)),
    status: !included.length ? 'choose' : !allowed.length ? 'permission' :
      allowed.length < included.length ? 'partial' : 'connected',
  };
}

function createRefreshGate() {
  let running = false;
  let foregroundPending = false;
  return {
    start(foreground) {
      if (running) {
        foregroundPending ||= foreground;
        return false;
      }
      running = true;
      return true;
    },
    finish() {
      running = false;
      const refresh = foregroundPending;
      foregroundPending = false;
      return refresh;
    },
  };
}

async function requestAndRefresh(provider, requested) {
  let returned = [], error = null;
  try { returned = await provider.request(requested); }
  catch (failure) { error = failure; }
  const actual = await provider.permissionSnapshot();
  return { returned, actual, error };
}

module.exports = { permissionPlan, createRefreshGate, requestAndRefresh };
