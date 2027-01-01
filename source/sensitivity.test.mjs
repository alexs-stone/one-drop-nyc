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
import {auditSamples,wantsAudit,auditPrompt} from '../agent/sensitivity.mjs';
import {sampleView,cadence,neighbors} from './sampling.mjs';
test('exhaustive challenges are grounded in both current records',()=>{
 const r=auditSamples({street,bay});assert.equal(r.total,103);
 assert.deepEqual(r.changed.map(x=>x.trial.deltaSeconds),[868,284]);
 assert.ok(wantsAudit(auditPrompt));assert.ok(!wantsAudit('Omit street sample #18'));
 assert.equal(auditSamples({street}),null);assert.equal(auditSamples({street,bay:{points:[]}}),null);
});
test('true neighbor gaps and fixed bins after omission, including the right endpoint',()=>{
 assert.deepEqual(neighbors(street.points,'10:28:44'),{before:693,after:944});
 const r=runTest({street,bay},{station:'street',sample:18});
 for(const mins of [0,6,12,30,0]){
  const v=sampleView({street,bay},r,mins);
  assert.ok(v.kept.street.every(x=>street.points.includes(x)&&x[0]!=='10:28:44'));
  assert.equal(v.kept.bay.at(-1)[0],'13:30:00');
  if(!mins)assert.equal(v.pair.deltaSeconds,868);
 }
 assert.throws(()=>cadence([],7));assert.equal(street.points.length,52);
});
import {recipe,parseRecipe} from './replay.mjs';
test('replay accepts public settings only, never a question or permissions',()=>{
 const r=runTest({street,bay},{station:'street',sample:18});
 const settings={rain:85,tide:25,drain:30,soak:15,shift:0,gate:true};
 const hash=recipe(r,12,{ok:true,cell:82,time:'10:54',settings,chat:'private',grants:['street']});
 assert.equal(hash,'#queens=1,street,10:28:44,12,82,10:54,85,25,30,15,0,1');
 assert.deepEqual(parseRecipe(hash),{minutes:12,omission:'street/10:28:44',scene:{cell:82,time:'10:54',...settings}});
 for(const bad of [hash+',grants',hash+'?chat=private',hash.replace('12,82','7,82'),hash.replace('street','rain'),
   hash.replace('10:54','14:02'),hash.replace('82','95'),hash.replace('85','125'),hash.replace('30,15','2,15'),
   hash.replace('10:28:44','10:60:44'),'#queens=1,none,10:28:44,6','#queens=1,bay,13:30:59,0'])
   assert.equal(parseRecipe(bad),null,bad);
 assert.deepEqual(parseRecipe(recipe({},0)),{omission:'',minutes:0});
});
