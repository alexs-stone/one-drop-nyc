import test from 'node:test';
import assert from 'node:assert/strict';
import { travel, approach, interval, anchor } from './travel.mjs';

const closeTo = (actual, expected, tolerance = 1e-9) => {
  assert.ok(Math.abs(actual - expected) <= tolerance,
    `expected ${actual} to be within ${tolerance} of ${expected}`);
};

test('travel moves smoothly in both directions and reverses symmetrically', () => {
  closeTo(travel(2, 0.5), 3);
  closeTo(travel(2, 2), 1);

  const forward = travel(2, Math.sqrt(0.5));
  const backward = travel(forward, Math.sqrt(2));
  assert.ok(forward > 2 && forward < 3, 'a partial zoom advances part of a stop');
  closeTo(backward, 2);

  const reverseStep = travel(3.25, 1.25);
  assert.ok(reverseStep < 3.25 && reverseStep > 2.25,
    'a partial reverse zoom retreats smoothly without a whole-stop jump');
});

test('travel clamps destinations to the available stops', () => {
  assert.equal(travel(4.8, 0.5), 5);
  assert.equal(travel(0.2, 2), 0);
  assert.equal(travel(-20, 0.5), 1);
  assert.equal(travel(20, 2), 4);
});

test('travel ignores invalid scale factors and never produces NaN', () => {
  for (const scale of [0, -1, NaN, Infinity, -Infinity, undefined, null]) {
    const result = travel(2.4, scale);
    assert.equal(result, 2.4, `invalid scale ${String(scale)} should be ignored`);
  }

  for (const value of [-4, 0, 0.25, 1, 2.5, 4.99, 5, 9]) {
    for (const scale of [0.5, 0.8, 1, 1.25, 2]) {
      assert.ok(Number.isFinite(travel(value, scale)));
      assert.ok(Number.isFinite(interval(travel(value, scale)).t));
    }
  }
});

test('interval returns adjacent stops, clamped fractions, and continuous boundaries', () => {
  for (let stop = 0; stop < 5; stop += 1) {
    const at = interval(stop);
    assert.deepEqual([at.from, at.to, at.t], [stop, stop + 1, 0]);
    const justBefore = interval(stop + 1 - 1e-7);
    const justAfter = interval(stop + 1 + 1e-7);
    const leftPosition = justBefore.from + (justBefore.to - justBefore.from) * justBefore.t;
    const rightPosition = justAfter.from + (justAfter.to - justAfter.from) * justAfter.t;
    assert.ok(Math.abs(leftPosition - rightPosition) < 3e-7,
      `interpolation should remain continuous around stop ${stop + 1}`);
  }

  assert.deepEqual(interval(5), { from: 4, to: 5, t: 1 });
  assert.deepEqual(interval(-10), { from: 0, to: 1, t: 0 });
  assert.deepEqual(interval(10), { from: 4, to: 5, t: 1 });
});

test('approach is monotone, does not overshoot, and converges with elapsed time', () => {
  for (const [start, target] of [[0, 5], [5, 0], [1.25, 3.75]]) {
    const next = approach(start, target, 0.05);
    assert.ok(next >= Math.min(start, target));
    assert.ok(next <= Math.max(start, target));
    assert.ok(target >= start ? next >= start : next <= start);
    assert.ok(Number.isFinite(next));
  }

  assert.equal(approach(2, 2, 0.1), 2);
  assert.equal(approach(0.0005, 0, 0.1), 0,
    'errors below the snap threshold should snap to the target');

  const oneStep = approach(0, 5, 0.8);
  let manySteps = 0;
  for (let i = 0; i < 80; i += 1) manySteps = approach(manySteps, 5, 0.01);
  assert.ok(Math.abs(oneStep - manySteps) < 0.01,
    'splitting the same elapsed time into smaller steps should give a similar position');
});

test('anchor returns the walking scene for an unknown mode', () => {
  assert.equal(anchor('__unknown_mode__'), 2);
});

import { band, reveal, sceneMode, stops } from './travel.mjs';
test('zoom out stops at the whole district, zooming in reveals progressively finer details',()=>{
  for(const [z,label] of stops.entries()){
    assert.equal(band(z),label);
    assert.equal(anchor(label),z);
  }
  assert.deepEqual(stops,['stack','slice','life','street','block','district']);
  assert.deepEqual(reveal(0),{street:0,section:1,layers:1});
  assert.deepEqual(reveal(1),{street:0,section:1,layers:0});
  assert.deepEqual(reveal(2),{street:0,section:0,layers:0});
  assert.deepEqual(reveal(5),{street:1,section:0,layers:0});
  assert.equal(travel(5,.01),5);
  assert.equal(travel(2,4),0);
  let prev=reveal(0);
  for(let i=1;i<=500;i++){
    const z=i/100, next=reveal(z);
    for(const k in next)assert(Math.abs(next[k]-prev[k])<.04);
    assert(['life','street','district','slice','stack'].includes(sceneMode(z)));
    prev=next;
  }
});

import {retarget,offset} from './travel.mjs';
test('rapid reversal starts at visible distance and cancels queued travel',()=>{
 assert.equal(retarget(1.25,4,.5),5);
 assert.equal(retarget(1.25,4,2),.25);
 assert.equal(retarget(3,0,.5),4);
 assert.equal(retarget(.125,5,2),0);
 assert.equal(retarget(3,5,1),5);
});
test('a pan moves the same number of screen pixels through both frames',()=>{
 for(const a of [-2,-.14,.55,1.84,2.97]){
  const p=.52,px=17,cam={a,p,x:0,y:0};
  offset(cam,21,-7,px);
  closeTo(-px*(cam.x*Math.cos(a)+cam.y*Math.sin(a)),21);
  closeTo(px*Math.sin(p)*(-cam.x*Math.sin(a)+cam.y*Math.cos(a)),-7);
 }
});
