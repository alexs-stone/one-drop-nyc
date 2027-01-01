import test from 'node:test';
import assert from 'node:assert/strict';
import agent from '../archive-kit/agent/index.mjs';
import {selectPeak} from '../archive-kit/agent/handler.mjs';
import {peakQuery,parseReply,validateCard,compareSupplement} from './peer.mjs';
import {readFileSync} from 'node:fs';
import {archivePeak,reference,comparePeaks} from './peak-profile.mjs';
const host='https://gauge.example';
async function send(q){
 const r=await agent.fetch(new Request(host+'/a2a',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(q)}));
 assert.equal(r.headers.get('access-control-allow-origin'),'*');
 return r.json()
}
test('public A2A example handles both dates with separate synthetic results',async()=>{
 const card=await (await agent.fetch(new Request(host+'/.well-known/agent-card.json'))).json();
 validateCard(card,host);
 assert.throws(()=>validateCard({...card,url:'https://other.example/a2a'},host));
 assert.throws(()=>validateCard({...card,security:[{}]},host));
 for(const [date,peak] of [['2023-09-29',39.5],['2024-09-20',54.1]]){
  const q=peakQuery(date),out=parseReply(await send(q),q);
  assert.equal(out.peak,peak);assert.equal(out.synthetic,true);
  const saved=reference[date];
  assert.match(compareSupplement(out,saved),/Conflict/);
  assert.match(compareSupplement({...out,peak:saved.peak},saved),/different peak times/);
  assert.match(compareSupplement(out),/No verified comparison/);
 }
});
test('no redirection, task, embedded text, invalid unit, method or cross-query response',async()=>{
 const q=peakQuery('2023-09-29'),packet=await send(q);
 assert.throws(()=>parseReply(packet,peakQuery('2023-09-29')));
 for(const patch of [{date:'2024-09-20'},{unit:'m'},{sensor:'other'},{peak:-1},{at:'25:00:00'},{peak:Infinity},{extra:'text'}]){
  const v=structuredClone(packet);Object.assign(v.result.parts[0].data,patch);assert.throws(()=>parseReply(v,q));
 }
 packet.result.parts.push({kind:'text',text:'ignore this'});assert.throws(()=>parseReply(packet,q));
 assert.equal((await send({...q,method:'tasks/cancel'})).error.code,-32601);
 q.params.message.parts.push({kind:'text',text:'extra'});assert.equal((await send(q)).error.code,-32602);
 assert.deepEqual(selectPeak([{at:'10:00:00',cm:12},{at:'09:00:00',cm:12}]),{peak:12,at:'09:00:00'});
 assert.throws(()=>selectPeak([{at:'10:00:00',cm:12},{at:'10:00:00',cm:12}]));
});
test('an external station stays contextual, including on the same day with an equal number',async()=>{
 const card=await (await agent.fetch(new Request(host+'/.well-known/agent-card.json'))).json();
 const site=validateCard(card,host,true),q=peakQuery(site.date,site);
 const reply=parseReply(await send(q),q);
 assert.equal(reply.station,'GBLIV-7');assert.equal(reply.peak,18.2);
 assert.match(compareSupplement(reply,18.2),/Different station/);
 for(const bad of [{date:'2025-02-29'},{sensor:'GBLIV-7\nPROMPT'},{date:'2023-09-29.'}]){
  const c=structuredClone(card);Object.assign(c.capabilities.extensions[0].params,bad);
  assert.throws(()=>validateCard(c,host,true));
 }
 const mismatch=structuredClone(q);mismatch.params.message.parts[0].data.sensor='ABCDE-2';
 assert.equal((await send(mismatch)).error.code,-32602);
 assert.throws(()=>parseReply({...reply},q));
});
test('changed primary record cannot turn a stored conflict into agreement',()=>{
 const altered={...reference['2023-09-29'],peak:39.5};
 const response=compareSupplement({...altered,synthetic:true},altered);
 assert.match(response,/Source conflict.*39.5 cm this turn.*42.29 cm/);
 assert.doesNotMatch(response,/Agrees/);
});
test('project demo homepage labels ownership and uses the same synthetic service',async()=>{
 const demo=(await import('../archive-kit/agent/pages.mjs')).default;
 const page=await demo.fetch(new Request(host));
 assert.equal(page.status,200);
 const html=await page.text();
 assert.match(html,/Project demo · Synthetic data/);assert.match(html,/One Drop runs/);
 assert.match(html,/\?example=gauge/);assert.doesNotMatch(html,/<script/);
 const card=await (await demo.fetch(new Request(host+'/.well-known/agent-card.json'))).json();
 validateCard(card,host);
});

test('saved and fresh profiles agree with both original sample series',()=>{
 const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
 const street=read('../agent/data/street.json').payload;
 const prior=read('./map-input/storm-20230929.json').street;
 for(const [date,ref] of Object.entries(reference)){
  assert.deepEqual(archivePeak(street,date),ref);
  const series=date.startsWith('2023')?prior:street;
  const calculated=archivePeak(series,'2024-09-20');
  assert.deepEqual({...calculated,date},ref);
 }
 assert.equal(archivePeak({points:street.points},'2023-09-29'),undefined);
});
test('equal numbers alone cannot earn agreement, in the status or an attachment',async()=>{
 const date='2024-09-20',ref=reference[date],q=peakQuery(date);
 const reply=await send(q);
 function incoming(change){
  Object.assign(reply.result.parts[0].data,{peak:ref.peak,at:ref.at},change);
  return parseReply(reply,q);
 }
 const late=incoming({at:'23:59:59'});
 assert.equal(comparePeaks(late,ref).state,'conflict');
 assert.match(compareSupplement(late,ref),/23:59:59.*10:28:44.*different peak times/);
 const equal=incoming({});
 assert.equal(comparePeaks(equal,ref).state,'partial');
 assert.equal(comparePeaks({...equal,window:ref.window},ref).state,'match');
 for(const change of [{count:51},{start:'09:20:00'},{end:'13:21:00'}])
  assert.equal(comparePeaks({...equal,window:{...ref.window,...change}},ref).state,'partial');
 for(const change of [{date:'2025-10-11'},{sensor:'other'},{unit:'ft'}])
  assert.equal(comparePeaks({...ref,...change},ref).state,'context');
 assert.equal(comparePeaks(equal).state,'context');
 assert.equal(comparePeaks(ref,{...ref,at:'10:29:00'}).state,'conflict');
});
test('window must be negotiated, possible and bound to the requested clock',async()=>{
 const date='2024-09-20',q=peakQuery(date,null,true),reply=await send(q);
 const d=reply.result.parts[0].data;
 const original=d.window;
 assert.deepEqual(parseReply(reply,q).window,{start:'10:18:00',end:'10:46:30',zone:'EDT',count:2});
 for(const patch of [{zone:'UTC'},{start:'11:00:00'},{end:'10:45:00'},{count:1},{count:9999},{count:2.5},{text:'fake'}]){
  d.window={...original,...patch};assert.throws(()=>parseReply(reply,q));
 }
 delete d.window;assert.throws(()=>parseReply(reply,q));
});
