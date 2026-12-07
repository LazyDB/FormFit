function createSnapshotWriter(write) {
  let latest;
  let pending = Promise.resolve();

  function enqueue(snapshot) {
    pending = pending.catch(() => {}).then(() => write(snapshot));
    return pending;
  }

  return {
    save(snapshot) {
      latest = snapshot;
      return enqueue(snapshot);
    },
    async flush() {
      while (latest !== undefined) {
        const current = pending;
        try {
          await current;
        } catch (error) {
          if (current !== pending) continue;
          await enqueue(latest);
          continue;
        }
        if (current === pending) return;
      }
    },
  };
}

module.exports = { createSnapshotWriter };
