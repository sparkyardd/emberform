const test = require('node:test');
const assert = require('node:assert/strict');
const { LatestSaveQueue } = require('../.test-dist/lib/editor/save-queue.js');

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

test('serializes writes and skips queued snapshots made obsolete', async () => {
  const queue = new LatestSaveQueue();
  const firstGate = deferred();
  const events = [];
  const first = queue.enqueue(async () => {
    events.push('first:start');
    const value = await firstGate.promise;
    events.push('first:end');
    return value;
  });
  await Promise.resolve();
  const second = queue.enqueue(async () => {
    events.push('second:start');
    return 2;
  });
  const latest = queue.enqueue(async () => {
    events.push('latest:start');
    return 3;
  });
  assert.equal(queue.isBusy, true);
  firstGate.resolve(1);

  const firstResult = await first.promise;
  const secondResult = await second.promise;
  const latestResult = await latest.promise;
  assert.equal(firstResult.status, 'superseded');
  assert.equal(secondResult.status, 'skipped');
  assert.deepEqual(latestResult, { status: 'saved', version: latest.version, value: 3 });
  assert.deepEqual(events, ['first:start', 'first:end', 'latest:start']);
  assert.equal(queue.isBusy, false);
});

test('can invalidate a queued write before it starts', async () => {
  const queue = new LatestSaveQueue();
  const gate = deferred();
  const started = [];
  const blocker = queue.enqueue(async () => {
    await gate.promise;
    return true;
  });
  const obsolete = queue.enqueue(async () => {
    started.push('obsolete');
    return true;
  });
  queue.invalidate();
  gate.resolve();
  await blocker.promise;
  const result = await obsolete.promise;
  assert.equal(result.status, 'skipped');
  assert.deepEqual(started, []);
});
