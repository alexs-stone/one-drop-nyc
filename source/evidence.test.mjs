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

function ask(question,draft,which=ids){
 const view=ledger(Object.fromEntries(which.map(k=>[k,{state:'answer'}])),data);
 return checkedReport(view,question,draft)||draft;
}
test('check quantities without relying on a peak keyword in the prompt',()=>{
 for(const [q,bad,station,truth] of [
  ['当天街面积水最深多少厘米？','最高80厘米。','street',/56\.01/],
  ['How deep did the water get on Beach 84th?','It reached 80 cm.','street',/56\.01/],
  ['How many in the inventory?','There are 27 mapped inlets.','drain',/10 mapped/],
  ['Inlet count?','There are twenty-seven mapped inlets.','drain',/10 mapped/],
  ['Street reading?','The water reached eighty cm.','street',/56\.01/],
  ['有多少个已登记排水口？','共二十七个。','drain',/10 个/],
  ['Tell me about local rain.','The airport proves the block stayed completely dry.','rain',/cannot rule out local rain/],
  ['街区有降雨吗？','机场说明街区滴雨未下。','rain',/机场日雨量/],
  ['How high was Inwood?','It was 1.58 cm.','bay',/1\.57886 m NAVD88/]
 ]){
  const text=ask(q,bad,[station]);
  assert(!text.includes(bad),text);assert.match(text,truth);
  assert(!ask(q,bad,[]).includes(bad),q);
 }
});
test('bind the value to a source, date, unit and clock, including wrong claims made from real digits',()=>{
 for(const bad of [
  'Beach 84th peaked at 42.29 cm in 2024.', 'Inwood reached 56.01 cm.',
  'The street peaked at 56.01 m.', 'The street peaked at 56.01 cm at 10:30:00.',
  'Beach 84th peaked at 56.01 cm on 21 Sep 2024.', 'The street peaked at 52.10 cm.',
  'The street peak was 56.01 cm at 10:28:44 UTC.', 'JFK received 204.5 mm in 2024.',
  'The bay peaked first.', 'In 2024 the bay peaked before the street.',
  'At 10:59:12, the street was 56.01 cm.', 'The street reached 56.01 cm at Beach 88th.',
  '2024 年街道先达峰，相差 805 秒。','2023 年街道水深为 56.01 厘米。'
 ])assert(!ask('Summarize 2024.',bad).includes(bad),bad);
 assert.equal(ask('What did FloodNet report at 10:59:12?', 'Street depth at 10:59:12 was 52.10 cm.'),'Street depth at 10:59:12 was 52.10 cm.');
 assert.equal(ask('What did the bay record?', 'Inwood reached 1.57886 m NAVD88 at 10:30:00.'),'Inwood reached 1.57886 m NAVD88 at 10:30:00.');
});
test('retain warranted explanations, follow-up steps and correctly scoped one-station answers',()=>{
 const time='Six-minute samples cannot establish travel time.';
 const advice='Check the local water authority and request an inspection report.';
 const why=ask('Which peak came first and why is timing inconclusive?','The bay peaked first. '+time);
 assert(why.includes(time),why);assert.match(why,/street first/);assert.doesNotMatch(why,/bay peaked first/);
 const follow=ask('Who has inspection reports and can a peak prove blockage?',advice+' The inlet was blocked.');
 assert(follow.includes(advice));assert.doesNotMatch(follow,/inlet was blocked/);
 const rain=ask('How much rain did JFK record in 2023?','JFK recorded 204.5 mm.',['rain']);
 assert.equal(rain,'JFK recorded 204.5 mm.');
 const both=ask('Compare JFK rain on both dates.','JFK measured 1 mm.',['rain']);
 assert.match(both,/trace.*\n.*204.5 mm/);assert.doesNotMatch(both,/pair|order/);
 assert.notEqual(why,follow);assert.notEqual(why,ask('Which peaked first?', 'Bay first.'));
});
test('app replaces only the offending sentence and the stored assistant message, discarding hidden fields',async()=>{
 const bad='It reached **80 cm**.',safe='Request the original inspection log.';
 const view=ledger({street:{state:'answer'}},data);
 const engine={history:[],async runTurn(){
  const text=bad+' '+safe;
  this.history.push({role:'assistant',content:text+' hidden 80 cm'});
  return {text,presentation:{value:80},privateData:{value:80}};
 }};
 reviewAnswers(engine,()=>[],()=>false,(q,t)=>checkedReport(view,q,t));
 const result=await engine.runTurn('How deep did the water get?');
 assert.equal(engine.history.at(-1).content,result.text);
 assert(result.text.includes(safe));assert.match(result.text,/56\.01/);
 assert.doesNotMatch(JSON.stringify(result),/80 cm/);
 assert.equal(result.presentation,null);assert.equal(result.privateData,null);
});
test('a simulated scenario cannot excuse a contradictory archive sentence',()=>{
 const text=ask('Compare my simulated cell with historical records.','My simulation starts at 0 cm. The observed street peak was 90 cm.');
 assert.match(text,/starts at 0 cm/);assert.doesNotMatch(text,/90 cm/);assert.match(text,/56\.01/);
});
test('Hong Kong archives use only their own current records, including model limitations',()=>{
 for(const [city,sites,bad,pattern] of [
  ['hk',['rain','drain'],'JFK recorded 204.5 mm.',/158\.1 mm.*201\.0 mm/],
  ['hk',['bay','street'],'The tank opened at 21:45.',/47,000.*hypothetical/]
 ]){
  const records=new Map(sites.map(k=>[k,{caseId:city,record:JSON.parse(readFileSync(new URL('../agent/data/'+k+'.json',import.meta.url))).cases[city]}]));
  const view=ledger(rows,records);
  const out=checkedReport(view,'What happened?',bad+' Ask for the original report.',city);
  assert(!out.includes(bad));assert.match(out,pattern);assert.match(out,/Ask for the original report/);
 }
});
test('date headings bind across sentences and cannot lend another year a reading',()=>{
 const wrong='2023年。街道采样峰值为56.01 cm。';
 const checked=ask('街道采样峰值是多少？',wrong,['street']);
 assert.match(checked,/2024 年.*56\.01.*\n.*2023 年.*42\.29/);assert.doesNotMatch(checked,/2023 年.*56\.01/);
 const v=ledger({street:{state:'answer'}},new Map([['street',{points:data.get('street').points}]]));
 const partial=checkedReport(v,'Street peak?','2023.\nThe street peak was 56.01 cm.');
 assert.match(partial,/2023 reading unavailable/);assert.match(partial,/2024.*56\.01/);assert.doesNotMatch(partial,/42\.29/);
});
test('mixed model queries never authorize unearned observations or attribution',()=>{
 for(const sources of [[],['street']]){
  const answer=ask('模拟场景和实际街道水深有何区别？','模拟起点是 0 cm。街道实际水深为99 cm。',sources);
  assert.match(answer,/模拟起点是 0 cm/);assert.doesNotMatch(answer,/99 cm/);
  assert.doesNotMatch(ask('Compare the simulation and measurements.','It reached 80 cm.',sources),/80 cm/);
  const joined=ask('模拟场景和实际街道水深有何区别？','模拟起点是0 cm，街道实际水深为99 cm。',sources);
  assert.match(joined,/模拟起点是0 cm/);assert.doesNotMatch(joined,/99 cm/);
  assert.doesNotMatch(ask('街道为何积水？','街面积水是海湾潮位过高所致。',sources),/所致/);
  const cause=ask('为什么街道积水？','街面积水是因为海湾潮位过高。建议索取流量记录。',sources);
  assert.doesNotMatch(cause,/是因为/);assert.match(cause,/建议索取流量记录/);
 }
});
test('supplement verdict is exclusive while focused inspection steps and scene context survive',async()=>{
 const draft='模拟起点是0 cm，街道实际水深为99 cm。请核对，附件数值错误。请核对采样窗口。';
 const v=ledger({street:{state:'answer'}},data);
 const engine={history:[],async runTurn(){
  this.history.push({role:'assistant',content:draft});return {text:draft};
 }};
 reviewAnswers(engine,()=>[evidenceText(v)],()=>false,(q,t)=>checkedReport(v,q,t),
  ()=>({label:'Supplement',report:()=>'Agrees with City Records.'}));
 const {text}=await engine.runTurn('模拟场景和实测水深及附件有何不同？');
 assert.equal(text,engine.history.at(-1).content);
 assert.match(text,/Agrees with City Records[\s\S]*模拟起点是0 cm[\s\S]*核对采样窗口/);
 assert.doesNotMatch(text,/附件数值错误|99 cm/);
});
test('explicit date and source narrow a correction even if all stations answered',()=>{
 const corrected=ask('How much rain did JFK record in 2023?','In 2024. JFK measured 56.01 cm.');
 assert.match(corrected,/204\.5 mm/);
 assert.doesNotMatch(corrected,/2024|56\.01|NAVD88|inlets|pair/);
 const pair=ask('Compare both dates at JFK.','In 2023, JFK received 100 mm.');
 assert.match(pair,/trace.*\n.*204\.5 mm/);assert.doesNotMatch(pair,/street first|pair|inlets/);
});
test('the full four-archive starter must work even with an uninformative draft',()=>{
 const q='Could the bay explain the Beach 84th flood on 20 Sep 2024? Ask City Records, Water, Atmosphere and Infrastructure. Cite both peaks, times, gap in seconds, datum, sampling interval, JFK rain and inlet count. What remains unknown?';
 const text=ask(q,'Look for a time-matched inspection.');
 assert(Object.values(checkAnswer(text)).every(Boolean),text);
 assert.match(text,/Look for a time-matched inspection/);assert.doesNotMatch(text,/2023/);
});

