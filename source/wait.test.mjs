import test from 'node:test';
import assert from 'node:assert/strict';
import { waitStatus } from '../agent/progress.mjs';

const active = (rows = {}) => ({ turn: 's1', done: false, rows });

test('returns blank fields when there is no active turn or it has ended', () => {
  assert.deepEqual(waitStatus(null), { label: '', detail: '' });
  assert.deepEqual(waitStatus(active(), ['rain']), { label: 'Planning', detail: 'Choosing sources for this question.' });
  assert.deepEqual(waitStatus({ ...active(), done: true }), { label: '', detail: '' });
});

test('describes the confirmation and allowed-load stages', () => {
  assert.equal(waitStatus(active({ rain: { state: 'plan' } })).label, 'Review access');
  assert.equal(waitStatus(active({ rain: { state: 'allow' } })).label, 'Reading archives');
});

test('shows reconnect only for an allowed id in recovering', () => {
  const current = active({ rain: { state: 'allow' } });
  assert.equal(waitStatus(current, ['rain']).label, 'Waiting for a record');
  assert.equal(waitStatus(current, ['bay']).label, 'Reading archives');
  assert.equal(waitStatus(active({ rain: { state: 'record' } }), ['rain']).label, 'Record available');
});

test('covers received records, partial failure, and finalizing', () => {
  assert.equal(waitStatus(active({ rain: { state: 'record' } })).label, 'Record available');
  assert.match(waitStatus(active({ rain: { state: 'fail' }, bay: { state: 'allow' } })).detail, /Only verified replies/);
  assert.equal(waitStatus(active({ rain: { state: 'answer' } })).label, 'Finalizing');
});

test('after 15 seconds offers continued work without a countdown', () => {
  const status = waitStatus(active({ rain: { state: 'plan' } }), [], 16);
  assert.match(status.detail, /You can keep exploring/);
  assert.doesNotMatch(status.detail, /seconds remaining|send automatically/i);
  assert.ok(status.label.length <= 28);
  assert.ok(status.detail.length <= 86);
  for (const seconds of [0, 15, 16]) {
    const item = waitStatus(active({ rain: { state: 'allow' } }), [], seconds);
    assert.ok(item.label.length <= 28);
    assert.ok(item.detail.length <= 86);
  }
});

import {explicitLookup} from '../agent/guided.mjs';
test('only scoped two-source lookups skip the source planner', () => {
  const q='Ask City Records and Infrastructure. What was the last street reading at or before 10:54 EDT on Beach 84th on 20 Sep 2024 and which inlet IDs are mapped?';
  assert(explicitLookup(q));
  assert(explicitLookup('Use Infrastructure & City Records: list mapped inlet IDs and give me the latest street sample before 11:18:21 EDT at Beach 84 on 2024-09-20.'));
  for(const other of ['What about Water?',q+' Do not ask City Records.',q.replace('10:54','26:61'),
    q.replace('at or before','after'),q.replace('20 Sep','29 Sep'),q.replace('EDT','GMT'),
    q.replace('84th','81st'),q.replace('street reading','bay reading'),q.replace('Ask ','Do not ask '),
    q.replace('Infrastructure','Water'),q.replace('last','minimum'),q.split('. ')[1]])assert(!explicitLookup(other),other);
});

test('a pending decision overrides progress for an already approved archive',()=>{
 assert.equal(waitStatus(active({street:{state:'ask'},drain:{state:'allow'}}),['drain']).label,'Review access');
});

import {cutoffSelection} from '../agent/intent.mjs';
test('waiting inspection follows the same clock and scope as the final answer',()=>{
 const rows=[['10:30:00',54],['10:40:00',51],['10:55:00',77]];
 for(const [op,n,at] of [['at or before',2,'10:40:00'],['before',1,'10:30:00']]){
  const selected=cutoffSelection('Last street reading '+op+' 10:40 EDT on Beach 84th on 20 Sep 2024?',rows);
  assert.equal(selected.points.length,n);assert(selected.line.includes(at),selected.line);
 }
 assert.deepEqual(cutoffSelection('before 08:30 EDT',rows).points,[]);
 assert.equal(rows.length,3);
});
