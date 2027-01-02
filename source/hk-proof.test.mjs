import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ledger,checkedReport} from '../agent/evidence.mjs';
import {hkDecision} from '../agent/guided.mjs';
import {terrainRatios,locations} from './wts.mjs';
import {simulate} from './basin.mjs';
const hk=JSON.parse(readFileSync(new URL('./cases.json',import.meta.url))).hk;
const tools=['atmosphere','infrastructure','city_records','water'];
const names=['rain','drain','street','bay'];
const cache=new Map(names.map(id=>[id,{caseId:'hk',record:hk[id]}]));
const view=state=>ledger(Object.fromEntries(names.map(id=>[id,{state:id==='street'?state:'answer'}])),cache);
const votes=(...choices)=>choices.map((content,i)=>({name:tools[i],content}));

test('only approved HK receipts can establish a historical fact, even without numbers',()=>{
 for(const draft of ['Street sensors measured this every minute.','现场传感器逐分钟记录了这个格点的积水。','The tank was operating during the storm.','当时蓄洪池已经运行。','每分鐘都有監測數據。']){
  for(const q of ['What happened?', '这次暴雨实测水深是多少？','What was the tank capacity?']){
   const answer=checkedReport(view('answer'),q,draft,'hk');
   assert(!answer.includes(draft));
   assert(answer.includes(hk.street.text)&&answer.includes(hk.street.limit));
   for(const state of ['deny','withdraw','fail']){
    const partial=checkedReport(view(state),q,draft+' '+hk.street.text,'hk');
    assert(!partial.includes(draft)&&!partial.includes(hk.street.text));
    assert.match(partial,/City Records/);
   }
  }
 }
});
test('the HK decision counts each verified vote and explains ties, abstentions and exclusions',()=>{
 const v=view('answer'),a=votes('inspection','flow','flow','flow');
 const win=hkDecision(a,v);
 assert.match(win,/Flow 3.*Compare storm inflow/);
 assert.equal(win,hkDecision(a.toReversed(),v));
 const moved=hkDecision(votes('flow','inspection','flow','flow'),v);
 assert.match(win,/Suggested by Infrastructure, City Records, Water/);
 assert.match(moved,/Suggested by Atmosphere, City Records, Water/);
 assert.equal(win.replace('Infrastructure','Atmosphere'),moved);
 assert.match(hkDecision(votes('flow','inspection','flow','inspection'),v),/Tie resolved.*local drainage logs/);
 assert.match(hkDecision(votes('','inspection','abstain','flow now'),v),/No vote 3.*local drainage logs/);
 const none=hkDecision(votes('','','',''),v);
 assert.match(none,/No check received/);assert.doesNotMatch(none,/downstream runoff/);
 const stale={...v,requests:view('withdraw').requests};
 assert.match(hkDecision(a,stale),/needs all four/);
 for(const r of [hkDecision(a,view('withdraw')),hkDecision(a.slice(1),v),hkDecision([...a,a[0]],v)])
  assert.match(r,/needs all four/);
});
test('small terrain noise has small effects and added street profiles differ without inventing tank links',()=>{
 assert(terrainRatios([1,1,1,1,1,1,1.001]).every(v=>Math.abs(v-.4)<.001));
 const runs=[false,true].map(storage=>simulate('hk',{storage}));
 const profiles=runs.map(series=>locations.slice(4).map((_,i)=>series.map(f=>f.depth.slice(28+i*7,35+i*7))));
 assert.deepEqual(...profiles);
 assert.equal(new Set(profiles[0].map(a=>JSON.stringify(a))).size,12);
});

test("terrain ratios are translation invariant for seven elevations", () => {
  const elevations = [10, 12, 9, 15, 11, 13, 8];
  const shifted = elevations.map((value) => value + 137);
  const baseline=terrainRatios(elevations);
  terrainRatios(shifted).forEach((v,i)=>assert(Math.abs(v-baseline[i])<1e-12));
});

test("flat terrain has ratio 0.4", () => {
  const ratios = terrainRatios([5, 5, 5, 5, 5, 5, 5]);
  assert.equal(ratios.length, 7);
  for (const ratio of ratios) assert.equal(ratio, 0.4);
});

test("lower terrain has a higher ratio, each ratio is in range, and the mean is 0.4", () => {
  const ratios = terrainRatios([0, 1, 2, 3, 4, 5, 6]);
  assert.equal(ratios.length, 7);
  for (const ratio of ratios) assert.ok(ratio >= 0.2 && ratio <= 0.6);
  assert.ok(ratios[0] > ratios[6]);
  assert.ok(Math.abs(ratios.reduce((sum, value) => sum + value, 0) / ratios.length - 0.4) < 1e-12);
});