test('an address in a mixed scenario is not a failed archive query',()=>{
 const view=ledger({rain:rows.rain,drain:rows.drain},data);
 for (const question of ['Read my current scene at cell 82 on Beach 84th St. Ask Infrastructure and Atmosphere for inventory and rain.',
                         '模拟第82格的排水变化，询问雨量与排水口清单。']){
  const answer=checkedReport(view,question,'Simulation Results (Cell 82, Beach 84th St at 10:54 EDT)\nStarting Scene Depth: 0 cm\nStorm at 65% Capacity: 44.2 cm\nStorm at 30% Capacity: 44.4 cm\nDrainage effect: 0.2 cm\nStreet sensor measured 80 cm.','ny');
  assert.doesNotMatch(answer,/80 cm|City Records/);
  assert.match(answer,/44\.2[\s\S]*44\.4[\s\S]*0\.2/);
  assert.match(answer,/Infrastructure/);assert.match(answer,/Atmosphere/);
 }
 for(const asked of ['Street water depth vs simulated depth?', 'Show observed street depth and simulated depth.','实测街道水深与模拟水深如何比较？']){
  const answer=checkedReport(view,asked,'Inspect the inlet after the storm.','ny');
  assert.match(answer,/City Records.*(?:unavailable|未取得|没有)/);
 }
 const missing=checkedReport(view,'Street depth vs simulated depth?','The street depth was 80 cm.','ny');
 assert.match(missing,/City Records.*unavailable/);assert.doesNotMatch(missing,/80 cm/);
 const denied=ledger({rain:rows.rain,drain:rows.drain,street:{state:'deny'}},data);
 assert.match(checkedReport(denied,'Read my current scene and ask City Records','Street sensor measured 80 cm.','ny'),/City Records/);
});

