import {test} from 'node:test';
import assert from 'node:assert/strict';
import {unsafeClaim, tidyAnswer} from './claim-guard.mjs';

test('blocks a disclaimer followed by a direct claim', () => {
  assert.equal(unsafeClaim('A cause is unknown, but high tides directly influenced street flooding.'), true);
});

test('blocks a direct claim about street flooding', () => {
  assert.equal(unsafeClaim('Heavy rain will flood this street.'), true);
});

test('keeps a local negation about lack of evidence', () => {
  assert.equal(unsafeClaim('There is no evidence that this street floods.'), false);
});

test('keeps a hypothesis', () => {
  assert.equal(unsafeClaim('If the drain were blocked, this street might flood.'), false);
});

test('keeps a simulation result', () => {
  assert.equal(unsafeClaim('The simulation indicates this street could flood.'), false);
});

test('keeps a peak observation', () => {
  assert.equal(unsafeClaim('Observed peak water depth on the street was 8 cm.'), false);
});

test('removes empty English and Chinese headings and standalone source labels', () => {
  const result = tidyAnswer('# Summary:\n结论：\n## Sources\nCity Records\nWater\nAtmosphere\nStreet');
  assert.equal(result.trim(), '');
});

test('preserves headings with body text, URLs, and inline content', () => {
  const result = tidyAnswer('## Summary: Minor ponding was observed.\nhttps://example.org/record\nSource: City Records');
  assert.match(result, /Summary: Minor ponding was observed\./);
  assert.match(result, /https:\/\/example\.org\/record/);
  assert.match(result, /Source: City Records/);
});

test('an unrelated uncertainty must not hide an affirmative attribution',()=>{
 for(const s of [
  'Tides did not directly influence flooding.', 'Tides did not lead to flooding.', '潮汐没有导致积水。',
  'Rain did not worsen street flooding.',
  'Rain worsened street flooding.', '降雨直接加重了街面积水。','尚不清楚潮汐何时导致积水。',
  'Rain did not cause street flooding but worsened it.',
  'We cannot establish that rain caused flooding but it worsened it.',
  'Rainfall alone is inconclusive because an airport measurement cannot exclude localized rainfall over the neighborhood, nor does it account for tidal backwater and coastal bay levels that directly influence street flooding.',
  'Street flooding was directly affected by tides, although a blockage is uncertain.',
  'Tidal backwater directly influenced flooding but the exact cause is unknown.',
  '海湾水位直接影响了街面积水，尚未证明倒灌。',
  '局地降雨未知，但街面积水受到海湾水位直接影响。'
 ])assert.equal(unsafeClaim(s),true,s);
 for(const s of [
  'We cannot establish that rain caused flooding but it might have worsened it.',
  'We cannot determine whether tides affected flooding.', '无法确定潮汐是否导致积水。',
  'We cannot infer that tides directly affected street flooding.',
  'Bay water could contribute to flooding.',

  '降雨可能加重街面积水。',
  'We have not yet established that tides directly affected street flooding.',
  'The simulation shows high tides affecting street flooding.',
  '没有证据表明海湾水位直接影响了街面积水。','海湾水位可能影响街面积水。'
 ])assert.equal(unsafeClaim(s),false,s);
});

test('cut headings at a removed source block and preserve body headings',()=>{
 for(const s of ['Observed Events:\n\nHypothetical Alternative:\n\nWater\nCity Records','**Sources:**\n- City Records\n- Water','## 来源\n海湾\n大气'])assert.equal(tidyAnswer(s),'');
 assert.equal(tidyAnswer('Timing & Peaks:\nWhat Remains Unknown:\nCoverage is limited.\nSources:\nWater'),'What Remains Unknown:\nCoverage is limited.');
 assert.equal(tidyAnswer('结论：\n时间接近。\n\n来源：\n海湾'),'结论：\n时间接近。');
});
