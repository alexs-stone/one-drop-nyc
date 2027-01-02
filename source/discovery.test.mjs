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
 trace.dispatchEvent(new CustomEvent('event',{detail:{kind:'run',phase:'start',id:'s0'}}));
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

function recoveryHarness(connect, executeRequest = () => 'ok') {
  const trace = new EventTarget(), lifecycle = new EventTarget();
  const frames = [], requests = [], recoveries = [];
  const entries=new Map();
  class Client {
    constructor() {
      this.frame = {closed: false};
      frames.push(this.frame);
    }
    connect(popup, signal) {
      Object.assign(this.frame, {popup, signal});
      return connect(this.frame, frames.length);
    }
    request(type) {
      requests.push(type);
      if (type === 'catalog') return [{name:'read_record', availability:'bridge', effect:'read'}];
      return executeRequest();
    }
    dispose() { this.frame.closed = true; }
  }
  const config = {
    networks: [{name, hocon:'./water.network.json'}],
    actions: {version:1, bridge:'./bridge/action-bridge.html', agentTools:['read_record']}
  };
  const transport = discoveryTransport([{id,name,origin}], async () => Response.json(config), Client);
  transport.bind({trace, actions:{entries,register(_scope, definition, execute) {
    entries.set(definition.name,{execute});
    return definition.name;
  }}},
    () => true, lifecycle, undefined, (...args) => recoveries.push(args));
  const span = (kind, phase, spanId) => trace.dispatchEvent(new CustomEvent('event', {detail:{
    kind, phase, id:spanId, url:origin+'/'+name, peerOrigin:new URL(origin).host
  }}));
  const start = (turn = 'r1') => {
    span('run', 'start', turn);
    span('remote_fetch', 'start', turn+'-discovery');
    return transport.request(manifest, omit);
  };
  return {
    frames, requests, recoveries, span, start,
    capture: () => entries.get('read_record').execute,
    read: () => entries.get('read_record').execute({}, {requestId:'read'}),
    withdraw: () => lifecycle.dispatchEvent(new CustomEvent('drop:withdraw', {detail:id}))
  };
}

test('catalog recovery spends the site budget until the next run', async () => {
  const h = recoveryHarness(({popup}, attempt) => {
    assert.equal(popup, false);
    if ([1, 3, 4].includes(attempt)) throw Error('iframe unavailable');
  });
  await h.start();
  h.span('remote_fetch', 'end', 'r1-discovery');
  await assert.rejects(h.read(), /iframe unavailable/);
  assert.deepEqual(h.recoveries, [[id,'catalog','r1']]);
  assert.deepEqual(h.requests, ['catalog']);
  assert.equal(h.frames.length, 3);

  h.span('run', 'end', 'r1');
  await h.start('r2');
  h.span('remote_fetch', 'end', 'r2-discovery');
  assert.equal(await h.read(), 'ok');
  assert.deepEqual(h.recoveries, [[id,'catalog','r1'], [id,'execute','r2']]);
  assert.deepEqual(h.requests, ['catalog','execute']);
  assert(h.frames.every(frame => frame.closed));
});

test('a failed prepared frame recovers only when asked and a sent execute is never retried', async () => {
  const h = recoveryHarness((_frame, attempt) => {
    if (attempt === 2) throw Error('prepared iframe unavailable');
  }, () => { throw Error('execute response lost'); });
  await h.start();
  h.span('remote_fetch', 'end', 'r1-discovery');
  assert.deepEqual(h.recoveries, []);
  await assert.rejects(h.read(), /execute response lost/);
  assert.deepEqual(h.recoveries, [[id,'execute','r1']]);
  assert.deepEqual(h.requests, ['catalog','execute']);
  assert.equal(h.frames.length, 3);
  assert(h.frames.every(frame => frame.closed));
});

test('withdrawal interrupts the separately signalled manual catalog window', async () => {
  let opened;
  const opening = new Promise(resolve => { opened = resolve; });
  const h = recoveryHarness(({popup}) => {
    if (!popup) throw Error('iframe unavailable');
    opened();
    return new Promise(() => {});
  });
  const catalog = h.start();
  await opening;
  assert.deepEqual(h.frames.map(frame => frame.popup), [false,false,true]);
  assert.equal(new Set(h.frames.map(frame => frame.signal)).size, 3);
  assert.deepEqual(h.recoveries, [[id,'catalog','r1']]);
  const manual = h.frames[2];
  assert.equal(manual.signal.aborted, false);
  h.withdraw();
  await assert.rejects(catalog, /permission ended/);
  assert.equal(manual.signal.aborted, true);
  assert.equal(manual.closed, true);
  assert.deepEqual(h.requests, []);
});

