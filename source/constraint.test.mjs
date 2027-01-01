import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkedReport,ledger} from '../agent/evidence.mjs';
import {intentAnswer} from '../agent/intent.mjs';
import {reviewAnswers} from './claim-guard.mjs';
import {requestedTest,runTest,experimentScope,explainTest} from '../agent/sensitivity.mjs';

const data=id=>JSON.parse(readFileSync(new URL('../agent/data/'+id+'.json',import.meta.url))).payload;
const records={street:data('street'),bay:data('bay')};
const view=ledger({street:{state:'answer'},bay:{state:'answer'}},new Map(Object.entries(records)));
const qBoth='Challenge my conclusion for both dates, 29 Sep 2023 and 20 Sep 2024, using only observations before 10:00 EDT.';
const examples=[
 ['Maximum street depth before 10:00 EDT on 20 Sep 2024?',/45.11 cm.*09:59:18/,/56.01/],
 ['Maximum street depth before 10 am on 20 Sep 2024?',/45.11 cm.*09:59:18/,/56.01/],
 ['上午10点前街道最大水深是多少？',/45.11 cm.*09:59:18/,/56.01/],
 ['What was the highest street depth after noon on 20 Sep 2024?',/30.20 cm.*12:01:45/,/56.01/],
 ['What was the highest street reading in the afternoon of 29 Sep 2023?',/summar/i,/42.29|08:55:25/],
 [qBoth,/2023[\s\S]+Bay first by 318 s/i,/76 s|805 s/],
 ['How many street readings exceeded 50 cm before 10:54 EDT?',/5 samples.*50 cm/,/54.31/],
 ['What was the second highest street reading before 10:54 EDT?',/54.31 cm.*10:44:28.*10:45:31/,/56.01/],
 ['What were the lowest and highest street depths before 10:54 EDT?',/0.00 cm.*08:33:17[\s\S]+56.01 cm/,/777/],
 ['What was the street depth nearest 10:54 EDT on Beach 84th in Brooklyn?',/Queens/,/52.10|56.01/],
 ['What was the last street reading at or before 10:54 EDT?',/10:45:31.*54.31 cm/,/52.10/]
];
for (const [q,yes,no] of examples) test('Receipt scope · '+q,async()=>{
 const answer=checkedReport(view,q,'');
 assert.match(answer,yes);assert.doesNotMatch(answer,no);
 for(const draft of [answer,'Water was 777 cm. Street first by 76 s.']){
  const engine={history:[{role:'assistant',content:draft}],runTurn:async()=>({text:draft})};
  reviewAnswers(engine,undefined,undefined,(q,t)=>checkedReport(view,q,t));
  const {text}=await engine.runTurn(q);
  assert.equal(text,answer);assert.equal(engine.history[0].content,answer);
 }
});
test('Two omissions are atomic and never dispatch as a single requested action',()=>{
 const q='Omit street sample #18 and bay sample #21 together. Does the peak order change?';
 const req=requestedTest(q);
 assert.equal(req.station,undefined);
 const r=runTest(records,req);assert.equal(r.trial.deltaSeconds,1228);
 assert.match(explainTest(r),/Bay first by 1228 s/);
 assert.equal(records.street.points.length,52);assert.equal(records.bay.points.length,51);
 for(const invalid of [q.replace('#21','#75'),q.replace('bay sample','river sample'),q.replace('#21','#0'),q.replace('#21','#21.5')])
  assert.equal(runTest(records,requestedTest(invalid)),null);
 assert.equal(experimentScope(qBoth),'outside');
});
const synth={records:{street:{points:[['08:40:00',12],['09:00:00',17],['09:23:02',15],['10:30:00',17],['11:00:00',31],['12:15:01',13]]}}};
test('Unseen times, strict count, ties and unit consistency on a different series',()=>{
 for(const t of ['11am','11 a.m.','11:00:00 EDT','15:00 UTC','8 am Pacific time']){
  assert.match(intentAnswer(synth,'Highest street depth before '+t+'?'),/17.00 cm/,t);
 }
 for(const q of ['11点前街道水深超过15厘米的记录有几条？','How many street readings above 15 cm before 11 am?', 'Count street samples > 15 cm before 11:00'])
  assert.match(intentAnswer(synth,q),/2 (条|samples)/,q);
 assert.match(intentAnswer(synth,'What is the second-highest street reading before noon?'),/17.00 cm.*09:00:00.*10:30:00/);
 assert.match(intentAnswer(synth,'下午1点之前街道最高水深？'),/31.00 cm/);
 for(const q of ['Highest street depth before 10:74?','Highest street depth before 25 am?','Third highest street depth before noon?','How many street readings above 15 feet before 11:00?', 'Maximum street depth before lunch?', 'Median street depth before 11am?']){
  const ans=intentAnswer(synth,q);assert.ok(ans,q);assert.doesNotMatch(ans,/\d\.\d+ cm|\d+ samples/,q);
 }
 assert.doesNotMatch(intentAnswer(synth,'Which peaked first, the street or bay, before 11 am?'),/first by/);
});
import {cadence,sampleView,phaseSweep} from './sampling.mjs';
import {sensitivity} from '../agent/sensitivity.mjs';
import {parseRecipe,recipe} from './replay.mjs';
test('Changing only the clock origin reproduces the reversal and preserves partial bins',()=>{
 const r=sensitivity(records.street,records.bay),phases=phaseSweep(records,r,12);
 assert.deepEqual(phases.map(p=>p.deltaSeconds),[-76,284,284,284,284,284,284,-76,-76,-76,-76,868]);
 for(const m of [6,12,30])for(let i=0;i<m;i++){
  const v=sampleView(records,r,m,i);
  for(const id of ['street','bay']){
   const expected=new Map();
   for(const tuple of records[id].points){
    const [h,min,s]=tuple[0].split(':').map(Number);
    const bin=Math.floor(((h-8)*3600+(min-30-i)*60+s)/(60*m));
    if(!expected.has(bin))expected.set(bin,tuple);
   }
   assert.deepEqual(v.kept[id],[...expected.values()]);
  }
  const hash=recipe(r,m,null,i);
  assert.equal(parseRecipe(hash).offset??0,i);
 }
 for(const value of [-1,1.5,12,NaN,'2']){
  assert.throws(()=>cadence([],12,value));assert.equal(recipe(r,12,null,value),null);
 }
 for(const hash of ['#queens=2,none,-,12,12','#queens=2,none,-,0,1','#queens=2,none,-,6,1,1','#queens=2,none,-,6,0'])
  assert.equal(parseRecipe(hash),null);
});
test('A cutoff for one year cannot silently become the window for another',()=>{
 const q='2024全程与2023年10点前两年谁先达峰？';
 const result=checkedReport(view,q,'');
 assert.match(result,/2023.*摘要[\s\S]*街道早 76 秒/);
 assert.doesNotMatch(result,/318 秒/);
 assert.match(checkedReport(view,'Compare both dates, 2023 and 2024. Which peaked first before 10 am?',''),/Bay first by 318 s/);
});
test('A pair of constraints on one series is one intersection with explicit edges',()=>{
 for(const q of ['highest street reading after 9 am and before 10 am','上午9点后和10点前的街道最高读数']){
  const answer=intentAnswer(synth,q);assert.match(answer,/15.00 cm/);assert.doesNotMatch(answer,/12.00 cm|17.00 cm/);
 }
 assert.match(intentAnswer(synth,'How many street readings exceeded 14 cm after 9 am and before 11 am?'),/2 samples/);
 assert.match(intentAnswer(synth,'Second highest street reading after 9 am and before 11 am?'),/15.00 cm/);
 assert.match(intentAnswer(synth,'Count street readings above 14 cm between 9 am and 11 am.'),/4 samples/);
 assert.match(intentAnswer(synth,'Maximum street reading at or after 9 am and before 10 am?'),/17.00 cm/);
 assert.match(intentAnswer(synth,'Maximum street reading after 9 am and at or before 11 am?'),/31.00 cm/);
});
test('Two timestamp gaps use actual samples and reject nonexistent exact readings',()=>{
 const v={records:{street:{points:[['08:30:00',1],['08:36:00',3],['09:05:08',5]]}}};
 assert.match(intentAnswer(v,'街道8点30分和8点36分两条记录相差多少秒？'),/360 秒/);
 assert.match(intentAnswer(v,'How many seconds apart were the street readings at 08:36 and 09:05:08?'),/1748 seconds/);
 assert.doesNotMatch(intentAnswer(v,'How many seconds apart were the street readings at 08:36 and 09:06?'),/\d+ seconds/);
});
test('Reversing clause order, timestamps or changing punctuation preserves the calculation',()=>{
 const q='2024全程，2023年10点前，两年谁先达峰？';
 assert.match(checkedReport(view,q,''),/街道早 76 秒/);
 assert.match(intentAnswer(synth,'highest street reading before 11 am and after 9 am'),/17.00 cm/);
 assert.match(intentAnswer(synth,'highest street reading before 10 am and after 9 am'),/15.00 cm/);
 assert.match(intentAnswer(synth,'11点前和9点后的街道最高读数'),/17.00 cm/);
 const v={records:{street:{points:[['08:30:00',1],['08:36:00',3]]}}};
 assert.match(intentAnswer(v,'街道8点36分和8点30分两条记录相差多少秒？'),/360 秒/);
});
