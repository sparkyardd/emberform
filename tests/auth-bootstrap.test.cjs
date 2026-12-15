const test = require('node:test');
const assert = require('node:assert/strict');
const { bootstrapAuthState } = require('../.test-dist/lib/auth/auth-bootstrap.js');

function createAuthHarness() {
  let listener;
  let resolveSession;
  let rejectSession;
  let unsubscribed = false;
  const client = {
    auth: {
      onAuthStateChange(callback) {
        listener = callback;
        return { data: { subscription: { unsubscribe() { unsubscribed = true; } } } };
      },
      getSession() {
        return new Promise((resolve, reject) => {
          resolveSession = resolve;
          rejectSession = reject;
        });
      },
    },
  };
  return {
    client,
    emit(event, session) { listener(event, session); },
    resolveSession,
    rejectSession,
    get unsubscribed() { return unsubscribed; },
    settleSession(value) { resolveSession(value); },
  };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

test('does not expose a transient INITIAL_SESSION null before persisted session restoration', async () => {
  const harness = createAuthHarness();
  const users = [];
  const dispose = bootstrapAuthState(harness.client, {
    onUser: (user) => users.push(user),
    onPasswordRecovery() {},
  });

  harness.emit('INITIAL_SESSION', null);
  assert.deepEqual(users, []);

  const user = { id: 'user-1', email: 'person@example.com' };
  harness.settleSession({ data: { session: { user } }, error: null });
  await tick();

  assert.deepEqual(users, [user]);
  dispose();
});

test('a newer SIGNED_IN event wins over a late initial session result', async () => {
  const harness = createAuthHarness();
  const users = [];
  const dispose = bootstrapAuthState(harness.client, {
    onUser: (user) => users.push(user),
    onPasswordRecovery() {},
  });

  const user = { id: 'user-2', email: 'new@example.com' };
  harness.emit('SIGNED_IN', { user });
  harness.settleSession({ data: { session: null }, error: null });
  await tick();

  assert.deepEqual(users, [user]);
  harness.emit('SIGNED_OUT', null);
  assert.deepEqual(users, [user, null]);
  dispose();
});

test('password recovery events are preserved during auth bootstrap', () => {
  const harness = createAuthHarness();
  let recoveryCount = 0;
  const dispose = bootstrapAuthState(harness.client, {
    onUser() {},
    onPasswordRecovery() { recoveryCount += 1; },
  });

  harness.emit('PASSWORD_RECOVERY', { user: { id: 'user-3' } });
  assert.equal(recoveryCount, 1);
  dispose();
});

test('unmounting prevents a pending session lookup from updating the UI', async () => {
  const harness = createAuthHarness();
  const users = [];
  const dispose = bootstrapAuthState(harness.client, {
    onUser: (user) => users.push(user),
    onPasswordRecovery() {},
  });

  dispose();
  harness.settleSession({
    data: { session: { user: { id: 'late-user' } } },
    error: null,
  });
  await tick();

  assert.deepEqual(users, []);
  assert.equal(harness.unsubscribed, true);
});

test('home waits for the restored session instead of rendering auth from the initial event', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const home = fs.readFileSync(path.join(__dirname, '../app/page.tsx'), 'utf8');

  assert.match(home, /bootstrapAuthState\(db/);
  assert.match(home, /if \(user === undefined\)[\s\S]*?className="spinner"/);
  assert.doesNotMatch(home, /db\.auth\.onAuthStateChange/);
});


test('does not publish a guest state until both the persisted read and INITIAL_SESSION are complete', async () => {
  const harness = createAuthHarness();
  const users = [];
  const dispose = bootstrapAuthState(harness.client, {
    onUser: (user) => users.push(user),
    onPasswordRecovery() {},
  });

  harness.settleSession({ data: { session: null }, error: null });
  await tick();
  assert.deepEqual(users, []);

  harness.emit('INITIAL_SESSION', null);
  assert.deepEqual(users, [null]);
  dispose();
});

test('a restored INITIAL_SESSION user cannot be replaced by a later null getSession snapshot', async () => {
  const harness = createAuthHarness();
  const users = [];
  const dispose = bootstrapAuthState(harness.client, {
    onUser: (user) => users.push(user),
    onPasswordRecovery() {},
  });

  const user = { id: 'restored-user', email: 'restored@example.com' };
  harness.emit('INITIAL_SESSION', { user });
  harness.settleSession({ data: { session: null }, error: null });
  await tick();

  assert.deepEqual(users, [user]);
  dispose();
});

test('a user found by getSession cannot be overwritten by a late null INITIAL_SESSION event', async () => {
  const harness = createAuthHarness();
  const users = [];
  const dispose = bootstrapAuthState(harness.client, {
    onUser: (user) => users.push(user),
    onPasswordRecovery() {},
  });

  const user = { id: 'session-user', email: 'session@example.com' };
  harness.settleSession({ data: { session: { user } }, error: null });
  await tick();
  harness.emit('INITIAL_SESSION', null);

  assert.deepEqual(users, [user]);
  dispose();
});

test('the auth bootstrap view is neutral and does not render the auth page layout', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const home = fs.readFileSync(path.join(__dirname, '../app/page.tsx'), 'utf8');
  const loadingBranch = home.match(/if \(user === undefined\) \{([\s\S]*?)\n  \}/);

  assert.ok(loadingBranch, 'missing auth bootstrap loading branch');
  assert.match(loadingBranch[1], /center-state auth-bootstrap/);
  assert.match(loadingBranch[1], /className="spinner"/);
  assert.doesNotMatch(loadingBranch[1], /AuthBrandAside|auth-panel|className="auth"/);
});


test('a late INITIAL_SESSION snapshot cannot overwrite a newer SIGNED_OUT event', async () => {
  const harness = createAuthHarness();
  const users = [];
  const dispose = bootstrapAuthState(harness.client, {
    onUser: (user) => users.push(user),
    onPasswordRecovery() {},
  });

  harness.emit('SIGNED_OUT', null);
  harness.emit('INITIAL_SESSION', {
    user: { id: 'stale-user', email: 'stale@example.com' },
  });
  harness.settleSession({
    data: { session: { user: { id: 'stale-user', email: 'stale@example.com' } } },
    error: null,
  });
  await tick();

  assert.deepEqual(users, [null]);
  dispose();
});
