import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, canRead } from '../agent/progress.mjs';

const through = (...events) => events.reduce((state, event) => advance(state, event), undefined);
const event = (type, extra = {}) => ({ type, turn: 's1', id: 'street', ...extra });

test('same-turn station remains readable while recording', () => {
  const state = through(
    { type: 'start', turn: 's1' },
    event('plan'), event('ask'), event('allow'), event('record'),
  );
  assert.equal(state.rows.street.state, 'record');
  assert.equal(canRead(state, 'street'), true);
});

test('completed and withdrawn stations cannot be read', () => {
  const completed = through(
    { type: 'start', turn: 's1' },
    event('plan'), event('ask'), event('allow'), event('record'),
    event('answer', { summary: 'Ready' }),
    { type: 'end', turn: 's1' },
  );
  assert.equal(canRead(completed, 'street'), false);

  const withdrawn = through(
    { type: 'start', turn: 's1' },
    event('plan'), event('ask'), event('allow'), event('record'), event('withdraw'),
  );
  assert.equal(withdrawn.rows.street.state, 'withdraw');
  assert.equal(canRead(withdrawn, 'street'), false);
});

test('progress summary removes long URLs and keeps useful text', () => {
  const longUrl = `https://archive.example/${'x'.repeat(100)}`;
  const state = through(
    { type: 'start', turn: 's1' },
    event('plan'), event('ask'), event('allow'), event('record'),
    event('answer', { summary: `Population: 12,345; source ${longUrl}` }),
  );
  assert.equal(state.rows.street.summary, 'Population: 12,345; source');
});
