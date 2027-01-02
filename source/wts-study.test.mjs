import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {experimentLink,parseExperiment,trial,reportText} from './wts-study.mjs';
import {reference,simulate} from './basin.mjs';
import {ledger,checkedReport} from '../agent/evidence.mjs';
import {locations,transects} from './wts.mjs';
const scenario={cell:4,minute:52,view:'street',settings:reference('hk')};
const extracts=JSON.parse(readFileSync(new URL('./cases.json',import.meta.url))).hk;

test('four Hong Kong permissions produce 16 distinct citation sets without cross-city facts',()=>{
 const keys=Object.keys(extracts);assert.equal(keys.length,4);
 for(const id of keys){
  const file=JSON.parse(readFileSync(new URL('../agent/data/'+id+'.json',import.meta.url)));
  assert.deepEqual(file.cases,{hk:extracts[id]});
 }
 for(let mask=0;mask<16;mask++){
  const states={},cache=new Map();
  keys.forEach((key,i)=>{
   states[key]={state:mask&(1<<i)?'answer':'withdraw'};
   cache.set(key,{caseId:'hk',record:extracts[key]});
  });
  const view=ledger(states,cache);
  const answer=checkedReport(view,'Which records?','A Queens reading of 56.01 cm proves this.', 'hk',true);
  assert.doesNotMatch(answer,/56.01|JFK|Queens|NAVD88/);
  keys.forEach((k,i)=>assert.equal(answer.includes(extracts[k].text),Boolean(mask&(1<<i))));
  const records=Object.fromEntries(Object.entries(view.records).map(([k,r])=>[k,r.record]));
  const report=reportText(scenario,trial(scenario),records);
  for(const k of keys)assert.equal(report.includes(extracts[k].url),Object.hasOwn(records,k));
 }
});

test('16 mapped sections are addressable, every replay contains only the numerical model',()=>{
 assert.equal(new Set(locations).size,16);
 for(const p of transects){
  const args={...scenario,cell:p.id+1,settings:{...scenario.settings,rain:112.3,burst:true,storage:true,shift:5},read:['rain'],chat:'private'};
  const code=experimentLink(args);
  assert.match(code,/^#wts=[.0-9]+$/);
  assert.deepEqual(parseExperiment(code),{caseCity:'hk',cell:p.id+1,minute:52,view:'street',...args.settings});
 }
 const good=experimentLink(scenario);
 for(const code of [good+'.0',good+'#hello',good.replace('1.4.52','1.113.52'),good.replace('1.4.52','1.0.52'),good.replace('.52.','.121.'),good.replace('.1581.','.2501.'),good.replace('.70.','.73.'),good.replace('.1.0','.0.1'),null,'#queens=1','#wts=2'])assert.equal(parseExperiment(code),null);
});
test('identical hourly rain allows a different peak or fill time without changing reported totals',()=>{
 const even=simulate('hk',{storage:true}),burst=simulate('hk',{storage:true,burst:true});
 for(const t of [60,120]){
  assert(Math.abs(even[t].accumulation-burst[t].accumulation)<1e-8);
  assert(Math.abs(even[t].tank.totalIn-burst[t].tank.totalIn)<1e-7);
 }
 assert(Math.abs(burst[30].accumulation-.75*158.1)<1e-8);
 const [before,after]=trial(scenario);
 assert.deepEqual([before.off,before.on,before.fill],[27.7,14.8,97]);
 assert.deepEqual([after.off,after.on],[30.3,16.4]);
 assert(after.fill<before.fill);
 for(const row of trial({...scenario,cell:112}))assert.equal(row.off,row.on);
 const dry=trial({...scenario,settings:{...scenario.settings,rain:0}});
 assert(dry.every(r=>r.fill===-1&&r.peakCm===0&&r.on===0));
});
