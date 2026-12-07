const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function elapsed(session, now) {
  return Math.max(0, (session.pausedAt ?? now) - session.started - (session.pausedMs || 0));
}

function remaining(session, now) {
  if (!session) return 0;
  return Math.max(0, session.restRemaining ?? ((session.restUntil || 0) - now));
}

function startRest(session, seconds, now) {
  if (!seconds) return session;
  return { ...session, restUntil: now + seconds * 1000, restRemaining: null, restToken: `${now}-${(session.restCount || 0) + 1}`, restCount: (session.restCount || 0) + 1 };
}

function restAction(session, action, now, delta) {
  const ms = remaining(session, now);
  if (!ms) return session;
  if (action === 'skip') return { ...session, restUntil: 0, restRemaining: null, restToken: null, restPausedWithWorkout: false };
  if (action === 'adjust') {
    const next = clamp(ms + delta * 1000, 0, 600000);
    if (!next) return restAction(session, 'skip', now);
    return session.restRemaining != null ? { ...session, restRemaining: next } : { ...session, restUntil: now + next };
  }
  if (action === 'pause' && session.restRemaining == null) return { ...session, restUntil: 0, restRemaining: ms };
  if (action === 'resume' && session.restRemaining != null && session.pausedAt == null) {
    return { ...session, restUntil: now + ms, restRemaining: null, restPausedWithWorkout: false };
  }
  return session;
}

function togglePause(session, now) {
  if (session.pausedAt != null) {
    const resumed = { ...session, pausedAt: null, pausedMs: (session.pausedMs || 0) + Math.max(0, now - session.pausedAt) };
    return session.restPausedWithWorkout ? restAction(resumed, 'resume', now) : resumed;
  }
  const restPausedWithWorkout = session.restRemaining == null && remaining(session, now) > 0;
  const paused = restPausedWithWorkout ? restAction(session, 'pause', now) : session;
  return { ...paused, pausedAt: now, restPausedWithWorkout };
}

function formatTime(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}:${String(seconds % 60).padStart(2, '0')}` :
    `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

module.exports = { elapsed, remaining, startRest, restAction, togglePause, formatTime };