test('a new run interrupts a pending execute handshake without recovering it', async () => {
  const h = recoveryHarness((_frame, attempt) => {
    if (attempt === 2) return new Promise(() => {});
  });
  await h.start();
  h.span('remote_fetch', 'end', 'r1-discovery');
  const pending = h.read();
  h.span('run', 'start', 'r2');
  await assert.rejects(pending, /permission ended/);
  assert.deepEqual(h.recoveries, []);
  assert.deepEqual(h.requests, ['catalog']);
  assert.equal(h.frames[1].closed, true);
});

test('slow catalog gets a spare at 4.5s, the original gets 10s and the manual window gets 12s', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  let opened;
  const opening = new Promise(resolve => { opened = resolve; });
  const h = recoveryHarness(({popup}, attempt) => {
    if (attempt === 1) return new Promise(() => {});
    if (!popup) throw Error('retry unavailable');
    opened();
    return new Promise(() => {});
  });
  const catalog = h.start();
  t.mock.timers.tick(4499);
  assert.equal(h.frames.length, 1);
  t.mock.timers.tick(1);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.frames.length,2);assert.equal(h.frames[0].closed,false);
  t.mock.timers.tick(5500);
  await opening;
  const manual = h.frames[2];
  t.mock.timers.tick(11999);
  assert.equal(manual.signal.aborted, false);
  t.mock.timers.tick(1);
  await assert.rejects(catalog, /manual window timed out/);
  assert.equal(manual.signal.aborted, true);
  assert.equal(manual.closed, true);
  assert.deepEqual(h.requests, []);
});

test('transient metadata failure recovers only the failed GET once in an active run',async()=>{
 for(const first of [503,408,'offline',403,404,429]){
  let attempts=0;
  const h=harness(true,async url=>{
   if(url===network&&++attempts===1){
    if(first==='offline')throw new TypeError('offline');
    return new Response('unavailable',{status:first});
   }
   return new Response(url);
  });
  h.span('start',{kind:'run',id:'s0'});h.span('start');
  const [primary,config,linksFile]=await Promise.all([
   h.request(manifest,omit),h.request(network,omit),h.request(links,dynamic)]);
  const transient=[503,408,'offline'].includes(first);
  assert.equal(primary.status,200);assert.equal(linksFile.status,200);
  assert.equal(config.status,transient?200:first);
  assert.equal(attempts,transient?2:1);assert.equal(h.calls.length,2+attempts);
  assert(h.calls.every(({options})=>options.redirect==='error'&&options.credentials==='omit'));
  h.span('end');
 }
});

test('persistent metadata failures are bounded to two GETs per file and withdrawal stops all work',async()=>{
 const h=harness(true,async()=>new Response('unavailable',{status:502}));
 h.span('start',{kind:'run',id:'s0'});h.span('start');
 const responses=await Promise.all([h.request(manifest,omit),h.request(network,omit),h.request(links,dynamic)]);
 assert(responses.every(r=>r.status===502));assert.equal(h.calls.length,6);
 for(const url of [manifest,network,links])assert.equal(h.calls.filter(c=>c.url===url).length,2);
 h.lifecycle.dispatchEvent(new CustomEvent('drop:withdraw',{detail:id}));
 assert(h.calls.every(c=>c.options.signal.aborted));
});

test('slow parallel files stay alive past bridge recovery without replay', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const trace=new EventTarget(),lifecycle=new EventTarget(),gets=[];
  let connects=0,catalogs=0;
  class Bridge {
    connect(_popup,signal) {
      if(++connects>1)return;
      return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
    }
    request(type){if(type==='catalog')catalogs++;return [{name:'read_record',availability:'bridge',effect:'read'}]}
    dispose(){}
  }
  const config={networks:[{name,hocon:'./water.network.json'}],
    actions:{version:1,bridge:'./bridge/action-bridge.html',agentTools:['read_record']}};
  const tpt=discoveryTransport([{id,name,origin}], (url,{signal})=>new Promise((resolve,reject)=>{gets.push({url,resolve});signal.addEventListener('abort',()=>reject(signal.reason),{once:true})}),Bridge);
  tpt.bind({trace,actions:{register(){}}},()=>true,lifecycle);
  const span=(kind,phase)=>trace.dispatchEvent(new CustomEvent('event',{detail:{
    kind,phase,id:'r',url:origin+'/'+name,peerOrigin:new URL(origin).host
  }}));
  span('run','start');span('remote_fetch','start');
  const result=tpt.request(manifest,omit);
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  await settle();assert.equal(gets.length,3);
  t.mock.timers.tick(4500);await settle();
  assert.equal(connects,2);assert.equal(catalogs,1);
  t.mock.timers.tick(1600);await settle();
  assert.equal(gets.length,3);assert.equal(catalogs,1);
  for(const g of gets)g.resolve(g.url===manifest?Response.json(config):new Response(g.url));
  assert.equal((await result).status,200);
  await settle();assert.equal(catalogs,1);assert.equal(gets.length,3);
});

