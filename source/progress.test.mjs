import assert from 'node:assert/strict';
import test from 'node:test';
import { advance } from '../agent/progress.mjs';

const event = (type, id, summary, turn = 's1') => ({ type, turn, id, summary });
const apply = (state, ...events) => events.reduce(advance, state);

test('interleaved sites only count verified, nonempty answers once', () => {
  const pending = apply(undefined, event('start'), event('plan', 'street'),
    event('plan', 'bay'), event('ask', 'street'), event('ask', 'bay'),
    event('allow', 'street'), event('record', 'street', 'private'));
  assert.deepEqual(pending.rows.street, { state: 'record', summary: '' });
  assert.equal(apply(pending, event('answer', 'bay', 'unverified'),
    event('answer', 'street', '   ')), pending);

  const answered = apply(pending, event('answer', 'street', '  verified  '));
  assert.equal(answered.count, 1);
  assert.deepEqual(answered.rows.street, { state: 'answer', summary: 'verified' });
  assert.equal(apply(answered, event('answer', 'street', 'duplicate'), event('start')), answered);
  assert.equal(pending.count, 0);
});

test('withdraw removes an answer and prevents replay from reviving the site', () => {
  const answered = apply(undefined, event('start'), ...['plan', 'ask', 'allow', 'record', 'answer']
    .map(type => event(type, 'rain', 'verified')));
  const withdrawn = apply(answered, event('withdraw', 'rain'));
  assert.equal(withdrawn.count, 0);
  assert.deepEqual(withdrawn.rows.rain, { state: 'withdraw', summary: '' });
  assert.equal(apply(withdrawn, event('plan', 'rain'), event('record', 'rain'),
    event('answer', 'rain', 'late')), withdrawn);
});

test('end fails unfinished sites and a new turn ignores late events', () => {
  const ended = apply(undefined, event('start'), event('plan', 'drain'),
    event('plan', 'bay'), event('ask', 'bay'), event('deny', 'bay'), event('end'));
  assert.deepEqual(ended, {
    turn: 's1', done: true, count: 0,
    rows: { drain: { state: 'fail', summary: '' }, bay: { state: 'deny', summary: '' } },
  });
  assert.equal(apply(ended, event('plan', 'street')), ended);
  const fresh = apply(ended, event('start', undefined, undefined, 's10'));
  assert.deepEqual(fresh, { turn: 's10', done: false, rows: {}, count: 0 });
  assert.equal(apply(fresh, event('plan', 'street'), event('end')), fresh);
});

test('a replayed start and transcript cannot reinstate a withdrawn answer',()=>{
 const transcript=[event('start'),...['plan','ask','allow','record','answer'].map(type=>event(type,'bay','withdrawn')),event('end')];
 const withdrawn=apply(undefined,...transcript,event('withdraw','bay'));
 assert.equal(withdrawn.count,0);
 const fresh=apply(withdrawn,event('start',undefined,undefined,'s10'));
 assert.equal(apply(fresh,...transcript),fresh);
 assert.equal(apply(fresh,event('start',undefined,undefined,'s9')),fresh);
});

test('long summaries truncate on word boundaries with an ellipsis instead of chopping mid-word', () => {
  const text = 'The sampled peak street depth was 56.01 cm at 10:28:44 EDT on September 20, 2024, recorded at Beach 84th Street by FloodNet (NYU & CUNY). Key limitations are that a single sensor cannot prove drainage connections.';
  const answered = apply(undefined, event('start'), ...['plan', 'ask', 'allow', 'record'].map(t => event(t, 'street')),
    event('answer', 'street', text));
  const summary = answered.rows.street.summary;
  assert(summary.endsWith('…'), summary);
  assert(Array.from(summary).length <= 160, summary);
  assert(!/\bth…$/.test(summary), summary);
  assert(summary.includes('Key limitations are…'), summary);
});
