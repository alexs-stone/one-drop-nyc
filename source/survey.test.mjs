// Node builtin tests for survey.mjs, synthetic fixtures only
import test from 'node:test';
import assert from 'node:assert/strict';
import { locations, nearest, summary } from './survey.mjs';

const rows = [
  { id: 8, x: -2, y: 3, depthCm: 40 },
  { id: 2, x: 1, y: -1, depthCm: 10 },
  { id: 5, x: -2, y: 3, depthCm: 30 },
  { id: 4, x: 1, y: 1, depthCm: 20 },
];

test('locations preserve first appearance and sort records without merging distinct coordinates', () => {
  const before = structuredClone(rows);
  assert.deepEqual(locations(rows), [
    { x: -2, y: 3, rows: [rows[2], rows[0]] },
    { x: 1, y: -1, rows: [rows[1]] },
    { x: 1, y: 1, rows: [rows[3]] },
  ]);
  assert.deepEqual(rows, before);
  const alt = { ...rows[2], y: 7 };
  assert.deepEqual(locations([...rows, alt]).map(g => g.y), [3, -1, 1, 7]);
});

test('nearest returns Euclidean metres and keeps the first location on a tie', () => {
  const result = nearest(rows, 0, 0);
  assert.deepEqual(result, { x: 1, y: -1, rows: [rows[1]], metres: Math.sqrt(2) });
  assert.equal(nearest([{ id: 1, x: -3, y: 4, depthCm: 1 }], 0, 0).metres, 5);
});

test('summary counts original rows, reports places, and uses an unrounded median', () => {
  assert.deepEqual(summary(rows), {
    count: 4, places: 3, low: 10, high: 40, median: 25,
  });
  assert.deepEqual(summary([
    { id: 1, x: 0, y: 0, depthCm: -9 },
    { id: 2, x: 0, y: 0, depthCm: 2 },
    { id: 3, x: 0, y: 0, depthCm: 4 },
  ]), { count: 3, places: 1, low: -9, high: 4, median: 2 });
});

test('empty inputs return empty locations, null nearest, and null summary', () => {
  assert.deepEqual(locations([]), []);
  assert.equal(nearest([], 0, 0), null);
  assert.equal(summary([]), null);
});