test('only the winning connection can send an action or catalog, even if the original wins late',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 for(const revoke of [false,true]){
  let complete;
  const h=recoveryHarness((_,attempt)=>{
   if(attempt===1)return new Promise(resolve=>{complete=resolve});
   if(attempt===2)return new Promise(()=>{});
  });
  const discovery=h.start();
  t.mock.timers.tick(4500);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.frames.length,2);
  assert(h.frames.every(f=>!f.closed));assert.deepEqual(h.requests,[]);
  if(revoke)h.withdraw();
  complete();
  if(revoke){
   await assert.rejects(discovery,/permission ended/);assert.deepEqual(h.requests,[]);
  }else{
   await discovery;assert.deepEqual(h.requests,['catalog']);
   assert.equal(h.frames[1].closed,true);
   assert.equal(await h.read(),'ok');
   assert.deepEqual(h.requests,['catalog','execute']);
  }
  assert(h.frames.every(f=>f.closed));
 }
});

test('a cached definition works in the next run without giving its connection to a stale invocation',async()=>{
 const h=recoveryHarness(()=>{});
 await h.start();
 const stale=h.capture();
 h.span('remote_fetch','end','r1-discovery');
 h.span('run','end','r1');
 await assert.rejects(stale({},{requestId:'old'}),/permission ended/);
 h.span('run','start','r2');
 const current=h.capture();
 assert.notEqual(current,stale);
 await assert.rejects(stale({},{requestId:'delayed'}),/permission ended/);
 assert.deepEqual(h.requests,['catalog']);
 assert.equal(await h.read(),'ok');
 assert.deepEqual(h.requests,['catalog','execute']);
});

test('a dropped metadata body is retried once and the SDK still receives an unread response',async()=>{
 let tries=0;
 const h=harness(true,async url=>{
  if(url===manifest&&++tries===1)return new Response(new ReadableStream({start(c){c.error(new TypeError('connection lost'))}}));
  return new Response(url);
 });
 h.span('start',{kind:'run',id:'r'});h.span('start');
 const response=await h.request(manifest,omit);
 assert.equal(tries,2);assert.equal(response.bodyUsed,false);assert.equal(await response.text(),manifest);
 h.span('end');
});

test('all three metadata GETs recover together without replaying a successful file',async()=>{
 const seen=new Map();
 const h=harness(true,async url=>{
  const attempt=(seen.get(url)||0)+1;seen.set(url,attempt);
  if(attempt===1)throw new TypeError('temporary disconnect');
  return new Response(url);
 });
 h.span('start',{kind:'run',id:'s0'});h.span('start');
 const files=await Promise.all([h.request(manifest,omit),h.request(network,omit),h.request(links,dynamic)]);
 assert.deepEqual(await Promise.all(files.map(f=>f.text())),[manifest,network,links]);
 assert.deepEqual([...seen.values()],[2,2,2]);
});
test('three simultaneous timeouts recover within the turn and do not restart after withdrawal',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 for(const withdraw of [false,true]){
  const received=new Set();
  const h=harness(true,async(url,{signal})=>{
   if(received.has(url))return new Response(url);
   received.add(url);
   return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true}));
  });
  h.span('start',{kind:'run',id:'s0'});h.span('start');
  const settled=Promise.allSettled([h.request(manifest,omit),h.request(network,omit),h.request(links,dynamic)]);
  assert.equal(h.calls.length,3);
  if(withdraw)h.lifecycle.dispatchEvent(new CustomEvent('drop:withdraw',{detail:id}));
  t.mock.timers.tick(10000);
  const results=await settled;
  assert(results.every(r=>withdraw?r.status==='rejected':r.status==='fulfilled'&&r.value.status===200));
  assert.equal(h.calls.length,withdraw?3:6);
 }
});
