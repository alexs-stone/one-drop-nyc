import test from 'node:test';
import assert from 'node:assert/strict';
import { createGrid } from './grid.mjs';

function make(width, height, cells, unit = 1) {
  const mask = new Uint8Array(width * height);
  for (const [x, y] of cells) mask[y * width + x] = 1;
  return createGrid({ width, height, mask, unit });
}

function near(actual, expected, epsilon = 1e-7) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} is not near ${expected}`);
}

test('open recognizes walkable cells and rejects obstacles and outside points', () => {
  const g = make(3, 2, [[0, 0], [2, 1]]);
  assert.equal(g.open(0, 0), true);
  assert.equal(g.open(2, 1), true);
  assert.equal(g.open(1, 0), false);
  assert.equal(g.open(-0.6, 0), false);
  assert.equal(g.open(3, 0), false);
});

test('nearest searches the whole map and returns null when no cell is open', () => {
  const g = make(4, 2, [[3, 1]]);
  const p = g.nearest(0,0);assert(g.open(...p));near(p[0],2.5);near(p[1],.5);
  assert.equal(make(2, 2, []).nearest(0, 0), null);
  assert.equal(createGrid({ width: 0, height: 0, mask: new Uint8Array(), unit: 1 }).nearest(0, 0), null);
});

test('move applies unobstructed displacement in meters', () => {
  const g = make(8, 6, Array.from({ length: 48 }, (_, i) => [i % 8, Math.floor(i / 8)]), 2);
  assert.deepEqual(g.move(2, 2, 3, -1), [5, 1]);
});

test('move stops at a thin wall instead of tunneling through it', () => {
  const cells = [];
  for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) if (x !== 2) cells.push([x, y]);
  const p = make(5, 7, cells).move(0, 3, 4, 0);
  assert.ok(p[0] < 2, `crossed wall: ${p}`);
  near(p[1], 3);
});

test('move slides along a wall for an arbitrary angled displacement', () => {
  const cells = [];
  for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) if (x !== 2) cells.push([x, y]);
  const p = make(5, 7, cells).move(0, 2, 4, 1.3);
  assert.ok(p[0] < 2, `crossed wall: ${p}`);
  assert.ok(p[1] > 2.8, `did not slide along wall: ${p}`);
});

test('move cannot pass diagonally between two touching blocked corners', () => {
  const g = make(2, 2, [[0, 0], [1, 1]]);
  const p = g.move(0, 0, 1, 1);
  assert.ok(p[0] < 1 && p[1] < 1, `passed a blocked corner: ${p}`);
});

test('route goes around a wall and ends at the exact requested coordinate', () => {
  const cells = [];
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (!(x === 2 && y < 4)) cells.push([x, y]);
  const route = make(5, 5, cells).route(0, 0, 4.2, 1.25);
  assert.ok(Array.isArray(route));
  assert.ok(route.length > 0);
  assert.deepEqual(route.at(-1), [4.2, 1.25]);
  for (const [x, y] of route) assert.equal(make(5, 5, cells).open(x, y), true);
});

test('route returns null for a blocked goal or disconnected regions', () => {
  const g = make(5, 3, [[0, 1], [1, 1], [3, 1], [4, 1]]);
  assert.equal(g.route(0, 1, 3, 1), null);
  assert.equal(g.route(0, 1, 2, 1), null);
});

test('route handles a walkable point on the map edge', () => {
  const g = make(4, 3, Array.from({ length: 12 }, (_, i) => [i % 4, Math.floor(i / 4)]));
  const route = g.route(0, 0, 3, 2);
  assert.ok(Array.isArray(route));
  assert.deepEqual(route.at(-1), [3, 2]);
});
