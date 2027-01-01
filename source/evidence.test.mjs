import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ledger,checkedReport,evidenceText} from '../agent/evidence.mjs';
import {checkAnswer} from './four-evidence.mjs';
import {reviewAnswers} from './claim-guard.mjs';
const ids=['street','bay','rain','drain'];
const data=new Map(ids.map(id=>[id,JSON.parse(readFileSync(new URL('../agent/data/'+id+'.json',import.meta.url))).payload]));
const rows=Object.fromEntries(ids.map(id=>[id,{state:'answer'}]));
test('only current answers support a signed date comparison, no shared fallback',()=>{
 const v=ledger(rows,data);
 assert.deepEqual(v.pairs.map(p=>[p.year,p.deltaSeconds]),[[2024,-76],[2023,805]]);
 assert.match(evidenceText(v),/2024 · 76 seconds apart · street first[\s\S]*2023 · 805 seconds apart · bay first/);
 assert.match(v.comparison[2],/reverses/);
 for(const state of ['deny','withdraw','fail','allow','record']){
  const incomplete=ledger({...rows,bay:{state}},data);
  assert.equal(incomplete.pairs.length,0);
  assert.doesNotMatch(evidenceText(incomplete),/NAVD88|76 seconds|805 seconds/);
 }
 const partial={...rows,bay:{state:'record'}};
 assert.equal(ledger(partial,data,true).pairs.length,2);
 assert.equal(ledger({},data).observations.length,0);
});
test('no invented prior year or false peak in ledger, display or next-turn history',async()=>{
 const records=new Map(Array.from(data,([id,row])=>[id,{...row,comparison:undefined}]));
 const v=ledger(rows,records);
 assert.equal(v.pairs.length,1);
 const falseReply='The peak gap was 37 seconds and the sensor measured 78 cm.';
 const engine={history:[],async runTurn(){
   this.history.push({role:'assistant',content:falseReply});return {text:falseReply,presentation:{},privateData:{}};
 }};
 reviewAnswers(engine,()=>[evidenceText(v)],()=>false,(q,t)=>checkedReport(v,q,t));
 const {text,presentation}=await engine.runTurn('What is the peak gap?');
 assert.equal(presentation,null);assert.equal(text,engine.history.at(-1).content);
 assert.doesNotMatch(text,/2023|37 seconds|78 cm/);
 assert(Object.values(checkAnswer(text)).every(Boolean),text);
});
test('refused other archives do not leak unverified numbers in a comparison',()=>{
 const v=ledger({...rows,street:{state:'deny'}},data);
 const out=checkedReport(v,'Compare dates','The gap was 76 seconds.');
 assert.match(out,/unavailable/);assert.doesNotMatch(out,/56\.01|76 seconds|42\.29/);
});
test('without new reads a repeated answer cannot revive a prior peak gap',()=>{
 const empty=ledger({},new Map());
 assert.doesNotMatch(checkedReport(empty,'What was the gap between them?','They were 76 seconds apart.'),/76/);
 assert.match(checkedReport(empty,'What was the gap between them?','They were 76 seconds apart.'),/lacks both/);
 assert.equal(checkedReport(empty,'How do I undo?','Press Undo.'),'');
});
test('a request for both dates must call out a missing year without guessing an order',()=>{
 const partial=new Map(data);partial.set('bay',{...data.get('bay'),comparison:undefined});
 const v=ledger(rows,partial);
 const answer=checkedReport(v,'Compare both dates','It was 805 seconds apart.');
 assert.match(answer,/No matched 2023 pair/);assert.doesNotMatch(answer,/805 seconds|reverses/);
});
test('order queries and multi-year synonyms need this turn’s dated records',()=>{
 const empty=ledger({},new Map());
 for(const q of ['谁先到峰','Which one peaked first?','Which crest was earlier?']){
  assert.match(checkedReport(empty,q,'街道先到峰'),/缺少配对记录|lacks both/);
 }
 const current=ledger(rows,new Map(Array.from(data,([id,row])=>[id,{...row,comparison:undefined}])));
 for(const q of ['历年峰值','跨年对比','Show both events'])
  assert.match(checkedReport(current,q,'街道先到峰'),/缺少 2023|No matched 2023/);
});
test('a request about simulated peak order needs model time series, even with paired observations',()=>{
 for(const v of [ledger({},new Map()),ledger(rows,data)]){
  const msg=checkedReport(v,'模拟中街道和海湾谁先到峰？','街道先到峰');
  assert.match(msg,/完整模拟序列/);assert.doesNotMatch(msg,/街道先到峰/);
  assert.match(checkedReport(v,'Which peaked first in the simulation?','The bay peaked first.'),/two simulated time series/);
 }
});
test('moving a model rain peak is distinct from comparing two peak orders',()=>{
 assert.equal(checkedReport(ledger({},new Map()),'Compare a later peak without changing the simulation.','Read without moving.'),'');
});
