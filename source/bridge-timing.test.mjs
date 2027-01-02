import test from 'node:test';
import assert from 'node:assert/strict';
import { bridgeTiming } from './bridge-timing.mjs';

const page = '/bridge/action-bridge';
const record = '/record.json';
const get = (id, file, at, end = at) => ({ id, file, at, end, status: 200 });
const trace = (resources, approved = ['a', 'b']) => ({
  calls: [{ turn: 1, ms: 0 }, { turn: 2, ms: 30 }],
  answers: [{ ms: 20 }, { ms: 40 }],
  decisions: approved.map(id => ({ id, permit: true, ms: 2 })),
  resources,
});

test('splits two connections per site in observation order despite ties and interleaving', () => {
  const row = trace([
    get('a', page, 5, 8),
    get('b', page + '.html', 5, 7),
    get('a', '/runtime/action-bridge.js', 5, 9),
    get('b', '/record.js', 5, 8),
    get('a', record, 5, 19),
    get('a', '/bridge/bridge-actions.js', 5, 19),
    get('a', page + '.html', 5, 6),
    get('b', page, 5),
    get('b', '/bridge/agent-manifest.json', 5, 10),
    get('a', '/bridge/bridge-actions.js', 5, 11),
    get('b', record, 5, 19),
    get('a', record, 5, 19),
  ]);

  assert.deepEqual(bridgeTiming(row), {
    count: 12,
    perSite: {
      a: { frames: [{ fileCount: 2, spanMs: 4 }, { fileCount: 2, spanMs: 6 }], records: 2 },
      b: { frames: [{ fileCount: 2, spanMs: 3 }, { fileCount: 2, spanMs: 5 }], records: 1 },
    },
  });
});

test('rejects a denied site and contact before consent', () => {
  const denied = trace([get('b', record, 5)], ['a']);
  denied.decisions.push({ id: 'b', permit: false, ms: 2 });
  assert.throws(() => bridgeTiming(denied), /unapproved site/i);
  assert.throws(() => bridgeTiming(trace([get('a', page, 1)])), /before consent/i);
});

test('nulls spans for missing, late, or failed responses and allows a page-only frame', () => {
  const row = trace([
    get('a', page, 5),
    { ...get('a', '/record.js', 6), end: null },
    get('a', page, 8),
    { ...get('a', '/bridge/agent-manifest.json', 9), status: 500 },
    get('a', page, 11),
    get('a', '/runtime/action-bridge.js', 12, 21),
    get('a', page, 18, 19),
  ], ['a']);
  assert.deepEqual(bridgeTiming(row).perSite.a.frames, [
    { fileCount: 2, spanMs: null },
    { fileCount: 2, spanMs: null },
    { fileCount: 2, spanMs: null },
    { fileCount: 1, spanMs: 1 },
  ]);
});

test('excludes later approvals and requests and ignores non-GET entries', () => {
  const row = trace([
    get('a', page, 5),
    { ...get('a', '/record.js', 6, 19), method: 'POST' },
    get('a', '/runtime/action-bridge.js', 32, 33),
    get('a', record, 33),
    get('later', page, 34),
    get('unapproved', record, 35),
  ], ['a']);
  row.decisions.push({ id: 'later', ms: 31, permit: true });
  assert.deepEqual(bridgeTiming(row), {
    count: 1,
    perSite: { a: { frames: [{ fileCount: 1, spanMs: 0 }], records: 0 } },
  });
});

test('fixed guide includes contacts between consent and the first analyst call',()=>{
 const row=trace([get('a',record,3)]);
 row.guideStartMs=0;
 row.calls[0].ms=8;
 assert.equal(bridgeTiming(row).perSite.a.records,1);
 row.resources.push(get('b',page,1));
 assert.throws(()=>bridgeTiming(row),/before consent/);
});
