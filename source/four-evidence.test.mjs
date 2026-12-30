import {test} from 'node:test';
import assert from 'node:assert/strict';
import {complete,checkAnswer,lacksBayFacts} from './four-evidence.mjs';
const ids=['a','b','c','d'],valid=['allow','fetch','read','return'].flatMap(step=>ids.map(id=>[id,step]));
test('overlapping reads from four sites can finish independently',()=>{
 const order=valid.slice(0,12).concat(valid.slice(12).reverse());
 assert(complete(ids,order));assert(complete(ids,valid));
});
test('one missing, duplicated, unknown or out-of-order receipt prevents a pass',()=>{
 assert(!complete([],[]));assert(!complete([...ids,'a'],valid));
 assert(!complete(ids,[['x','allow'],...valid]));
 for(let i=0;i<valid.length;i++){
  assert(!complete(ids,valid.filter((_,j)=>i!==j)));
  const duplicate=valid.slice();duplicate.splice(i,0,valid[i]);assert(!complete(ids,duplicate));
 }
 assert(!complete(ids,[valid[4],...valid.slice(1,4),valid[0],...valid.slice(5)]));
});
test('a headline alone cannot satisfy evidence checks or survive a withdrawal',()=>{
 const t='10:28:44 测得 56.01 cm。10:30 记录 1.57886 m NAVD88，每 6 分钟一次。JFK 微量。10 个雨水口。相差 76 秒，无法证明因果。';
 assert(Object.values(checkAnswer(t)).every(Boolean));
 assert(!lacksBayFacts(t));assert(!lacksBayFacts('相差 1 分 16 秒'));
 assert(lacksBayFacts('缺少海湾记录，无法给出时差。'));
 assert(!checkAnswer(t.replace('56.01','51.9')).street);
 assert(!checkAnswer(t.replace('76 秒','67 秒')).gap);
});
