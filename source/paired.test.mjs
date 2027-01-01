import test from 'node:test';
import assert from 'node:assert/strict';
import { compareAt } from './paired.mjs';

test('returns the exact measurement and shared rounded scale', () => {
  assert.deepEqual(compareAt([
    ['08:30:00', 42],
    ['08:31:00', 77],
  ], 1, 0.63), {
    time: '08:31:00',
    observedCm: 77,
    modelCm: 63,
    offsetSeconds: 0,
    exact: true,
    scaleCm: 80,
  });
});

test('chooses the earlier measurement when equally distant', () => {
  const result = compareAt([
    ['08:30:00', 50],
    ['08:32:00', 70],
  ], 1, 0.5);
  assert.equal(result.time, '08:30:00');
  assert.equal(result.offsetSeconds, -60);
  assert.equal(result.exact, false);
});

test('uses a minimum scale of 60 cm and supports the interval endpoint', () => {
  const result = compareAt([['13:30:00', 1]], 300, 0.2);
  assert.equal(result.time, '13:30:00');
  assert.equal(result.scaleCm, 60);
});

test('returns null for invalid values or unsorted points', () => {
  assert.equal(compareAt([], 0, 1), null);
  assert.equal(compareAt([['08:30:00', 10]], -1, 1), null);
  assert.equal(compareAt([['08:30:00', 10]], 0, Infinity), null);
  assert.equal(compareAt([['08:31:00', 10], ['08:30:00', 20]], 0, 1), null);
  assert.equal(compareAt([['08:61:00', 10]], 0, 1), null);
});
