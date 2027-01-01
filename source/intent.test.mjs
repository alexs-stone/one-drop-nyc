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
