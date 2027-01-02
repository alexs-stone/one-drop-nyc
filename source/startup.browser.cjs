// Local Pages output by default. --public measures the production homepage,
// never submits a question and keeps the browser HTTP cache enabled.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {lab}=require('../deploy/prod-origins.json');
const published=process.argv.includes('--public');
const resilience=process.argv.includes('--resilience');
assert(!published||!resilience,'Fault injection is local only');
const root=path.resolve(process.env.LAB_ROOT||path.join(__dirname,'../dist/lab'));
const runs=Number(process.env.RUNS||3);
assert(Number.isInteger(runs)&&runs>0&&runs<=10);
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

function summarize(samples){
 const fields=['ttfbMs','fcpMs','sceneMs','draftMs','chatMs','readyMs','graphicsMs','allMs','bytes','requests'];
 const ok=samples.filter(s=>!s.error&&fields.every(k=>Number.isFinite(s[k])&&s[k]>=0));
 const medians={},slowest={};
 for(const k of fields){
  const values=ok.map(s=>s[k]).sort((a,b)=>a-b),n=values.length;
  medians[k]=n?(values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2:null;
  slowest[k]=values.at(-1)??null;
 }
 return {count:ok.length,failures:samples.length-ok.length,medians,slowest};
}

async function setup(context){
 const p=await context.newPage();
 p.setDefaultTimeout(55000);
 // Routing disables the HTTP cache, so only use it for synthetic local loads.
 if(!published)await p.route('**/*',async r=>{
  const u=new URL(r.request().url()),name=u.pathname==='/'?'index.html':u.pathname.slice(1);
  const file=path.resolve(root,name);
  if(u.origin!==lab||!file.startsWith(root+path.sep)||r.request().method()!=='GET')return r.abort();
  if(!fs.existsSync(file))return r.fulfill({status:404,body:''});
  await delay(Number(process.env.RTT_MS||0));
  return r.fulfill({path:file,...(/\.m?js$/.test(name)?{contentType:'text/javascript'}:{})});
 });
 const cdp=await context.newCDPSession(p);
 await cdp.send('Network.enable');
 await cdp.send('Network.setBlockedURLs',{urls:['*/v1/chat/*','*generativelanguage.googleapis.com/*']});
 await p.addInitScript(()=>{
  window.marks={};
  function sample(){
   const t=Math.round(performance.now());
   if(!marks.sceneMs&&window.dropScene?.read()?.cell)marks.sceneMs=t;
   if(!marks.chatMs&&document.querySelector('#ns-input:enabled')?.getClientRects().length)marks.chatMs=t;
   if(!marks.draftMs&&(marks.chatMs||document.querySelector('#earlyDraft:enabled')?.getClientRects().length))marks.draftMs=t;
   if(!marks.graphicsMs&&['ready','fallback'].includes(document.documentElement?.dataset.graphics))marks.graphicsMs=t;
   if(!marks.sceneMs||!marks.chatMs||!marks.graphicsMs)requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
 });
 return p;
}

async function measure(p,kind,trial){
 const errors=[],requests=[];
 const watch=r=>{
  requests.push(r);
  if(r.method()!=='GET'||new URL(r.url()).origin!==lab)errors.push(r.method()+' '+new URL(r.url()).pathname);
 };
 const report=e=>errors.push(e.message);
 p.on('request',watch);p.on('pageerror',report);
 try{
  const res=kind==='warm'?await p.reload({waitUntil:'commit'}):await p.goto(lab+'/',{waitUntil:'commit'});
  assert(res.ok());
  await p.waitForFunction(()=>!!document.querySelector('#askDrop')?.onclick);
  await p.click('#askDrop');
  await p.waitForFunction(()=>marks.sceneMs&&marks.chatMs);
  assert(await p.evaluate(()=>marks.draftMs<=marks.chatMs));
  await p.locator('#ns-input').fill('Timing check');
  assert.equal(await p.inputValue('#ns-input'),'Timing check');
  await p.waitForFunction(()=>marks.graphicsMs);
  await p.waitForLoadState('load');
  await p.waitForFunction(()=>performance.getEntriesByName('first-contentful-paint').length>0);
  const sample=await p.evaluate(()=>{
   const nav=performance.getEntriesByType('navigation')[0];
   const items=[nav,...performance.getEntriesByType('resource')].filter(r=>r.name.startsWith(location.origin));
   return {...marks,dnsMs:Math.round(nav.domainLookupEnd-nav.domainLookupStart),
    connectMs:Math.round(nav.connectEnd-nav.connectStart),
    tlsMs:nav.secureConnectionStart?Math.round(nav.connectEnd-nav.secureConnectionStart):0,
    headersMs:Math.round(nav.responseStart-nav.requestStart),htmlMs:Math.round(nav.responseEnd-nav.responseStart),
    ttfbMs:Math.round(nav.responseStart),dclMs:Math.round(nav.domContentLoadedEventEnd),
    fcpMs:Math.round(performance.getEntriesByName('first-contentful-paint')[0].startTime),
    readyMs:Math.max(marks.sceneMs,marks.chatMs),allMs:Math.max(marks.graphicsMs,marks.chatMs),
    rendering:document.documentElement.dataset.graphics,
    bytes:items.reduce((s,r)=>s+r.transferSize,0),
    resources:items.map(r=>[new URL(r.name).pathname,Math.round(r.startTime),Math.round(r.responseStart),Math.round(r.responseEnd),r.transferSize])};
  });
  assert.deepEqual(errors,[]);
  return {kind,trial,...sample,requests:requests.length};
 }catch(e){return {kind,trial,error:[...errors,e.message].join(' ').slice(0,350)}}
 finally{p.off('request',watch);p.off('pageerror',report)}
}

// Hold configuration, code or graphics back independently. A draft must
// survive the handoff without a synthetic send, grant or archive read.
async function checkStartup(browser,mode){
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const p=await setup(context),errors=[],requested=[];
 const markup=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const file=id=>lab+markup.match(new RegExp('id="'+id+'"[^>]+src="([^"]+)"'))[1];
 const chat=file('chatScript');
 const hold=Promise.withResolvers(),fonts=Promise.withResolvers();
 p.setDefaultTimeout(10000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{
  const u=new URL(r.url());
  if(u.origin!==lab||r.method()!=='GET'||u.pathname.startsWith('/v1/'))errors.push(u.pathname);
  requested.push(u.pathname);
 });
 try{
  if(mode==='no-webgl')await p.addInitScript(()=>{
   const original=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(type,...args){
    return type==='webgl2'?null:original.call(this,type,...args);
   };
  });
  await p.route('**/*.css',async route=>{await fonts.promise;await route.fallback()});
  if(mode==='scene-failed')await p.route(lab+'/',r=>r.fulfill({
   contentType:'text/html',body:markup.replace(/(<script id="sceneScript"[^>]*>)[\s\S]*?<\/script>/,'$1</script>')
  }));
  let attempts=0;
  const target=mode.startsWith('config')||mode==='switch'||mode.startsWith('ime')||mode==='suggestion'?lab+'/agent-manifest.json':
   mode==='actions'?lab+'/site-actions.js':chat;
  await p.route(target,async route=>{
   await hold.promise;
   if(mode==='config-failed'&&!attempts++)return route.abort();
   if(mode==='chat-failed')return route.abort();
   if(mode==='chat-await'){
    const source=fs.readFileSync(path.join(root,new URL(chat).pathname),'utf8');
    return route.fulfill({contentType:'text/javascript',body:'await new Promise(r=>setTimeout(r,250));'+source});
   }
   return route.fallback();
  });
  await p.goto(lab+'/',{waitUntil:'commit'});
  await p.waitForFunction(()=>!!document.querySelector('#askDrop')?.onclick);
  if(mode!=='scene-failed')await p.waitForFunction(()=>window.dropScene?.read().cell);
  const ask=p.locator('#askDrop'),draft=p.locator('#earlyDraft');
  await ask.click();
  const text='雨量 · 82nd Street?';
  await draft.fill(text);
  await draft.press('Enter');
  assert.equal(await draft.inputValue(),text);
  assert(await p.isDisabled('#earlyComposer div button'));
  assert(!await p.isVisible('#ns-send'));
  if(mode==='config'&&process.env.ENTRY_SHOTS)await p.screenshot({path:path.join(process.env.ENTRY_SHOTS,'draft.png')});
  if(mode==='cancel')await p.click('#closeAsk');
  if(mode==='ime-switch'){
   await draft.evaluate(el=>{
    window.previousField=el;
    el.dispatchEvent(new CompositionEvent('compositionstart'));
   });
  }
  const switched=mode==='switch'||mode==='ime-switch';
  if(switched){
   await p.selectOption('#city','hk');
   await p.waitForFunction(()=>window.atlas.city==='hk');
   await ask.click();
   assert.equal(await draft.inputValue(),'');
   await draft.fill('Kowloon only');
  }
  if(mode==='suggestion')await p.evaluate(()=>{
   window.pendingDraft='Suggested question';
   dispatchEvent(new Event('drop:draft'));
  });
  if(mode==='ime-blur'){
   await draft.dispatchEvent('compositionstart');
   await draft.blur();
  }
  if(mode==='ime')await draft.dispatchEvent('compositionstart');
  else await draft.evaluate(el=>el.setSelectionRange(2,4));
  hold.resolve();
  if(mode==='scene-failed'){
   await p.waitForSelector('#loadingScene button');
   assert.equal(await draft.inputValue(),text);
  }else{
   if(mode==='chat-failed'||mode==='config-failed'){
    assert.equal(await draft.inputValue(),text);
    await p.getByRole('button',{name:'Retry AI'}).click();
   }
   if(mode==='ime-switch'){
    await p.waitForSelector('#ns-input',{state:'attached'});
    assert.equal(await draft.inputValue(),'Kowloon only');
    await p.evaluate(()=>{
     previousField.value+=' 纽约';
     previousField.dispatchEvent(new CompositionEvent('compositionend'));
     delete window.previousField;
    });
   }
   if(mode==='ime'){
    await p.waitForSelector('#ns-input',{state:'attached'});
    assert(await draft.isVisible());
    await draft.fill(text+' 水深');
    await draft.dispatchEvent('compositionend');
   }
   await p.waitForSelector('#earlyDraft',{state:'detached'});
   if(mode==='cancel'){
    assert(await p.isHidden('#investigator'));
    await ask.click();
   }
   const input=p.locator('#ns-input');
   await input.waitFor();
   if(switched){
    assert.equal(await input.inputValue(),'Kowloon only');
    await p.selectOption('#city','ny');await ask.click();
   }
   if(mode==='ime'){
    const prevented=await input.evaluate(el=>!el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',repeat:true,bubbles:true,cancelable:true})));
    assert(prevented);
   }
   assert.equal(await input.inputValue(),text+(mode==='ime'?' 水深':mode==='ime-switch'?' 纽约':''));
   if(['config','chat-slow','actions'].includes(mode)){
    assert.deepEqual(await input.evaluate(el=>[el===document.activeElement,el.selectionStart,el.selectionEnd]),[true,2,4]);
   }
   assert(!await p.isVisible('#loadingScene'));
   assert.equal(await p.evaluate(()=>window.dropAiPermCount()),0);
   await input.fill('Offline test');
   assert.equal(await input.inputValue(),'Offline test');
   await p.waitForFunction(()=>marks.graphicsMs);
   assert.equal(await p.locator('.lab.still').count(),Number(mode==='no-webgl'));
   assert.equal(await p.locator('link[media=print]').count(),1);
   for(const path of ['/site-actions.js','/agent-manifest.json','/investigation.network.json','/links.json']){
    assert.equal(requested.filter(url=>url===path).length,mode==='config-failed'&&path==='/agent-manifest.json'?2:1,path);
   }
   assert.equal(requested.includes(markup.match(/data-hk="([^"]+)"/)[1]),switched);
   const scripts=requested.filter(url=>url.endsWith('.js'));
   assert.equal(new Set(scripts).size,switched?4:3);
   assert.equal(scripts.length,switched||mode==='chat-failed'?4:3);
  }
  fonts.resolve();
  await p.waitForLoadState('load');
  await p.waitForFunction(()=>document.querySelector('link[media=all]')?.sheet);
  assert(!requested.includes('/record.js'),'Host entered archive mode');
  assert.deepEqual(errors,[]);
  console.log('PASS',mode,requested.length);
 }finally{hold.resolve();fonts.resolve();await context.close()}
}

async function checkProgressive(browser,city,fail,contextError=false){
 const context=await browser.newContext({viewport:{width:city==='ny'?1400:390,height:850}});
 const p=await setup(context),gate=Promise.withResolvers(),errors=[];
 const markup=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const graphics=markup.match(/data-graphics="([^"]+)"/)[1];
 let attempts=0;
 p.setDefaultTimeout(12000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(r.method()!=='GET'||new URL(r.url()).origin!==lab)errors.push(r.method())});
 try{
  if(contextError)await p.addInitScript(()=>{
   const original=HTMLCanvasElement.prototype.getContext;
   let once=true;
   HTMLCanvasElement.prototype.getContext=function(type,...args){
    if(once&&this.id==='map'&&type==='webgl2'){
     once=false;
     throw Error('Injected canvas failure');
    }
    return original.call(this,type,...args);
   };
  });
  await p.route(url=>url.pathname===graphics,async route=>{
   attempts++;
   if(fail&&attempts===1)return route.abort();
   await gate.promise;
   await route.fallback();
  });
  await p.goto(lab+'/',{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#view .planMap');
  assert.equal(await p.evaluate(()=>window.dropScene.read().rendering),'2D model');
  const narrow=!await p.locator('[data-preset=storm]').isVisible();
  if(narrow)await p.click('#drawer');
  await p.click('[data-preset=storm]');
  if(narrow)await p.click('#drawer');
  if(process.env.ENTRY_SHOTS)await p.screenshot({path:path.join(process.env.ENTRY_SHOTS,'ny-model.png')});
  const grid=p.locator('#view .planMap');
  // Click the actual 2D cell marker nearest the left edge at mid-height.
  const point=await grid.evaluate(canvas=>{
   const ctx=canvas.getContext('2d'),{width:w,height:h}=canvas;
   const rgba=ctx.getImageData(0,0,w,h).data;
   for(let x=0;x<w*.5;x++)for(let y=Math.round(h*.25);y<h*.77;y++){
    const i=4*(y*w+x);
    if(rgba[i]<150&&rgba[i+2]>rgba[i]+18)return {x:x*canvas.clientWidth/w,y:y*canvas.clientHeight/h};
   }
  });
  assert(point);
  await grid.click({position:point});
  await p.waitForFunction(()=>window.dropScene.read().view==='street');
  const ny=await p.evaluate(()=>window.dropScene.set({cell:82,drain:55,time:'10:54',view:'street'}));
  assert.equal(ny.cell,82);
  await p.click('#askDrop');
  await p.fill('#ns-input','Keep this draft');
  await p.click('#closeAsk');
  await p.selectOption('#city','hk');
  await p.waitForSelector('#caseStage .planMap');
  await p.click('#choices button:last-child');
  const hk=await p.evaluate(()=>window.atlas.snapshot());
  assert.equal(hk.settings.storage,true);
  assert.equal(hk.rendering,'2D');
  await p.locator('#caseStage').scrollIntoViewIfNeeded();
  if(process.env.ENTRY_SHOTS)await p.screenshot({path:path.join(process.env.ENTRY_SHOTS,'hk-model.png')});
  if(city==='ny')await p.selectOption('#city','ny');
  if(fail)await p.locator('.planCaption:visible button').click();
  assert.equal(await p.evaluate(()=>window.dropScene.read().rendering),'2D model');
  gate.resolve();
  if(contextError){
   await p.waitForFunction(()=>document.documentElement.dataset.graphics==='partial');
   assert.equal(await p.evaluate(()=>window.atlas.snapshot().rendering),'3D');
   await p.selectOption('#city','ny');
   assert.equal(await p.evaluate(()=>window.dropScene.read().cell),82);
   await p.locator('#view .planCaption button').click();
   await p.selectOption('#city','hk');
  }
  await p.waitForFunction(()=>document.documentElement.dataset.graphics==='ready');
  assert.equal(await p.locator('.planMap').count(),0);
  if(city==='ny')await p.selectOption('#city','hk');
  const current=await p.evaluate(()=>window.atlas.snapshot());
  for(const field of ['city','cell','minute','settings','depthCm','storageM3'])assert.deepEqual(current[field],hk[field],field);
  assert.equal(current.rendering,'3D');
  assert(Number.isFinite(current.walker.x));
  await p.selectOption('#city','ny');
  const model=await p.evaluate(()=>window.dropScene.read());
  for(const field of ['time','cell','depthCm','view','params'])assert.deepEqual(model[field],ny[field],field);
  assert.equal(model.rendering,'3D');
  await p.click('#askDrop');assert.equal(await p.inputValue('#ns-input'),'Keep this draft');
  assert.equal(attempts,fail?2:1);
  assert.deepEqual(errors,[]);
  console.log('PASS progressive',city,contextError?'context recovery':fail?'retry':'late','model, draft and city state persisted');
 }finally{gate.resolve();await context.close()}
}

// Exercise a late city load, an interrupted replay and a cache-busted retry.
// No archive or model access is needed for the numerical experiment.
async function checkCity(browser,mode){
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const p=await setup(context),gate=Promise.withResolvers(),errors=[],calls=[];
 const markup=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const hk=markup.match(/data-hk="([^"]+)"/)[1];
 const graphics=markup.match(/data-graphics="([^"]+)"/)[1],late=Promise.withResolvers();
 const hash='#wts=1.81.37.3.1581.70.15.0.50.60.1.1.0';
 const open=mode==='switch'?'':mode==='invalid'?'#wts=1.bad':mode==='range'?hash.replace('1.81.', '1.113.'):hash;
 const current=()=>p.evaluate(()=>window.atlas.snapshot());
 p.setDefaultTimeout(15000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{
  const url=new URL(r.url());
  if(r.method()!=='GET'||url.origin!==lab)errors.push(r.method());
  if(url.pathname===hk)calls.push(url.search);
 });
 try{
  if(mode==='replay')await p.route(url=>url.pathname===graphics,async route=>{
   await late.promise;
   await route.fallback();
  });
  await p.route(url=>url.pathname===hk,async route=>{
   await gate.promise;
   if(mode==='retry'&&!new URL(route.request().url()).search)return route.fulfill({status:503,body:''});
   return route.fallback();
  });
  await p.goto(lab+'/'+open,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.atlas&&window.dropScene?.read()?.cell);
  assert.equal((await current()).city,'ny');
  if(mode==='invalid'){
   await p.waitForSelector('.replayError');
   assert.deepEqual(calls,[]);
   assert.deepEqual(errors,[]);
   assert.equal(await p.inputValue('#city'),'ny');
   console.log('PASS malformed link, no district request');
   return;
  }
  if(!open){
   await p.waitForFunction(()=>document.documentElement.dataset.graphics==='ready');
   assert.deepEqual(calls,[]);
   await p.selectOption('#city','hk');
  }
  await p.waitForSelector('#cityLoad');
  assert.equal(await p.getAttribute('#city','aria-busy'),'true');
  await p.evaluate(()=>window.dropScene.set({cell:82,drain:55}));
  if(mode==='switch'||mode==='cancel'){
   await p.click('#cityLoad button:last-child');
   assert.equal(await p.inputValue('#city'),'ny');
   if(mode==='switch')await p.selectOption('#city','hk');
  }
  const done=mode==='cancel'?p.waitForEvent('requestfinished',r=>new URL(r.url()).pathname===hk):null;
  gate.resolve();
  if(done)await done;
  if(mode==='retry'){
   await p.getByRole('button',{name:'Retry',exact:true}).click();
  }
  await p.waitForSelector('#cityLoad',{state:'hidden'});
  if(mode==='range'||mode==='cancel'){
   if(mode==='range')await p.waitForSelector('.replayError');
   // Let a completed, previously cancelled import settle without re-entering.
   await p.evaluate(url=>import(url),hk);
   assert.equal((await current()).city,'ny');
   assert.equal(await p.inputValue('#city'),'ny');
  }else{
   let initial;
   if(mode==='replay'){
    await p.waitForFunction(()=>window.atlas.city==='hk');
    initial=await current();
    assert.equal(initial.rendering,'2D');
    assert.match(await p.innerText('#casePath'),/Shared experiment/);
    late.resolve();
   }
   await p.waitForFunction(()=>window.atlas.snapshot().rendering==='3D');
   const state=await current();
   assert.equal(state.city,'hk');
   if(open){
    assert.equal(state.cell,81);assert.equal(state.minute,37);
    assert.equal(state.view,'street');assert.equal(state.settings.storage,true);
    if(initial)for(const key of ['cell','minute','view','settings','depthCm','storageM3'])assert.deepEqual(state[key],initial[key],key);
    assert.match(await p.innerText('#casePath'),/Shared experiment/);
   }
   await p.selectOption('#caseStreet','5');
   await p.selectOption('#city','ny');
   await p.selectOption('#city','hk');
   assert.equal((await current()).cell,39);
   assert.doesNotMatch(await p.innerText('#casePath'),/Shared experiment/);
   await p.selectOption('#city','ny');
  }
  assert.equal(await p.evaluate(()=>window.dropScene.read().cell),82);
  assert.deepEqual(calls,mode==='retry'?['','?retry=1']:['']);
  assert.deepEqual(errors,[]);
  console.log('PASS city',mode,calls.length);
 }finally{gate.resolve();late.resolve();await context.close()}
}

(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--disable-background-networking','--renderer-process-limit=2']});
 const samples=[];
 try{
  if(resilience){
   for(const mode of ['config-failed','config','chat-slow','actions','ime','ime-switch','ime-blur','switch','suggestion','chat-await','cancel','no-webgl','chat-failed','scene-failed'])await checkStartup(browser,mode);
   for(const mode of ['replay','switch','cancel','retry','invalid','range'])await checkCity(browser,mode);
   await checkProgressive(browser,'ny',false);
   await checkProgressive(browser,'hk',true);
   await checkProgressive(browser,'hk',false,true);
   return;
  }
  for(let i=1;i<=runs;i++){
   const context=await browser.newContext({viewport:{width:1400,height:880},serviceWorkers:'block'});
   try{
    const p=await setup(context);
    for(const kind of published?['cold','warm']:['local']){
     const row=await measure(p,kind,i);
     samples.push(row);console.error(kind,i,row.readyMs??row.error,row.bytes,row.requests);
     if(row.error)break;
    }
   }finally{await context.close()}
   if(samples.at(-1).error)break;
  }
 }finally{await browser.close()}
 const summary=Object.fromEntries([...new Set(samples.map(s=>s.kind))].map(k=>[k,summarize(samples.filter(s=>s.kind===k))]));
 console.log(JSON.stringify({summary,samples},null,2));
 if(samples.some(s=>s.error))process.exitCode=1;
})().catch(err=>{console.error(err);process.exitCode=1});
