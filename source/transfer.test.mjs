import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {recordTransfers,transferKey} from '../agent/transfer.mjs';
import {registerRecord} from '../agent/record.js';

const text=JSON.stringify({key:'rain',name:'Atmosphere',payload:{trace:true}});
const site={id:'rain',origin:'https://rain.example',integrity:'sha256-'+createHash('sha256').update(text).digest('base64')};
const reader='https://lab.example', url=site.origin+'/record.json';
const response=(data=text,extra={})=>Object.defineProperty(new Response(data),'url',{value:extra.url??url});
const signal=()=>new AbortController().signal;

test('one approved transfer uses the pinned archive, no cookies or cache, and cannot be shared',async()=>{
 const events=[];
 const t=recordTransfers((u,opts)=>{events.push([u,opts]);return response()});
 assert.equal(await t.take(site,'guide',signal()),undefined);
 t.begin(site,'guide');
 assert.throws(()=>t.begin(site,'guide'));
 await assert.rejects(t.take(site,'other',signal()));
 await assert.rejects(t.take({...site,origin:'https://other.example'},'guide',signal()));
 assert.equal(await t.take(site,'guide',signal()),text);
 await assert.rejects(t.take(site,'guide',signal()));
 assert.equal(events.length,1);
 const [u,{signal:s,...options}]=events[0];
 assert.equal(u,url);assert(!s.aborted);
 assert.deepEqual(options,{credentials:'omit',mode:'cors',cache:'no-store',referrerPolicy:'no-referrer',
  redirect:'error',priority:'high',integrity:site.integrity});
 t.clear();assert(s.aborted);
});

test('a revoked body cannot cross turns even if transport ignores cancellation',async()=>{
 const held=Promise.withResolvers(),requests=[];
 const t=recordTransfers((u,{signal})=>{
  requests.push(signal);return requests.length===1?held.promise:response();
 });
 t.begin(site,'first');
 const old=t.take(site,'first',signal());
 t.clear('rain');assert(requests[0].aborted);
 t.begin(site,'second');held.resolve(response());
 await assert.rejects(old);
 assert.equal(await t.take(site,'second',signal()),text);
 assert(!requests[1].aborted);t.clear();
});

test('cancel the action while waiting for the bytes and do not start another download',async()=>{
 let count=0;
 const t=recordTransfers((u,{signal})=>new Promise((_,reject)=>{
  count++;signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
 }));
 const action=new AbortController();
 t.begin(site,'a');const read=t.take(site,'a',action.signal);
 action.abort();
 await assert.rejects(read);await assert.rejects(t.take(site,'a',signal()));
 assert.equal(count,1);t.clear();
});

test('a failed, redirected, empty or oversized transfer cannot become a normal read',async()=>{
 for(const result of [()=>{throw TypeError()},()=>new Response('bad',{status:503}),
  ()=>response(''),()=>response('x'.repeat(16385)),()=>response(text,{url:reader+'/record.json'})]){
  const t=recordTransfers(result);
  t.begin(site,'a');await assert.rejects(t.take(site,'a',signal()));
  await assert.rejects(t.take(site,'a',signal()));t.clear();
 }
});

test('publisher verifies the exact release and caller, even if the host claims success',async t=>{
 mockFrame(t);
 let definition;
 registerRecord({register:d=>definition=d},reader,site.integrity);
 assert.deepEqual(definition.slyData,{reads:[transferKey]});
 const network=t.mock.method(globalThis,'fetch',async()=>response());
 const read=(bytes,callerOrigin=reader,args={})=>definition.execute(args,{callerOrigin,slyData:{[transferKey]:bytes}});
 assert.equal((await read(text)).trace,true);
 for(const bytes of [null,{},'',text+' ',text.replace('true','false'),'x'.repeat(16385)]){
  assert.equal((await read(bytes)).ok,false);
 }
 assert.equal((await read(text,site.origin)).ok,false);
 assert.equal((await read(text,reader,{caseId:'hk'})).ok,false);
 assert.equal(network.mock.callCount(),0);
 assert.equal((await definition.execute({})).trace,true);
 assert.equal(network.mock.callCount(),1);
});

test('a city transfer requires one exact publisher-pinned case and no other arguments',async t=>{
 mockFrame(t);
 const bytes=Buffer.from(JSON.stringify({key:'rain',name:'Atmosphere',cases:{hk:{text:'HQ · 雨量'}}})).toString('base64');
 const pin='sha256-'+createHash('sha256').update(bytes).digest('base64');
 let definition;
 registerRecord({register:d=>definition=d},reader,site.integrity,pin);
 const network=t.mock.method(globalThis,'fetch',async()=>response());
 const read=(args,value=bytes,callerOrigin=reader,other={})=>definition.execute(args,{callerOrigin,slyData:{dropCaseV1:value,...other}});
 assert.equal((await read({caseId:'hk'})).text,'HQ · 雨量');
 for(const args of [{},{caseId:'hk',compare:false},{caseId:'york'},{caseId:'ny'},{time:'09:00'}])
  assert.equal((await read(args)).ok,false);
 assert.equal((await read({caseId:'hk'},bytes+' ')).ok,false);
 assert.equal((await read({caseId:'hk'},bytes,site.origin)).ok,false);
 assert.equal((await read({caseId:'hk'},bytes,reader,{dropRecordV1:text})).ok,false);
 assert.equal(network.mock.callCount(),0);
});

function mockFrame(t){
 const window={},oldWindow=globalThis.window,oldParent=globalThis.parent;
 globalThis.window=globalThis.parent=window;
 t.after(()=>{
  if(oldWindow===undefined)delete globalThis.window;else globalThis.window=oldWindow;
  if(oldParent===undefined)delete globalThis.parent;else globalThis.parent=oldParent;
 });
}
