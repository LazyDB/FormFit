const assert = require('node:assert/strict');
const test = require('node:test');
const { createSnapshotWriter } = require('../src/storage');

test('flush waits for the newest queued snapshot without writing an older one', async () => {
  const writes = [];
  let release;
  const firstWrite = new Promise(resolve => { release = resolve; });
  const writer = createSnapshotWriter(async snapshot => {
    writes.push(snapshot);
    if (snapshot === 'first') await firstWrite;
  });
  writer.save('first');
  const flushed = writer.flush();
  writer.save('latest');
  release();
  await flushed;
  assert.deepEqual(writes, ['first', 'latest']);
});

test('flush retries a failed snapshot and rejects if storage is still unavailable', async () => {
  const writes = [];
  const writer = createSnapshotWriter(async snapshot => {
    writes.push(snapshot);
    throw new Error('storage unavailable');
  });
  await assert.rejects(writer.save('latest'), /storage unavailable/);
  await assert.rejects(writer.flush(), /storage unavailable/);
  assert.deepEqual(writes, ['latest', 'latest']);
});
