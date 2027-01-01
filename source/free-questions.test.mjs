import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ledger,checkedReport} from '../agent/evidence.mjs';
import {reviewAnswers} from './claim-guard.mjs';
import {cases} from './fixtures/questions.mjs';
const data=Object.fromEntries(['street','bay','drain','rain'].map(key=>[key,JSON.parse(readFileSync(new URL('../agent/data/'+key+'.json',import.meta.url))).payload]));
const view=(deny=false)=>ledger(Object.fromEntries(Object.keys(data).map(k=>[k,{state:deny?'deny':'answer'}])),new Map(Object.entries(data)));
const earlier=/10:45:31 EDT · 54\.31 cm/,later=/10:59:12 EDT · 52\.10 cm/;
const checks={
 streetMin:[/0\.00 cm · 08:33:17/,/54\.31|52\.10/],
 streetMax:[/56\.01 cm · 10:28:44/,/54\.31|52\.10/],
 streetLast:[earlier,later],streetNext:[later,earlier],streetNear:[later,earlier],
 bayBoth:[/10:48:00 EDT · 1\.55753 m NAVD88[\s\S]*11:00:00 EDT · 1\.524 m NAVD88/,/1\.54229/],
 twoPlaces:[/10:59:12 EDT · 52\.10 cm[\s\S]*Beach 86th · (No|所问)/,/86th · \d/],
 wrongYear:[/2023.*(?:summaries|摘要)|summaries.*2023/i,/\d cm|NAVD88/],
 wrongPlace:[/No street sensor|没有实测/,/\d cm|NAVD88/],
 cutoffIds:[earlier,later]
};
test('bilingual question bank has at least 100 distinct, labeled prompts',()=>{
 assert.ok(new Set(cases.map(x=>x.q)).size>=100);
 for(const k of Object.keys(checks))assert.ok(cases.filter(x=>x.kind===k).length>=10);
});
// Independent expected values, including legitimate model prose. Present
// both accurate and misleading drafts to the same post-processor.
const verifiedDraft={
 streetMin:'The minimum was 0.00 cm at 08:33:17.',
 streetMax:'The high was 56.01 cm at 10:28:44.',
 streetLast:'54.31 cm at 10:45:31.',streetNext:'52.10 cm at 10:59:12.',streetNear:'52.10 cm at 10:59:12.',
 bayBoth:'At 10:48:00 and 11:00:00 the elevations were 1.55753 and 1.524 m NAVD88.',
 twoPlaces:'Beach 84th recorded 52.10 cm at 10:59:12. No record for Beach 86th.',
 wrongYear:'Only 2023 peak summaries are available.',wrongPlace:'No sensor at that location in the data.',
 cutoffIds:'Last reading 54.31 cm at 10:45:31. No per-reading assignment. '+data.drain.ids.join(', ')
};
for(const {q,kind} of cases)test(kind+' '+q,async()=>{
 const draft='At 10:54 the sensor recorded 99.99 cm. CB111111.';
 const engine={history:[{role:'assistant',content:draft}],runTurn:async()=>({text:draft})};
 reviewAnswers(engine,undefined,undefined,(question,t)=>checkedReport(view(),question,t));
 const {text}=await engine.runTurn(q);
 assert.equal(text,engine.history[0].content);
 const [positive,negative]=checks[kind];
 const verified=checkedReport(view(),q,verifiedDraft[kind])||verifiedDraft[kind];
 for(const answer of [text,verified]){
  assert.match(answer,positive);assert.doesNotMatch(answer,negative);
  assert.doesNotMatch(answer,/99\.99|CB111111/);
 }
 if(kind==='cutoffIds'){
  assert.deepEqual(text.match(/CB\d+/g),data.drain.ids);
  assert.deepEqual(verified.match(/CB\d+/g),data.drain.ids);
  assert.match(text,/No per-reading|无法逐条/);
 }
 assert.doesNotMatch(checkedReport(view(true),q,draft),/\d cm|NAVD88|CB\d{6}/);
});
test('separate two dates with a common time and with distinct local times',()=>{
 const ask=q=>checkedReport(view(),q,'The peaks were identical.');
 for(const q of ['Nearest street depth to 10:54 for 2023 and 2024?', '2023年和2024年10:54街面水深？',
  'Bay reading at 09:10 on 29 Sep 2023 and street depth at 10:54 on 20 Sep 2024.']){
  const t=ask(q);assert.match(t,/2023/);assert.match(t,later);assert.doesNotMatch(t,/09:12:00/);
 }
 assert.match(ask('Minimum street depth in 2023?'),/summaries/);
 assert.match(ask('Maximum street depth on 29 Sep 2023?'),/42\.29 cm/);
 assert.match(ask('Street reading closest to 14:54 UTC'),later);
 assert.match(ask('Lowest and highest street readings between 10:45 and 11:00?'),/52\.10 cm.*10:59:12[\s\S]*54\.31 cm.*10:45:31/);
 assert.match(ask('水深在10:45到11:00范围内的平均值'),/53\.21 cm|53\.20 cm/);
});
test('grounded replies keep the correct observations even when reworded',()=>{
 for(const [q,fact] of [['What was the minimum street reading before 10:54?',/0.00 cm · 08:33:17/],['Nearest at 10:54?',later],['Last street reading before 10:54?',earlier]]){
  const correct=checkedReport(view(),q,'');
  assert.match(correct,fact);
  assert.equal(checkedReport(view(),q,correct),correct);
 }
});
test('a clock in one clause cannot constrain an aggregate from another year',()=>{
 const result=checkedReport(view(),'2023年9月29日10:00街道读数；2024年9月20日街道平均值','');
 const p=data.street.points;
 const average=(p.reduce((v,row)=>v+row[1],0)/p.length).toFixed(2);
 assert.ok(result.includes(average+' cm'));assert.doesNotMatch(result,/10:00/);
});