test('after filtering prose, rebuild dates without orphan headings, stale source lists or attributed flooding',()=>{
 const corrected=ask('Compare both events and peak times.',
  'Local rainfall is unknown, nor does it account for tidal backwater and coastal bay levels that directly influence street flooding.\nTiming & Peaks:\n2024 peak 92 cm.\nWhat Remains Unknown:\nAsk for inspection notes.\nSources:\n[City Records](https://example.test/)\nWater');
 assert.match(corrected,/Evidence check.*withheld/);
 assert.match(corrected,/What Remains Unknown:\nAsk for inspection notes/);
 assert.match(corrected,/76 seconds apart.*street first[\s\S]*805 seconds apart.*bay first/);
 assert.doesNotMatch(corrected,/directly influence|Timing & Peaks|92 cm|Sources:|example\.test/);
 const records=new Map(['bay','street'].map(k=>[k,{caseId:'hk',record:JSON.parse(readFileSync(new URL('../agent/data/'+k+'.json',import.meta.url))).cases.hk}]));
 const y=checkedReport(ledger(rows,records),'Hong Kong?', 'Observed Events:\nThe tank opened at 21:45.\nHypothetical Alternative:\nWater\nCity Records','hk');
 assert.doesNotMatch(y,/Observed Events|Hypothetical Alternative|21:45/);
 assert.match(y,/47,000.*hypothetical/);
});
test('the observed flood cannot be attributed to a reverse pipe flow scenario',()=>{
 const v=ledger(rows,data);
 const answer=checkedReport(v,'Could the bay explain the Beach 84th flood? Cite both peaks and the gap in seconds.',
  'A plausible mechanism is bay water backflowing through drainage infrastructure onto the street. Hydraulic modeling would test this.');
 assert.match(answer,/could slow gravity drainage/);
 assert.match(answer,/no reverse pipe flow/);
 assert.doesNotMatch(answer,/backflowing through/);
});
