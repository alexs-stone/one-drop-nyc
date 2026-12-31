import test from 'node:test';
import assert from 'node:assert/strict';
import { timings } from './timing.mjs';

const sample = () => ({
  decisions: [
    { id: 'a', permit: true, ms: 1 },
    { id: 'denied', permit: false, ms: 2 },
  ],
  resources: [
    ...['agent-manifest','water.network','links'].map((name,i)=>({
      id:'a',file:'/'+name+'.json',at:3+i,end:6+i,status:200
    })),
    { id: 'a', file: '/record.json', at: 7, end: 10, status: 200 },
    { id: 'denied', file: '/record.json', at: 1, end: 100, status: 200 },
    { id: 'a', file: '/record.json', at: 41, end: 43, status: 200 },
  ],
  calls: [
    { ms: 0, end: 9, turn: 1, archive: false },
    { ms: 12, end: 19, turn: 1, archive: true },
    { ms: 19, end: 24, turn: 1, archive: true },
    { ms: 25, end: 29, turn: 1, archive: false },
    { ms: 40, end: 44, turn: 2, archive: true },
  ],
  answers: [{ ms: 35 }, { ms: 50 }],
});

test('calculates phases, half-open archive peak, and approved per-site reads', () => {
  assert.deepEqual(timings(sample()), {
    elapsedMs: 35,
    planningMs: 9,
    archivesMs: 16,
    synthesisMs: 10,
    peak: 1,
    deliveredMs: 10,
    perSite: { a: { metadataMs: 5, recordMs: 3 } },
  });
});

test('returns null when no approved successful record read exists', () => {
  const row = sample();
  row.resources = row.resources.filter((resource) => resource.id !== 'a' || resource.file !== '/record.json');
  assert.equal(timings(row).deliveredMs, null);
});

test('rejects fewer than two non-archive calls instead of returning a quick result', () => {
  const row = sample();
  row.calls = row.calls.filter((call) => call.archive || call.turn !== 1 || call.ms === 0);
  assert.throws(() => timings(row), RangeError);
});

test('rejects overlapping non-archive calls', () => {
  const row = sample();
  row.calls.find((call) => call.turn === 1 && call.ms === 25).ms = 8;
  assert.throws(() => timings(row), RangeError);
});

test('ignores rejected and second-turn activity in per-site timing and peak', () => {
  const result = timings(sample());
  assert.equal(Object.hasOwn(result.perSite, 'denied'), false);
  assert.equal(result.peak, 1);
});

test('an absent approved station cannot appear to be a complete response',()=>{
 const row=sample();
 row.decisions.push({id:'empty',ms:5,permit:true});
 assert.equal(timings(row).deliveredMs,null);
 assert.deepEqual(timings(row).perSite.empty,{metadataMs:null,recordMs:null});
 row.resources[0].at=0;
 assert.throws(()=>timings(row),/before consent/);
});
