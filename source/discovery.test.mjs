import {test} from 'node:test';
import assert from 'node:assert/strict';
import {discoveryTransport} from '../agent/discovery.mjs';
import {receiptLine} from '../agent/progress.mjs';
const origin='https://water.example', name='water', id='bay';
const manifest=origin+'/agent-manifest.json', network=origin+'/water.network.json', links=origin+'/links.json';
const omit={credentials:'omit'}, dynamic={...omit,cache:'no-store'};
function harness(allowed=true,respond=async url=>new Response(url)) {
  const calls=[], trace=new EventTarget(), lifecycle=new EventTarget();
  const {request,bind}=discoveryTransport([{id,name,origin}],(url,options)=>{
    calls.push({url,options});
    return respond(url,options);
  });
  bind({trace}, k=>allowed && k===id,lifecycle);
  const span=(phase,details={})=>trace.dispatchEvent(new CustomEvent('event',{detail:{
    kind:'remote_fetch',phase,peerOrigin:new URL(origin).host,url:origin+'/'+name,id:'s1',...details
  }}));
  return {request,span,calls,lifecycle};
}

test('discovery reads three real files in parallel only in an approved span',async()=>{
  const {request,span,calls}=harness();
  span('start'); assert.equal(calls.length,0);
  const first=request(manifest,omit);
  assert.deepEqual(calls.map(c=>c.url),[manifest,network,links]);
  assert(calls.every(c=>c.options.credentials==='omit'&&c.options.redirect==='error'));
  assert.equal(calls[2].options.cache,'no-store');
  assert.equal(await (await first).text(),manifest);
  assert.equal(await (await request(origin+'/./water.network.json',omit)).text(),network);
  assert.equal(await (await request(links,dynamic)).text(),links);
  assert.equal(calls.length,3);
  span('end'); await request(network,omit);assert.equal(calls.length,4);
});

test('no speculative reads without a grant, with an unrelated span or for a nonstandard request',async()=>{
  for(const [allowed,details] of [[false,{}],[true,{url:origin+'/unlisted'}],[true,{peerOrigin:'foreign.example'}]]){
    const {request,span,calls}=harness(allowed);
    span('start',details);assert.equal(calls.length,0);
    await request(manifest,omit);assert.deepEqual(calls,[{url:manifest,options:omit}]);
  }
  const {request,span,calls}=harness();span('start');
  const inputs=[[manifest,{...omit,headers:{}}],[manifest,{credentials:'include'}],[origin+'/record.json',omit],
    [manifest+'?f=1',omit],['https://another.example/agent-manifest.json',omit],[manifest,{...omit,method:'POST'}],
    [new Request(manifest),undefined]];
  for (const [url,options] of inputs)await request(url,options);
  assert.deepEqual(calls,inputs.map(([url,options])=>({url,options})));
});

test('cancel in-flight metadata on withdrawal, navigation or change of city',async()=>{
  for(const [type,detail] of [['drop:withdraw',id],['drop:case-remove',{key:id}],['drop:city',{}],['pagehide',{}]]){
    const {request,span,calls,lifecycle}=harness(true,(_,opts)=>new Promise((_,reject)=>{
      opts.signal.addEventListener('abort',()=>reject(new Error('aborted')));
    }));
    span('start');const first=request(manifest,omit);
    lifecycle.dispatchEvent(new CustomEvent('drop:withdraw',{detail:'rain'}));assert(!calls[0].options.signal.aborted);
    lifecycle.dispatchEvent(new CustomEvent(type,{detail}));await assert.rejects(first,/aborted/);
    await assert.rejects(request(network,omit),/permission ended/);
    assert.equal(calls.length,3);assert(calls.every(c=>c.options.signal.aborted));
    span('end');
  }
});

test('failed metadata stays failed and a later grant gets new responses',async()=>{
  const {request,span,calls}=harness(true,async url=>{
    if(url===network)throw Error('offline');
    return new Response('Unavailable',{status:503});
  });
  span('start');assert.equal((await request(manifest,omit)).status,503);
  await assert.rejects(request(network,omit),/offline/);span('end');
  span('start',{id:'s2'});await request(manifest,omit);span('end',{id:'s2'});
  assert.equal(calls.length,6);
});

test('waiting rows display observed values with the appropriate units and context',()=>{
  const peak={points:[['10:30:00',1.57886],['10:36:00',1.3]]};
  assert.match(receiptLine('bay',peak),/1.57886 m NAVD88 · 10:30:00 EDT/);
  assert.match(receiptLine('street',{...peak,comparison:{value:2,at:'09:15:00'}}),/2023 · 2 cm/);
  assert.equal(receiptLine('rain',{caseId:'hk',record:{text:'158.1 mm in an hour. Second sentence.'}}),'158.1 mm in an hour.');
  assert.equal(receiptLine('rain',{}),'');
  assert.equal(receiptLine('drain',{ids:['a','b']}),'2 mapped inlets · condition unknown');
});

test('a delayed read cannot consume a new grant while an older span is closing',async()=>{
  for(const order of [['s1','s2'],['s2','s1']]){
    const {request,span,calls,lifecycle}=harness();
    span('start');await request(manifest,omit);
    lifecycle.dispatchEvent(new CustomEvent('drop:withdraw',{detail:id}));
    span('start',{id:'s2'});
    await assert.rejects(request(manifest,omit),/permission ended/);
    await assert.rejects(request(network,omit),/permission ended/);
    span('end',{id:order[0]});
    await assert.rejects(request(links,dynamic),/permission ended/);
    assert.equal(calls.length,3);
    span('end',{id:order[1]});
    span('start',{id:'s3'});await request(manifest,omit);
    assert.equal(await (await request(network,omit)).text(),network);
    assert.equal(calls.length,6);span('end',{id:'s3'});
  }
});

