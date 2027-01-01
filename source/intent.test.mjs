import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {checkedReport,ledger} from '../agent/evidence.mjs';
import {reviewAnswers} from './claim-guard.mjs';
const data=id=>JSON.parse(readFileSync(new URL('../agent/data/'+id+'.json',import.meta.url))).payload;
const view=(...ids)=>ledger(Object.fromEntries(ids.map(id=>[id,{state:'answer'}])),new Map(ids.map(id=>[id,data(id)])));
test('nearest question keeps both clocks and corrects an unrelated authentic peak in history',async()=>{
 for(const line of ['The nearest street sample to 10:54 EDT was 52.10 cm at 10:59:12 EDT.','The nearest street sample was 56.01 cm at 10:28:44 EDT.']){
  const engine={history:[{role:'assistant',content:line}],runTurn:async()=>({text:line})};
  reviewAnswers(engine,undefined,undefined,(q,t)=>checkedReport(view('street'),q,t));
  const {text}=await engine.runTurn('What was recorded nearest 10:54?');
  assert.match(text,/10:54 EDT[\s\S]*10:59:12 EDT · 52.10 cm .*312 seconds/);
  assert.doesNotMatch(text,/56.01/);assert.equal(engine.history[0].content,text);
 }
});
test('one time, two stations, exact and nearest, missing source, tie',()=>{
 const both=view('street','bay');
 const result=checkedReport(both,'街道和海湾在 10:54 最近的采样是多少？','');
 assert.match(result,/52.10 cm.*312 秒/);assert.match(result,/1.54229 m NAVD88.*精确/);
 assert.match(checkedReport(both,'Which bay reading is nearest 10:27?',''),/10:24:00/);
 assert.doesNotMatch(checkedReport(view('street'),'Nearest bay reading at 10:54?','1.54 m'),/1.54/);
});
test('inventory gives exactly ten IDs, not the number alone or an invented ID',()=>{
 const t=checkedReport(view('drain'),'Which inlet IDs are in the study area?','CB111111');
 assert.deepEqual(t.match(/CB\d+/g),data('drain').ids);
 assert.doesNotMatch(checkedReport(view(),'雨水口编号？','CB405780'),/CB/);
});
test('direction, cutoff, no extrapolation and matching history',async()=>{
 const v=view('street','bay');
 const ask=q=>checkedReport(v,q,'56.01 cm');
 for(const q of ['What was the last street reading at or before 10:54 EDT?', '截至10:54，街面最后的水深？','Last street reading by 10:54']){
  const engine={history:[{role:'assistant',content:'10:45:31 EDT · 54.31 cm'}],runTurn:async()=>({text:'10:45:31 EDT · 54.31 cm'})};
  reviewAnswers(engine,undefined,undefined,ask);
  assert.match((await engine.runTurn(q)).text,/10:45:31.*54.31 cm/);assert.doesNotMatch(engine.history[0].content,/10:59:12/);
 }
 assert.match(ask('First bay reading after 10:54 EDT?'),/11:00:00/);
 assert.match(ask('Last bay reading before 10:54?'),/10:48:00/);
 assert.match(ask('First bay reading at or after 10:54?'),/10:54:00/);
 assert.match(ask('Street reading before 08:30?'),/no sample/i);
});
test('absolute hours, locations and unsupported dates never inherit a Queens sample',()=>{
 const ask=q=>checkedReport(view('street','bay'),q,'56.01 cm');
 for(const q of ['What was the street reading at 10:54 pm EDT?','晚上10:54街道水深？','Nearest street reading at 10:54 am Pacific time?','Street reading at 10:54 UTC?','Street reading at 10:54 on 20 Sep 2023?','Street reading at 10:54 on 2024-09-21?','Street reading at 10:54 CEST?']){
  assert.doesNotMatch(ask(q),/52.10|56.01|1.54229/,q);
 }
 assert.match(ask('What street reading is closest to 14:54 UTC?'),/10:54 EDT.*\n.*52.10 cm/);
 for(const q of ['Was water measured on Beach 86th Street at 10:54?', 'Depth at 10:54 on Beach Channel Drive?', '85街10:54水深？']){
  assert.match(ask(q),/no .*sensor|没有.*测/i);assert.doesNotMatch(ask(q),/52.10|56.01/);
 }
});
test('inlet inventory and timing requests are independent, including partial receipts',()=>{
 const q='What was the closest street reading at 10:54 and which inlet IDs are mapped?';
 const answer=checkedReport(view('street','drain'),q,'');
 assert.match(answer,/52.10 cm/);assert.deepEqual(answer.match(/CB\d+/g),data('drain').ids);
 const partial=ledger({street:{state:'answer'},drain:{state:'deny'}},new Map([['street',data('street')],['drain',data('drain')]]));
 const r=checkedReport(partial,q,'');assert.match(r,/52.10 cm/);assert.doesNotMatch(r,/CB\d+/);
});
test('date, zone, street and Chinese directional counterexamples',()=>{
 const ask=q=>checkedReport(view('street','bay'),q,'52.10 cm');
 assert.match(ask('10:54以前水深'),/10:45:31.*54.31/);
 assert.match(ask('10:54以后潮位'),/11:00:00/);
 for(const q of ['reading at 10:54 KST','1999-09-20 10:54水深','10:54水深，1999年9月20日','Main Street depth at 10:54','depth at 10:54 on Main Street','Water measured on Oak Avenue at 10:54?']){
  assert.doesNotMatch(ask(q),/52.10|56.01|10:54:00/,q);
 }
});
test('different clocks keep each station separate and do not suppress IDs',()=>{
 const ask=q=>checkedReport(view('street','bay','drain'),q,'');
 for(const q of ['10:54水深和11:00潮位及排水口编号','Street depth at 10:54 and bay reading at 11:00 and which inlet IDs?']){
  const answer=ask(q);assert.match(answer,/10:59:12.*52.10 cm[\s\S]*11:00:00/);
  assert.doesNotMatch(answer,/10:54:00/);assert.deepEqual(answer.match(/CB\d+/g),data('drain').ids);
 }
});

