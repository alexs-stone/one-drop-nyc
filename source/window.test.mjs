import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../archive-kit/agent/handler.mjs';

const series={'2023-09-29':[{at:'08:40:00',cm:10},{at:'08:15:00',cm:20},{at:'08:27:30',cm:15}]};
const station={sensor:'GBLIV-7',date:'2025-07-01',rows:[{at:'09:10:00',cm:3},{at:'06:30:00',cm:4}]};
function request(data){
 return new Request('https://example.test/a2a',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:7,method:'message/send',params:{message:{kind:'message',messageId:'m',role:'user',parts:[{kind:'data',data}]}}})});
}
const local={date:'2023-09-29',sensor:'Q-beach-84-st-0me680',skill:'floodnet_peak',unit:'cm'};
async function call(data,opts={}){return handle(request(data),series,{station,...opts});}
async function resultData(response){return (await response.json()).result.parts[0].data;}

test('window uses chronological bounds from out-of-order samples',async()=>{
 const response=await call({...local,window:true});
 assert.equal(response.status,200);
 assert.deepEqual((await resultData(response)).window,{start:'08:15:00',end:'08:40:00',count:3,zone:'EDT'});
});

test('legacy request keeps the legacy response shape and card advertises the extension',async()=>{
 const data=await resultData(await call(local));
 assert.equal(Object.hasOwn(data,'window'),false);
 const card=await handle(new Request('https://example.test/.well-known/agent-card.json'),series,{station});
 assert.ok((await card.json()).capabilities.extensions.some(x=>x.uri==='urn:one-drop:sample-window:1'&&x.required===false));
});

test('rejects false window and extra query fields',async()=>{
 for(const data of [{...local,window:false},{...local,window:true,extra:1}]){
  const body=await (await call(data)).json();
  assert.equal(body.error.code,-32602);
 }
});

test('other station windows report UTC',async()=>{
 const query={date:station.date,sensor:station.sensor,skill:'street_depth_peak_utc',unit:'cm',window:true};
 const data=await resultData(await call(query));
 assert.deepEqual(data.window,{start:'06:30:00',end:'09:10:00',count:2,zone:'UTC'});
});