test('catalog starts only after approval and stays isolated on a mismatch or withdrawal',async()=>{
 for(const mode of ['denied','withdrawn','wrong','failure','write']){
  const trace=new EventTarget(),lifecycle=new EventTarget(),actions={register:assert.fail};
  let started=0,asked=0,popups=0,closed=0,rejectConnect;
  const config={networks:[{name,hocon:'./water.network.json'}],actions:{version:1,bridge:'./bridge/action-bridge.html',agentTools:[mode==='wrong'?'write':'read_record']}};
  class FakeBridge{
   async connect(popup){
    if(popup)popups++;
    started++;
    if(mode==='withdrawn')return new Promise((_,reject)=>{rejectConnect=reject});
   }
   async request(){
    asked++;
    if(mode==='failure')throw Error('unavailable');
    return [{name:'read_record',effect:'write'}];
   }
   dispose(){closed++;rejectConnect?.(Error('aborted'))}
  }
  const api=discoveryTransport([{id,name,origin}],async()=>Response.json(config),FakeBridge);
  api.bind({trace,actions},()=>mode!=='denied',lifecycle);
  trace.dispatchEvent(new CustomEvent('event',{detail:{kind:'remote_fetch',phase:'start',id:'s3',url:origin+'/'+name,peerOrigin:new URL(origin).host}}));
  const response=api.request(manifest,omit);
  if(mode==='withdrawn')lifecycle.dispatchEvent(new CustomEvent('drop:withdraw',{detail:id}));
  if(mode==='denied')await response;
  else await assert.rejects(response,/permission ended|Unexpected archive|unavailable/);
  assert.equal(started,mode==='denied'?0:1);
  assert.equal(actions.remoteLoads,undefined);
  assert.equal(popups,0);
  if(mode==='withdrawn'){assert.equal(asked,0);assert.ok(closed)}
 }
});

test('cached read definition still requires a fresh grant and cancels a pending execute handshake',async()=>{
 const trace=new EventTarget(),lifecycle=new EventTarget();
 let allowed=true,execute,connecting,reads=0,frames=0;
 const actions={register(scope,def,fn){assert.equal(scope.base,origin);execute=fn}};
 const config={networks:[{name,hocon:'./water.network.json'}],actions:{version:1,bridge:'./bridge/action-bridge.html',agentTools:['read_record']}};
 class Client{
  async connect(popup){
   assert(!popup);
   if(++frames===2)return new Promise((_,reject)=>{connecting=reject});
  }
  async request(type){
   if(type==='catalog')return [{name:'read_record',availability:'bridge',effect:'read'}];
   reads++;
  }
  dispose(){connecting?.(Error('client closed'))}
 }
 const transport=discoveryTransport([{id,name,origin}],async()=>Response.json(config),Client);
 transport.bind({trace,actions},()=>allowed,lifecycle);
 const span=phase=>trace.dispatchEvent(new CustomEvent('event',{detail:{kind:'remote_fetch',phase,id:'s3',url:origin+'/'+name,peerOrigin:new URL(origin).host}}));
 span('start');await transport.request(manifest,omit);span('end');
 const waiting=execute({},{requestId:'a'});
 allowed=false;
 lifecycle.dispatchEvent(new CustomEvent('drop:withdraw',{detail:id}));
 await assert.rejects(waiting,/permission ended/);
 await assert.rejects(execute({},{requestId:'b'}),/permission ended/);
 assert.equal(frames,2);assert.equal(reads,0);
});
test('new frame overlaps planning, without a read until asked, and expires on withdrawal',async()=>{
 const trace=new EventTarget(),lifecycle=new EventTarget();
 let execute,connects=0,reads=0,closed=0,allowed=true;
 const actions={register(scope,def,fn){execute=fn}};
 const config={networks:[{name,hocon:'./water.network.json'}],actions:{version:1,bridge:'./bridge/action-bridge.html',agentTools:['read_record']}};
 class Client{
  async connect(){connects++}
  async request(type){if(type==='catalog')return [{name:'read_record',availability:'bridge',effect:'read'}];reads++;return 'ok'}
  dispose(){closed++}
 }
 const t=discoveryTransport([{id,name,origin}],async()=>Response.json(config),Client);
 t.bind({trace,actions},()=>allowed,lifecycle);
 const ev=(kind,phase,n)=>trace.dispatchEvent(new CustomEvent('event',{detail:{kind,phase,id:n,url:origin+'/'+name,peerOrigin:new URL(origin).host}}));
 ev('run','start','s1');ev('remote_fetch','start','s2');await t.request(manifest,omit);ev('remote_fetch','end','s2');
 assert.equal(connects,2);assert.equal(reads,0);
 assert.equal(await execute({},{requestId:'a'}),'ok');assert.equal(connects,2);assert.equal(closed,2);
 ev('run','end','s1');ev('run','start','s3');ev('remote_fetch','start','s4');await t.request(manifest,omit);ev('remote_fetch','end','s4');
 assert.equal(connects,3);allowed=false;lifecycle.dispatchEvent(new CustomEvent('drop:withdraw',{detail:id}));
 assert.equal(closed,3);assert.equal(reads,1);
});
