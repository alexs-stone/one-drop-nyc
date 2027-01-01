import test from 'node:test';
import assert from 'node:assert/strict';
import { branchDepth } from './hydro.mjs';

function options() {
  return {
    nodes: [
      { area: 1, z: 0, catchment: 0, k: 1, coast: false },
      { area: 1, z: 0, catchment: 0, k: 1, coast: false },
      { area: 1, z: 0, catchment: 0, k: 1, coast: false },
    ],
    edges: [[0, 1], [1, 2]],
    forcing: Array(8).fill(0),
    rain: 0,
    tide: 0,
    drain: 0,
    soak: 0,
    shift: 0,
    gate: false,
  };
}

test('returns inclusive base and branch frames, conserves signed volume, and propagates to a neighbor', () => {
  const opts = options();
  const before = structuredClone(opts);
  const result = branchDepth(opts, { index: 0, minute: 1, depthCm: 100, minutes: 3 });

  assert.deepEqual(Object.keys(result).sort(), ['base', 'branch', 'deltaVolume']);
  assert.equal(result.base.length, 4);
  assert.equal(result.branch.length, 4);
  assert.deepEqual(result.base[0].depth, [0,0,0]);
  assert.deepEqual(result.branch[0].depth, [1,0,0]);
  assert.equal(result.branch[0].depth[0], 1);
  assert.equal(result.deltaVolume, 1);
  assert.ok(result.branch[1].depth[1] > result.base[1].depth[1]);
  for (let i = 0; i < result.base.length; i++) {
    assert.ok(Math.abs((result.branch[i].volume - result.base[i].volume) - result.deltaVolume) < 1e-9);
  }
  assert.deepEqual(opts, before);
});

test('a zero override has no effect', () => {
  const opts = options();
  const result = branchDepth(opts, { index: 1, minute: 2, depthCm: 0, minutes: 2 });
  assert.equal(result.deltaVolume, 0);
  assert.deepEqual(result.branch, result.base);
});

test('accepts the maximum depth and signed volume change', () => {
  const opts = options();
  const result = branchDepth(opts, { index: 2, minute: 0, depthCm: 1000, minutes: 1 });
  assert.equal(result.branch[0].depth[2], 10);
  assert.equal(result.deltaVolume, 10);
});

test('rejects invalid cell indices and output minutes', () => {
  const opts = options();
  for (const index of [-1, 3, 0.5, NaN]) {
    assert.throws(() => branchDepth(opts, { index, minute: 1, depthCm: 1, minutes: 1 }));
  }
  for (const minute of [-1, 8, 1.5, NaN]) {
    assert.throws(() => branchDepth(opts, { index: 0, minute, depthCm: 1, minutes: 1 }));
  }
});

test('rejects invalid durations and durations extending past the available output', () => {
  const opts = options();
  for (const minutes of [0, -1, 31, 1.5, NaN]) {
    assert.throws(() => branchDepth(opts, { index: 0, minute: 1, depthCm: 1, minutes }));
  }
  assert.throws(() => branchDepth(opts, { index: 0, minute: 7, depthCm: 1, minutes: 1 }));
  assert.throws(() => branchDepth(opts, { index: 0, minute: 6, depthCm: 1, minutes: 2 }));
});

test('rejects depths outside the finite numeric range from 0 through 1000 cm', () => {
  const opts = options();
  for (const depthCm of [-0.01, 1000.01, NaN, Infinity, '10', null]) {
    assert.throws(() => branchDepth(opts, { index: 0, minute: 1, depthCm, minutes: 1 }));
  }
});

test('uses the ten minute default when that much output remains', () => {
  const opts = options();
  opts.forcing = Array(12).fill(0);
  const result = branchDepth(opts, { index: 0, minute: 1, depthCm: 0 });
  assert.equal(result.base.length, 11);
  assert.equal(result.branch.length, 11);
});

test('a dry seed subtracts water only in the branch and preserves the absolute storm clock', () => {
  const opts=options();
  Object.assign(opts,{rain:90,forcing:Array(180).fill(0),drain:30});
  for(const node of opts.nodes)Object.assign(node,{catchment:90,area:20});
  const {base,branch,deltaVolume}=branchDepth(opts,{index:1,minute:120,depthCm:0});
  assert.ok(deltaVolume<0);
  assert.equal(branch[0].depth[1],0);
  assert.equal(base[0].intensity,90);
  for(const [i,f] of branch.entries()){
    assert.equal(f.intensity,base[i].intensity);
    assert.ok(Math.abs(f.volume-f.rainIn-f.seaIn+f.drained-deltaVolume)<1e-8);
  }
});
