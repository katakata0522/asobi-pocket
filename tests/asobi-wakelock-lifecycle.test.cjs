const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const appPath = path.join(process.env.ASOBI_GAME_ROOT || 'my-webservice/asobi-pocket', 'js/app.js');
const source = fs.readFileSync(appPath, 'utf8');
const start = source.indexOf('  const WakeLockManager = {');
const end = source.indexOf('  // 安全なタイマー', start);
assert.ok(start >= 0 && end > start, 'WakeLockManager source block must exist');
const managerSource = new vm.Script(source.slice(start, end) + '\nWakeLockManager;', { filename: 'js/app.js' });

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((settle, fail) => { resolve = settle; reject = fail; });
  return { promise, resolve, reject };
}

function screenLock(releasing = Promise.resolve()) {
  return {
    released: false,
    releases: 0,
    release() {
      this.released = true;
      this.releases++;
      return releasing;
    }
  };
}

function manager(request, enabled = true) {
  const writes = [];
  const warnings = [];
  const instance = managerSource.runInNewContext({
    navigator: request ? { wakeLock: { request } } : {},
    Storage: { get: () => enabled, set: (name, value) => writes.push([name, value]) },
    console: { warn: (...args) => warnings.push(args) }
  });
  return { instance, writes, warnings };
}

test('a pending lock is released when its setting is turned off before the browser responds', async () => {
  const pending = deferred();
  const { instance, writes } = manager(() => pending.promise);
  const request = instance.request();
  instance.setEnabled(false);
  const lock = screenLock();
  pending.resolve(lock);
  await request;
  assert.deepEqual(writes, [['asobi_wakelock_enabled', false]]);
  assert.equal(instance.sentinel, null);
  assert.equal(lock.releases, 1);
});

test('a pending lock is released when leaving the game before the browser responds', async () => {
  const pending = deferred();
  const { instance, writes } = manager(() => pending.promise);
  const request = instance.request();
  await instance.release();
  const lock = screenLock();
  pending.resolve(lock);
  await request;
  assert.equal(instance.sentinel, null);
  assert.equal(lock.releases, 1);
  assert.deepEqual(writes, []);
});

test('duplicate pending requests of one generation ask the browser only once', async () => {
  const pending = deferred();
  let calls = 0;
  const { instance } = manager(() => { calls++; return pending.promise; });
  const a = instance.request();
  const b = instance.request();
  const lock = screenLock();
  pending.resolve(lock);
  await Promise.all([a, b]);
  assert.equal(instance.sentinel, lock);
  assert.equal(calls, 1);
});

test('a newer active lock survives a delayed older acquisition', async () => {
  const pending = [deferred(), deferred()];
  let calls = 0;
  const { instance } = manager(() => pending[calls++].promise);
  const a = instance.request();
  await instance.release();
  const b = instance.request();
  const old = screenLock();
  const current = screenLock();
  pending[1].resolve(current);
  await b;
  pending[0].resolve(old);
  await a;
  assert.equal(instance.sentinel, current);
  assert.equal(old.releases, 1);
  assert.equal(current.releases, 0);
});

test('a newer active lock survives the delayed release of an older lock', async () => {
  const pending = deferred();
  const old = screenLock(pending.promise);
  const current = screenLock();
  const locks = [old, current];
  const { instance } = manager(() => Promise.resolve(locks.shift()));
  await instance.request();
  const released = instance.release();
  await instance.request();
  pending.resolve();
  await released;
  assert.equal(instance.sentinel, current);
  assert.equal(old.releases, 1);
  assert.equal(current.releases, 0);
});

test('a normal request and release keep the same behavior', async () => {
  const lock = screenLock();
  let lockType;
  const { instance } = manager(type => { lockType = type; return Promise.resolve(lock); });
  await instance.request();
  assert.equal(lockType, 'screen');
  assert.equal(instance.sentinel, lock);
  await instance.release();
  assert.equal(instance.sentinel, null);
  assert.equal(lock.releases, 1);
});

test('a rejected request can retry on a later user action', async () => {
  const lock = screenLock();
  let calls = 0;
  const { instance, warnings } = manager(() => ++calls === 1
    ? Promise.reject(new Error('Screen wake lock was unavailable')) : Promise.resolve(lock));
  await instance.request();
  assert.equal(instance.sentinel, null);
  await instance.request();
  assert.equal(instance.sentinel, lock);
  assert.equal(warnings.length, 1);
});

test('a browser without the API remains usable', async () => {
  const { instance } = manager(null);
  await instance.request();
  await instance.release();
  assert.equal(instance.sentinel, null);
});

test('an off setting does not request a lock', async () => {
  let calls = 0;
  const { instance } = manager(() => { calls++; return Promise.resolve(screenLock()); }, false);
  await instance.request();
  assert.equal(calls, 0);
  assert.equal(instance.sentinel, null);
});
