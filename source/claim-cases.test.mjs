import test from 'node:test';
import assert from 'node:assert/strict';
import {checkAnswer} from './four-evidence.mjs';
import {cleanAnswer, reviewAnswers,unsafeClaim} from './claim-guard.mjs';

test('a caveat cannot override a specific claim before or after it',()=>{
 for(const claim of [
  'A blocked drain definitely caused this flood.', 'Backflow occurred.',
  'The tide was the most likely cause.', '76 seconds proves backflow.',
  'Beach 84th flooded primarily in conjunction with elevated bay water rather than local heavy rainfall, though available records cannot conclusively establish a single physical cause.',
  'The 76 second gap is the travel time.', 'No rain fell locally.',
  'The bay drove the flooding.', 'The grate was blocked.',
  '无法确定降雨量，海湾高水位是主因。','Rainfall is unknown, the bay caused the flood.', '排水口堵塞肯定导致了这场洪水。','海湾高水位是主因。','76 秒就是传播时间。','街口没有下雨。'
 ]){
  for(const example of [claim+' We cannot prove backflow.','无法证明因果。但'+claim,'We cannot establish causality, but '+claim]){
   const checks=checkAnswer(example);assert(!checks.noContradiction,example);assert(!checks.limitation,example);
  }
 }
});
test('questions, limitations, facts and hypothetical settings survive',()=>{
 for(const text of ['Cannot establish the cause or prove a blocked drain.', 'Was a drain blocked?', 'The inventory confirms 10 inlets.', 'The station confirms a trace of rain.',
  'High bay levels can suppress drainage in this model.', 'JFK reported only a trace, which cannot rule out local rain.',
  'Weather reports do not prove local rainfall. A blocked drain remains a hypothesis.',
  'The sample gap is 76 seconds. We cannot infer travel time or backflow.',
  '不能证明倒灌路径。','如果排水口堵塞会发生什么？','模拟中排水减少导致水深增加。'])assert(!unsafeClaim(text),text);
});
test('host keeps only the reviewed answer in chat history',async()=>{
 const reply='Flooding was caused by a blocked drain. This cannot prove causality.';
 const engine={history:[],async runTurn(){this.history.push({role:'assistant',content:reply});return {text:reply,turnId:12}}};
 reviewAnswers(engine,()=>['Street · 56.01 cm']);
 const r=await engine.runTurn('Why?');assert.equal(r.turnId,12);assert.equal(engine.history[0].content,r.text);
 assert.match(r.text,/Evidence check.*withheld/);assert.match(r.text,/56.01 cm/);assert.doesNotMatch(r.text,/was caused/);
 assert.equal(cleanAnswer('Starting scene (`beforeCm`): 0 cm. Undo (website_undo_scene).'),'Starting scene: 0 cm. Undo.');
});
test('refused water reconstructs only current successful evidence, independently of units and script',async()=>{
 for(const text of ['','海湾峰值为158厘米，两峰相差七十六秒。','The bay peaked at 5.18 feet. The difference was one minute sixteen seconds.']){
  const engine={history:[],async runTurn(){this.history.push({role:'assistant',content:text+' 5.18 ft'});return {text,presentation:{note:'5.18 ft'},privateData:{}}}};
  reviewAnswers(engine,()=>['Street · sample available'],()=>true);
  const result=await engine.runTurn('What is the gap?');
  assert.equal(result.presentation,null);assert.equal(result.privateData,null);
  assert.equal(result.text,engine.history[0].content);
  if(text)assert(!result.text.includes(text));assert.doesNotMatch(result.text,/5.18/);assert.match(result.text,/cannot verify.*[\s\S]*Street · sample available/);
 }
});

test('causal mechanisms and water travel claims survive punctuation and caveats', () => {
 for (const claim of [
  'A blocked drain, not the bay, caused this flood.',
  'A clogged inlet (not the tide) triggered the flooding.',
  'The flood was the result of a clogged inlet.',
  'Water flowed from the bay into the street through the drains.',
  'The bay was not just a factor — it caused the flood.',
  'The water reached the street in 76 seconds.',
  'The water reached the street in 81 seconds?',
  '洪水是排水口堵塞的结果。',
  '海水通过排水管流到了街上。',
  '水在 81 秒后到达街口。',
 ]) {
  for (const text of [claim + ' We cannot prove backflow.', '无法证明因果。但' + claim,
   'We cannot establish causality, but ' + claim,
   'We cannot prove backflow; ' + claim]) {
   assert(unsafeClaim(text), text);
  }
 }
});

test('tentative explanations, conditional consequences and observations remain visible', () => {
 for (const text of [
  'A blocked drain is a possible cause, but the records cannot establish it.',
  'If the inlet was blocked, it caused the modeled depth increase.',
  'Rainfall caused the depth increase in this model.',
  'The station confirmed that only trace rainfall fell at the airport.',
  '雨量站证实了机场当天只有微量降水。',
  '如果排水口堵塞，排水减少可能导致水深增加。',
  '排水口堵塞可能是洪水的原因，但现有记录不能证实。',
 ]) {
  assert(!unsafeClaim(text + ' We cannot prove backflow.'), text);
 }
});
