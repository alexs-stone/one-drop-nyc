import assert from 'node:assert/strict';
import test from 'node:test';
import { reserve } from './budget.mjs';

function fakeStorage() {
  const entries = new Map();
  let inTransaction = false;
  return {
    entries,
    kv: {
      get(key) {
        assert.ok(inTransaction);
        return structuredClone(entries.get(key));
      },
      put(key, value) {
        assert.ok(inTransaction);
        entries.set(key, structuredClone(value));
      },
    },
    transactionSync(callback) {
      assert.equal(inTransaction, false);
      inTransaction = true;
      try {
        return callback();
      } finally {
        inTransaction = false;
      }
    },
  };
}

const allowed = { allowed: true, retryAfter: 0 };

test('a client can use 40 calls at once and rejections do not consume the shared quota', () => {
  const storage = fakeStorage();
  for (let i = 0; i < 40; i++) {
    assert.deepEqual(reserve(storage, 0, 'a'), allowed);
  }
  assert.deepEqual(reserve(storage, 0, 'a'), { allowed: false, retryAfter: 3600 });
  assert.deepEqual(reserve(storage, 0, 'b'), allowed);
  assert.equal(storage.entries.get('budget').count, 41);
});

test('rolling hour releases each call only after its individual expiry', () => {
  const storage = fakeStorage();
  for (let i = 0; i < 40; i++) {
    assert.deepEqual(reserve(storage, i * 1000, 'a'), allowed);
  }
  assert.deepEqual(reserve(storage, 120_001, 'a'), { allowed: false, retryAfter: 3480 });
  assert.deepEqual(reserve(storage, 3_599_999, 'a'), { allowed: false, retryAfter: 1 });
  assert.deepEqual(reserve(storage, 3_600_000, 'a'), allowed);
  assert.deepEqual(reserve(storage, 3_600_000, 'a'), { allowed: false, retryAfter: 1 });
  assert.deepEqual(reserve(storage, 3_601_000, 'a'), allowed);
});

test('daily cap resets at UTC midnight and rolling limits survive midnight', () => {
  const storage = fakeStorage();
  const midnight = Date.UTC(2026, 0, 2);
  for (let i = 0; i < 200; i++) {
    assert.deepEqual(reserve(storage, midnight - 1, i < 40 ? 'a' : String(i)), allowed);
  }
  assert.deepEqual(reserve(storage, midnight - 1, 'new'), { allowed: false, retryAfter: 1 });
  assert.deepEqual(reserve(storage, midnight, 'a'), { allowed: false, retryAfter: 3600 });
  for (let i = 0; i < 200; i++) {
    assert.deepEqual(reserve(storage, midnight, 'new-' + i), allowed);
  }
  assert.equal(storage.entries.size, 1);
  assert.equal(storage.entries.get('budget').recent.length, 400);
  assert.deepEqual(reserve(storage, midnight + 1, 'a'), { allowed: false, retryAfter: 86_400 });
  assert.deepEqual(reserve(storage, midnight + 86_400_000, 'a'), allowed);
  assert.equal(storage.entries.get('budget').recent.length, 1);
});

test('raising the rolling limit keeps prior usage and the global daily ceiling', () => {
  const storage = fakeStorage();
  storage.entries.set('budget', { day: 0, count: 180, recent: Array.from({length: 20}, (_, i) => [i, 'prior']) });
  for(let i=0; i<20; i++) assert.deepEqual(reserve(storage, 100+i, 'prior'), allowed);
  assert.equal(storage.entries.get('budget').recent.length, 40);
  assert.equal(storage.entries.get('budget').count, 200);
  assert.deepEqual(reserve(storage, 1000, 'other'), { allowed: false, retryAfter: 86399 });
});

test('review limits reuse current counters and reject unsafe overrides',()=>{
 const db=fakeStorage();
 assert(reserve(db,1,'a').allowed);
 assert(!reserve(db,2,'a',{hourly:1}).allowed);
 assert(!reserve(db,3,'b',{daily:1}).allowed);
 for(let i=1;i<40;i++)assert(reserve(db,4,'a').allowed);
 assert(!reserve(db,5,'a',{hourly:99999}).allowed);
 assert(reserve(db,6,'a',{hourly:41}).allowed);
});
