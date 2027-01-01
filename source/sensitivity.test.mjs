import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {sensitivity,runTest,requestedTest,explainTest} from '../agent/sensitivity.mjs';
import {peakPairs} from '../agent/peak-pairs.mjs';
const get=k=>JSON.parse(readFileSync(new URL('../agent/data/'+k+'.json',import.meta.url))).payload;
const street=get('street'),bay=get('bay');
test('every omission agrees with recomputing from a copy of the two windows',()=>{
 const before=JSON.stringify({street,bay});
 let flips=[];
 for(const [station,set] of Object.entries({street,bay}))for(const [time] of set.points){
  const copy=structuredClone({street,bay});
  copy[station].points=copy[station].points.filter(r=>r[0]!==time);
  const r=sensitivity(street,bay,{station,time});
  assert.deepEqual(r.trial,peakPairs(copy.street,copy.bay)[0]);
  if(r.trial.deltaSeconds*r.original.deltaSeconds<0)flips.push(r.omitted);
 }
 assert.equal(flips.length,2);assert.deepEqual(flips,sensitivity(street,bay).flips);
 assert.equal(JSON.stringify({street,bay}),before);
});
test('same-time and tied maxima, refusal and 2023 summaries never substituted',()=>{
 const r=runTest({street,bay},requestedTest('Omit street sample #18.'));
 assert.deepEqual(r.ties.street,['10:44:28','10:45:31']);assert.equal(r.trial.deltaSeconds,868);
 assert.match(explainTest(r),/Earliest used/);
 assert.equal(runTest({street,bay},{station:'bay',sample:21}).trial.deltaSeconds,284);
 for(const bad of [null,{},street.comparison,{points:[...street.points].reverse()}])assert.equal(sensitivity(bad,bay),null);
 assert.equal(runTest({street},{station:'street',sample:1}),null);
 assert.equal(runTest({street,bay},{station:'bay',sample:52}),null);
 assert.equal(sensitivity(street,street).original.deltaSeconds,0);
});