test('a single cutoff reading stays singular when the second request is plural',()=>{
 const records=view('street','drain');
 for(const q of [
  'Ask City Records and Infrastructure. What was the last street reading at or before 10:54 EDT on Beach 84th on 20 Sep 2024 and which inlet IDs are mapped?',
  'Last street reading by 10:54 EDT and list all inlet IDs.',
  'What was the latest street depth as of 10:54? Identify each inlet ID.',
  '截至10:54的最后一条街道水深是多少？列出所有排水口编号。',
  '请列出每个排水口编号，以及截至10:54的街道最后一条读数。'
 ]){
  const text=checkedReport(records,q,'');
  assert.equal(text.match(/\d\d:\d\d:\d\d EDT · [\d.]+ cm/g)?.length,1,q+' '+text.slice(0,160));
  assert.match(text,/10:45:31 EDT · 54\.31 cm/);
  assert.deepEqual(text.match(/CB\d+/g),data('drain').ids);
  assert.doesNotMatch(text,/samples through|含截止时间|10:59:12/);
 }
});
test('asking for every reading preserves all real samples and the exact cutoff',()=>{
 for(const q of ['List every street water depth by 10:54 EDT and each inlet ID.',
  'List the set of street readings through 10:54 EDT.',
  '截至10:54列出街道读数及排水口编号。','截至10:54的街面水深有哪些？','截至10:54汇总街面水深和排水口编号。']){
  const text=checkedReport(view('street','drain'),q,'');
  assert.equal(text.match(/\d\d:\d\d:\d\d EDT · [\d.]+ cm/g)?.length,20,q+' '+text.slice(0,150));
  assert.doesNotMatch(text,/10:59:12/);
 }
});
