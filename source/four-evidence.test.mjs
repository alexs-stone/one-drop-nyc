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
 for(const value of ['1.579','1.5789','1.57886','1.58','76 seconds','1 minute 16 seconds','76 秒','1 分钟 16 秒'])assert(!lacksBayFacts(value),value);
 assert(lacksBayFacts('缺少海湾记录，无法给出时差。'));
 assert(!checkAnswer(t.replace('56.01','51.9')).street);
 assert(!checkAnswer(t.replace('76 秒','67 秒')).gap);
 assert(!checkAnswer('176 seconds').gap);
});
test('limitation must deny a causal claim or a flow route',()=>{
 const good=[
  'Timing correlation does not prove a specific backflow route, pipe connection, or blockage.',
  '76 seconds cannot prove a backflow route.',
  '时间相关性不能证明特定倒灌路径、管道连接或堵塞。',
  '无法证明因果。'
 ];
 for(const text of good)assert(checkAnswer(text).limitation,text);
 const bad=[
  '76 seconds proves backflow. We cannot ignore it.',
  'This proves backflow. We cannot confirm the date.',
  '证明海湾导致内涝，我们不能忽视。',
  'We cannot ignore the 76 second gap.',
  '我们不能忽视这 76 秒。'
 ];
 for(const text of bad)assert(!checkAnswer(text).limitation,text);
});
