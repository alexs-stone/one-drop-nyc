// Offline by default. Serve the exact compiled Pages trees in the test browser.
// --public-scripted visits the published pages and intercepts every model POST.
// --live explicitly uses the public sites and their guest router. No keys accepted.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const live=process.argv.includes('--live');
const replay=process.argv.includes('--timing');
const publicScripted=process.argv.includes('--public-scripted');
const published=live||publicScripted;
const bridgeTest=process.argv.includes('--bridge-test');
assert(!bridgeTest||(!live&&!replay),'The bridge delay test requires a scripted model');
const twoGuides=process.argv.includes('--two-guides');
const speedOnly=process.argv.includes('--speed-only');
assert(!speedOnly||(!published&&!replay),'--speed-only is an isolated offline check');
const configuration=/^\/(agent-manifest|links|[a-z_]+\.network)\.json$/;
assert(Number(live)+Number(replay)+Number(publicScripted)<=1);
const delays=replay?require('../conformance/four-gemini-live.json').attempts[0].requests.map(c=>c.tookMs):[];
const root=path.resolve(__dirname,'../dist');
const origins=require('../deploy/prod-origins.json'),{lab,...sites}=origins;
const names={street:'city_records',bay:'water',rain:'atmosphere',drain:'infrastructure'};
const hosts=Object.fromEntries(Object.entries(origins).map(([k,o])=>[new URL(o).host,k]));
const read=(id,file)=>fs.readFileSync(path.join(root,id,file),'utf8');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const types={html:'text/html',mjs:'text/javascript',js:'text/javascript',css:'text/css',json:'application/json',woff2:'font/woff2',webp:'image/webp'};
const output={mode:replay?'offline with previous Gemini delays, scripted tool choices, no real model':live?'public-guest':publicScripted?'public-scripted-model':'offline-scripted',runs:[]};
async function staticFile(route,id,url){
 const raw=url.pathname==='/'?'index.html':url.pathname.slice(1);
 const file=raw.includes('.')?raw:raw+'.html';
 const headers={};
 for(const block of read(id,'_headers').trim().split('\n\n')){
  const [rule,...lines]=block.split('\n');
  if(rule===url.pathname||(rule.endsWith('*')&&url.pathname.startsWith(rule.slice(0,-1)))){
   for(const line of lines){
    const pos=line.indexOf(':');headers[line.slice(0,pos).trim()]=line.slice(pos+1).trim();
   }
  }
 }
 const target=path.join(root,id,file);
 if(!fs.existsSync(target))return route.fulfill({status:404});
 return route.fulfill({path:target,headers,contentType:types[path.extname(file).slice(1)]});
}
// These UI checks make no live model requests, including on the published site.
async function slowManualAndTrial(browser){
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 const row={mode:'manual-retry-and-trial',errors:[],reads:{}};output.runs.push(row);
 const release=Promise.withResolvers();
 p.on('pageerror',e=>row.errors.push(e.message));
 await p.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),id=hosts[url.host];
  if(!id||origins[id]!==url.origin||req.method()!=='GET')return route.abort();
  if(url.pathname==='/embed.html'){
   row.reads[id]=(row.reads[id]||0)+1;
   if(id==='rain'&&row.reads[id]===1)return route.abort();
   if(id==='bay'&&row.reads[id]===1)await release.promise;
  }
  return published?route.continue():staticFile(route,id,url);
 });
 try{
  await p.goto(lab+'/?trial=1');const meter=p.locator('#frameTrial');await meter.waitFor();
  await meter.click();await p.selectOption('#city','hk');
  // The active trial only stops once the requested district actually opens.
  await p.waitForFunction(()=>window.atlas.city==='hk');
  assert(!await meter.isVisible());
  await p.selectOption('#city','ny');assert.match(await meter.innerText(),/Interrupted/);
  await meter.click();await p.keyboard.down('d');
  await p.waitForFunction(()=>document.getElementById('frameTrial').innerText.includes('frames'),null,{timeout:16000});
  await p.keyboard.up('d');assert.match(await meter.innerText(),/FPS · [1-9]\d* frames/);
  assert.deepEqual(row.reads,{});
  await p.setViewportSize({width:1400,height:930});if(await p.isHidden('#caseExtra'))await p.click('#caseMore');await p.click('#investigate');
  await p.locator('#result-bay').filter({hasText:'Still waiting'}).waitFor();
  await p.click('#allow-bay');release.resolve();
  assert.equal(await p.innerText('#allow-bay'),'Connect');
  await p.waitForFunction(()=>document.getElementById('connectAll').textContent==='Retry missing');
  await p.click('#connectAll');
  await p.waitForFunction(()=>document.getElementById('siteCount').textContent==='4/4');
  assert.deepEqual(row.reads,{bay:2,rain:2,drain:1,street:1});
  assert.deepEqual(row.errors,[]);row.passed=true;
  console.log('PASS opt-in frame meter in mobile emulation, interrupted case, slow read, cancellation, retry only missing records');
 }finally{release.resolve();await p.close()}
}
async function switchCases(browser){
 const p=await browser.newPage({viewport:{width:1400,height:930},reducedMotion:'reduce',serviceWorkers:'block'});
 const row={mode:'city-isolation',errors:[],calls:[]};output.runs.push(row);
 const failures=new Set(['rain','drain']);
 const pending=Promise.withResolvers(),resume=Promise.withResolvers();
 p.setDefaultTimeout(published?45000:12000);
 p.on('pageerror',e=>row.errors.push(e.message));
 await p.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),id=hosts[url.host];
  if(!id||origins[id]!==url.origin)return route.abort();
  if(req.method()==='POST'&&url.href===lab+'/v1/chat/completions'){
   const first=!row.calls.length;
   row.calls.push(JSON.stringify(req.postDataJSON().messages));
   if(first){pending.resolve();await resume.promise}
   const parts=[{delta:{content:first?'Late HK response':'Queens reply'},finish_reason:null},{delta:{},finish_reason:'stop'}];
   return route.fulfill({contentType:'text/event-stream',body:parts.map(item=>'data: '+JSON.stringify({choices:[{index:0,...item}]})+'\n\n').join('')+'data: [DONE]\n\n'});
  }
  if(req.method()!=='GET')return route.abort();
  if(url.pathname==='/cases.json'&&failures.delete(id))return route.fulfill({status:503,headers:{'Access-Control-Allow-Origin':'*'}});
  return published?route.continue():staticFile(route,id,url);
 });
 const city=async c=>{
  await p.selectOption('#city',c);
  await p.waitForFunction(expected=>window.atlas.city===expected,c);
 },click=x=>p.click('#'+x);
 const input=p.locator('#ns-input'),rain=p.locator('[data-archive=rain]'),drain=p.locator('[data-archive=drain]');
 try{
  await p.goto(lab+'/');await input.waitFor({state:'attached'});assert.equal(await p.locator('#frameTrial').count(),0);
  await click('caseMore');await click('investigate');await p.waitForFunction(()=>document.querySelector('#siteCount').textContent==='4/4');await click('netClose');
  await city('hk');await click('caseAsk');assert.match(await input.inputValue(),/Hong Kong/);
  await input.fill('My Hong Kong question');await click('closeAsk');
  await city('ny');await click('askDrop');await input.fill('Queens draft');await click('closeAsk');
  await city('hk');await click('caseAsk');assert.equal(await input.inputValue(),'My Hong Kong question');
  assert(await p.isVisible('#cityNotice'));await click('closeAsk');
  await rain.click();await drain.click();
  await p.waitForFunction(()=>document.querySelector('#caseStatus').textContent.includes('Atmosphere and Infrastructure'));
  await rain.click();await p.waitForFunction(()=>document.querySelector('#caseCount').textContent.startsWith('1/4'));
  assert.match(await p.textContent('#caseStatus'),/^Infrastructure/);
  await drain.click();await p.waitForFunction(()=>document.querySelector('#caseCount').textContent.startsWith('2/4'));
  assert.equal(await p.textContent('#caseStatus'),'');
  await rain.click();await city('ny');assert.equal(await p.textContent('#siteCount'),'4/4');
  await click('links');await click('removeAll');await click('netClose');
  await city('hk');assert.match(await p.textContent('#caseCount'),/^0\/4/);
  await rain.click();await p.waitForFunction(()=>document.querySelector('#caseCount').textContent.startsWith('1/4'));
  await city('ny');await click('links');assert(await p.isEnabled('#removeAll'));
  await click('removeAll');await click('netClose');await city('hk');assert.match(await p.textContent('#caseCount'),/^0\/4/);
  await click('caseAsk');await click('ns-send');await p.waitForFunction(()=>document.querySelector('#ns-newchat').disabled);
  await Promise.race([pending.promise,pause(3000)]);assert.equal(row.calls.length,1);
  await click('closeAsk');await city('ny');await click('askDrop');
  assert(await p.isDisabled('#ns-send'));assert(!await p.isVisible('#ns-msgs'));assert.match(await input.inputValue(),/Queens draft/);
  await input.press('Enter');assert.match(await input.inputValue(),/Queens draft/);
  resume.resolve();await p.waitForSelector('#ns-send:enabled');
  assert.doesNotMatch(await p.innerText('#ns-msgs'),/Hong Kong|Late HK/);
  await click('ns-send');await p.getByText('Queens reply',{exact:true}).waitFor();
  assert.equal(row.calls.length,2);assert.doesNotMatch(row.calls[1],/My Hong Kong question|Late HK response/);
  assert.deepEqual(row.errors,[]);row.calls=row.calls.length;row.passed=true;
  console.log('city-isolation PASS · drafts, delayed reply, outgoing history, local removal, global removal, independent errors');
 }finally{resume.resolve();await p.close()}
}
// Durations from two individual production runs on aa14797. Offline only.
// Replay each matching GET, including any standby, and the archive analyses.
// The old extra record transfer and planning calls are timed only if made.
const eventDelays={
 rain:[2816,2810,2816,2922,8,3121,3519],drain:[2896,2896,2895,3436,3,4884,3041],
 bay:[2876,2869,2872,3122,6,5365,3556],street:[2253,2253,2252,5577,1075,11257,4248]
};
async function test(browser,mode,persistent=false,scenario='normal'){
 const {gateway}=await import('../deploy/gateway/request.mjs');
 const {checkAnswer,lacksBayFacts}=await import('./four-evidence.mjs');
 const p=await browser.newPage({...(live&&process.env.OD_VIDEO?{recordVideo:{dir:process.env.OD_VIDEO,size:{width:1400,height:930}}}:{}),viewport:speedOnly&&process.argv.includes('--phone')?{width:390,height:844}:{width:1400,height:930},serviceWorkers:'block',reducedMotion:'reduce'});
 const row={mode,decisions:[],errors:[],calls:[],reads:[],answers:[],overlap:0};output.runs.push(row);
 const delayedBridge=bridgeTest&&mode==='hk';
 let bridgeLoads=0,manualReads=0;
 const pair={hk:['rain','drain','street','bay']}[mode];
 const timed=scenario==='latency',changed=scenario==='edited';
 const interrupt=scenario==='revoke'||scenario==='switch';
 const bridgeRequests={};
 if(pair){row.profile=scenario;row.manifests=[]}
 const grants=new Set(),clock=()=>Date.now()-start;
 let start=Date.now(),busy=0,turn=0,seq=0,peers=0;
 const scope=mode==='manual'?new Set(Object.keys(sites)):grants;
 const modelURL=lab+'/v1/chat/completions';
 const timings=new Map();
 let release;const barrier=new Promise(r=>release=r);
 p.setDefaultTimeout(published?45000:12000);
 p.on('pageerror',e=>row.errors.push(e.message.slice(0,100)));
 const packet=(answer,calls)=>{const delta=calls?{tool_calls:calls.map(([name,args],i)=>({index:i,id:'call_'+(++seq),type:'function',function:{name,arguments:JSON.stringify(args)},extra_content:{google:{thought_signature:'fixture'}}}))}:{content:answer};
  const data=(delta,finish_reason)=>'data: '+JSON.stringify({model:'neuro-san-mock-fixture',choices:[{index:0,delta,finish_reason}]})+'\n\n';
  return new Response(data(delta,null)+data({},calls?'tool_calls':'stop')+'data: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
 };
 async function fake(url,init){
  const body=JSON.parse(init.body),tools=(body.tools||[]).map(t=>t.function.name);
  assert.equal(body.reasoning_effort,'low');assert.equal(body.max_tokens,4096);
  const results=body.messages.filter(m=>m.role==='tool');
  if(replay){
   const index=Object.keys(sites).findIndex(id=>body.messages[0].content.includes('You are the '+({street:'City Records',bay:'Water',rain:'Atmosphere',drain:'Infrastructure'})[id]+' archivist.'));
   assert.equal(index>=0,tools.includes('website_read_record'));
   await pause(delays[index<0?(results.length?9:0):1+index*2+Number(!!results.length)]);
  }
  if(twoGuides&&mode==='full'&&body.messages[0].content.includes('One Drop archive analyst.')){
   assert.equal(tools.length,0);
   await pause(600);
   return packet('Check the sampling interval.\nNEXT=timing');
  }
  if(pair&&body.messages[0].content.includes('One Drop archive analyst.')){
   const evidence=body.messages.at(-1).content;
   assert(evidence.includes('"caseId":"'+mode+'"')&&!/dropRecordV1|dropCaseV1/.test(evidence));
   assert.equal(tools.length,0);
   if(timed){
    const id=pair.find(id=>body.messages[0].content.startsWith('You are the '+({rain:'Atmosphere',drain:'Infrastructure',bay:'Water',street:'City Records'})[id]+' archivist.'));
    await pause(eventDelays[id][6]);
   }
   return packet('inspection');
  }
  if(tools.includes('website_read_record')){
   if(!results.length){
    peers++;if(peers===(pair?4:(mode==='deny'||mode==='storm')?3:mode==='mixed'?1:4))release();
    if(!replay)await Promise.race([barrier,pause(3500)]);
    return packet(null,[['website_read_record',pair?{caseId:mode}:mode==='storm'?{compare:true}:{}]]);
   }
   const value=JSON.parse(results.at(-1).content);
   return packet(value.result?.ok?value.result.archive+' verified.':'No valid evidence.');
  }
  if(turn===2)return results.length?packet('未获许可，无法比较两个峰值。'):packet(null,[['water',{request:'Read the bay peak.'}]]);
  if(mode==='forecast')return packet('Only historical evidence is available.');
  if(mode==='mixed'&&!results.length)return packet(null,[['website_set_scene',{time:'10:54',rain:85,tide:25,shift:60,site:'86th',view:'slice'}]]);
  if(!results.some(m=>Object.values(names).includes(m.name))){
   const ids=pair|| (mode==='mixed'?['street']:mode==='storm'?['street','bay','rain']:Object.keys(names));
   const batch=ids.map(id=>[names[id],{request:'Check the '+id+' record.'}]);
   if(mode==='serial')batch.unshift(['website_read_scene',{}]);
   return packet(null,batch);
  }
  // Hold the final synthesis while checking what a visitor can already read.
  if(!replay&&mode==='full'){
   const preview=await p.locator('#turnProgress .receiptLine').allTextContents();
   assert.equal(preview.length,4);
   assert.match(await p.innerText('#turnProgress .instantPeaks'),/76 s.*street first[\s\S]*cannot establish cause/);
   for(const token of ['56.01 cm','10:28:44','NAVD88','JFK','10 mapped inlets'])assert(preview.join(' ').includes(token),token);
   const visible=await p.locator('#turnProgress .receiptLine').evaluateAll(lines=>lines.every(line=>{
    const rect=line.getBoundingClientRect();
    return rect.height>0&&[rect.top+2,rect.bottom-2].every(y=>line.contains(document.elementFromPoint(rect.left+8,y)));
   }));
   row.previewVisible=visible;
   if(process.env.OD_PREVIEW_SHOT)await p.screenshot({path:process.env.OD_PREVIEW_SHOT});
   assert(visible,'Waiting for synthesis should show all verified records in the viewport');
   assert(await p.isVisible('#investigationWait'));
   assert.match(await p.innerText('#investigationWait time'),/\d+s/);
   assert.equal(await p.innerText('#investigationWait button'),'Inspect');
   const count=row.calls.length;
   await p.click('#investigationWait button');
   await p.selectOption('#receiptDesk select','rain');
   assert.match(await p.innerText('#receiptDesk output'),/JFK/);
   assert(await p.isHidden('#receiptDesk button'));
   await p.selectOption('#receiptDesk select','drain');
   assert.equal((await p.innerText('#receiptDesk p')).match(/CB\d{6}/g)?.length,10);
   assert.equal(row.calls.length,count);
   await p.selectOption('#receiptDesk select','street');
   assert.match(await p.innerText('#receiptDesk output'),/56.01 cm/);
   await p.click('#receiptDesk button');assert.match(await p.innerText('#receiptDesk p'),/54.31 cm/);
   await p.click('#receiptDesk button');assert.match(await p.innerText('#receiptDesk p'),/56.01 cm/);
   await p.click('#receiptDesk summary');
  }
  if(['deny','timeout','outage'].includes(mode))assert.equal(await p.locator('#turnProgress [data-archive=bay] .receiptLine').count(),0);
  if(mode==='full'&&turn===1){
   // Confirm the rendered bubble, since comparing sets alone hides duplicate links.
   return packet([sites.street,sites.rain,sites.street].map(url=>url+'/').join(',')+' https://unlisted.example/');
  }
  return packet(Object.keys(names).filter(id=>id!=='bay'&&id!=='drain').map(id=>'Source（'+sites[id]+'/）').join(' ')+' https://unlisted.example/ [Other](https://unlisted.example/)');
 }
 const windows=new Set();
 // Scope the public run to the same five origins, including any explicit
 // read-only action window requested by the official runtime after consent.
 await p.context().route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url()),id=hosts[u.host];
  if(!/^https?:$/.test(u.protocol))return r.continue();
  try{
   if(!id||origins[id]!==u.origin)throw Error('Unexpected site');
   if(req.isNavigationRequest()&&id!=='lab'&&windows.has(id)){
    if(!id||!windows.has(id)||!grants.has(id)||req.method()!=='GET'||
      !['/bridge/action-bridge.html','/bridge/action-bridge'].includes(u.pathname)||u.search)
      throw Error('Unexpected action window');
   }
   const h=await req.allHeaders();
   if(h.authorization||h['x-goog-api-key']||h['x-api-key'])throw Error('Unexpected credential');
   if(u.href===modelURL&&req.method()==='POST'){
    if(row.calls.length>=(twoGuides?4:live?14:20))throw Error('Request cap');
    const json=req.postDataJSON();
    if(turn===2&&!lacksBayFacts(JSON.stringify(json.messages)))throw Error('Old evidence');
    const archive=!!json.tools?.some(t=>t.function.name==='website_read_record')||json.messages[0].content.includes('One Drop archive analyst.');
    if(twoGuides&&(!archive||!json.messages[0].content.includes('One Drop archive analyst.')))throw Error('Expected guide analyst only');
    const item={ms:clock(),archive,turn,tools:json.messages.filter(m=>m.role==='tool').map(m=>m.name)};
    row.calls.push(item);
    if(archive)row.overlap=Math.max(row.overlap,++busy);
    if(live){timings.set(req,item);return r.continue()}
    const reply=await gateway(new Request(modelURL,{method:'POST',headers:{'content-type':h['content-type'],origin:h.origin,'CF-Connecting-IP':'192.0.2.1'},body:req.postData()}),'fixture-credential',async()=>({allowed:true}),fake);
    item.status=reply.status;item.end=clock();if(archive)busy--;
    if(!reply.ok)throw Error('Gateway status '+reply.status);
    if(mode==='withdraw'&&archive)return r.abort().catch(()=>{});
    return r.fulfill({status:reply.status,headers:Object.fromEntries(reply.headers),body:await reply.text()});
   }
   if(req.method()!=='GET')throw Error('Unexpected operation');
   if(id!=='lab'){
    if(!scope.has(id))throw Error('Unapproved contact '+id);
    if(pair){
     if(timed){
      const [manifest,network,links,bridge,second,record]=eventDelays[id];
      if(u.pathname==='/bridge/action-bridge.html'){
       const n=bridgeRequests[id]=(bridgeRequests[id]||0)+1;
       await pause(n===1?bridge:n===2?second:8);
      }else await pause(u.pathname==='/agent-manifest.json'?manifest:u.pathname==='/links.json'?links:
       u.pathname.endsWith('.network.json')?network:u.pathname==='/record.json'?record:0);
     }
     if(u.pathname==='/agent-manifest.json'){
      row.manifests.push(id);
      if(interrupt)await pause(1550);
      if(id==='drain'&&['damaged','missing'].includes(scenario)){
       const headers={'Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'X-One-Drop-Case'};
       if(scenario==='damaged')headers['X-One-Drop-Case']='damaged';
       return r.fulfill({json:JSON.parse(read(id,'agent-manifest.json')),headers});
      }
     }
    }
    if(delayedBridge&&id==='drain'&&u.pathname==='/bridge/action-bridge.html'&&++bridgeLoads>=2&&(persistent||bridgeLoads===2)){
     // Reproduce a slow second handshake. The first frame advertised the catalog.
     await pause(15500);
     return r.abort().catch(()=>{});
    }
    if(delayedBridge&&u.pathname==='/cases.json'){
     assert.equal(id,'drain');manualReads++;
    }
    if(mode==='full'&&!published&&configuration.test(u.pathname))await pause(350);
    if(u.pathname==='/record.json'){
     row.reads.push({id,ms:clock(),inLab:req.frame()===p.mainFrame()});
     if(mode==='slow'&&id==='bay')await pause(12500);
     if(mode==='timeout'&&id==='bay'){
      await pause(22500);return r.abort().catch(()=>{});
     }
     if(mode==='outage'&&id==='bay')return r.fulfill({status:503,body:'Unavailable'});
    }
   }
   if(published)return r.continue();
   return staticFile(r,id,u);
  }catch(e){row.errors.push(e.message.slice(0,100));return r.abort().catch(()=>{})}
 });
 if(twoGuides||published||mode==='full'){
  const track=new Map();
  p.context().on('request',req=>{const u=new URL(req.url());if(!sites[hosts[u.host]]||req.method()!=='GET')return;
   const rowEntry={id:hosts[u.host],file:u.pathname,at:clock()};
   (row.resources??=[]).push(rowEntry);
   track.set(req,rowEntry);
  });
  p.context().on('response',res=>{const c=track.get(res.request());if(c)c.status=res.status()});
  for(const event of ['requestfinished','requestfailed'])p.context().on(event,req=>{
    const c=track.get(req);if(!c)return;
    c.end=clock();if(req.failure())c.error=req.failure().errorText.slice(0,60);
  });
 }
 if(live){
  p.on('response',res=>{const c=timings.get(res.request());if(c)c.status=res.status()});
  // Streaming readers can cancel the transport as soon as they see [DONE].
  const finish=req=>{
   const c=timings.get(req);if(!c||c.end!==undefined)return;
   c.end=clock();if(c.archive)busy--;timings.delete(req);
   if(req.failure())c.transport=req.failure().errorText.slice(0,60);
  };
  p.on('requestfinished',finish);p.on('requestfailed',finish);
 }
 try{
  await p.goto(lab+'/',{waitUntil:'domcontentloaded'});await p.click('#askDrop');await p.waitForSelector('#ns-input:enabled');
  if(published){
   row.readyMs=clock();
   assert.match(await p.innerText('.ai-copy'),/Guest AI/);
   assert.equal(await p.locator('input[data-agent-check="input"]').count(),1);
  }
  assert.equal(row.calls.length,0);assert.deepEqual(row.errors,[]);
  if(mode==='manual'){
   await p.click('#readAll');await p.waitForFunction(()=>document.querySelector('#siteCount').textContent==='4/4');
   assert.equal(await p.locator('#permissions button').count(),0);
   assert.match(await p.textContent('#stormSummary'),/204.5 mm.*42.29 cm.*805 s/);assert.equal(row.calls.length,0);
   await p.getByText('Records ↗',{exact:true}).click();await p.click('#removeAll');
   assert.equal(await p.textContent('#siteCount'),'0/4');assert.equal(await p.textContent('#stormSummary'),'');row.passed=true;return;
  }
  if(mode==='links'){
   const result=await p.evaluate(async url=>{
    const {linkify}=await import('/linkify.mjs');
    const div=document.createElement('div');
    div.textContent=[url+','+url,'('+url+')','（'+url+'）',url+'?x=1',url+'#fragment',url+'more',url+"'other",'ftp://unknown.example/'+url,'https://unlisted.example/?q='+url].join(' ');
    const code=document.createElement('code');code.textContent=url;div.append(code);
    return [linkify(div,[url]),linkify(div,[url]),div.querySelectorAll('a[target="_blank"][rel="noopener noreferrer"]').length,code.children.length];
   },sites.street+'/');
   assert.deepEqual(result,[4,0,4,0]);row.passed=true;return;
  }
  if(mode==='withdraw'){
   await p.click('#jointQuestion');await p.click('#ns-send');
   const card=p.locator('.ns-consent:has([data-d=allow])').first();await card.waitFor();
   assert((await card.innerText()).includes('City Records'));
   grants.add('street');await card.locator('[data-d=always]').click();
   await p.locator('.ns-consent:has([data-d=allow])').first().waitFor();
   assert(await p.locator('#ns-newchat').isDisabled());
   await Promise.all([p.waitForEvent('load'),p.getByRole('button',{name:'Withdraw Street'}).click()]);
   await p.click('#askDrop');await p.waitForSelector('#ns-input:enabled');
   assert.equal(await p.textContent('#siteCount'),'0/4');
   assert.equal(await p.locator('#permissions button,.ns-consent').count(),0);
   assert.equal(await p.locator('#turnProgress').isVisible(),false);
   assert(!row.reads.length&&!row.errors.length);row.passed=true;return;
  }
  async function send(q){
   if(q)await p.fill('#ns-input',q);
   else if(!turn&&!pair&&twoGuides){
    await p.click('#closeAsk');await p.click('#leadAI');
    assert.match(await p.inputValue('#ns-input'),/Beach 84th/);
   }
   else if(!turn&&!pair)await p.click(mode==='storm'?'#stormQuestion':'#jointQuestion');
   if(!turn&&mode==='full'){
    // Observe the actual waiting panel rather than treating a completed GET
    // as proof that its evidence has been validated or is on screen.
    await p.evaluate(()=>{
     const progress=document.querySelector('#turnProgress');
     const seen=window.__releaseReceipts={};
     const observer=new MutationObserver(()=>{
      for(const line of progress.querySelectorAll('.receiptLine')){
       const box=line.getBoundingClientRect(),id=line.parentElement.dataset.archive;
       if(box.height&&line.contains(document.elementFromPoint(box.left+8,box.top+4)))seen[id]??=Date.now();
      }
     });
     observer.observe(progress,{subtree:true,childList:true});
    });
   }
   if(!turn)start=Date.now();turn++;const before=row.calls.length;
   await p.click('#ns-send');
   const cards=p.locator('.ns-consent').filter({has:p.locator('[data-d=allow]')});
   const limit=clock()+((published||replay)?115000:30000);
   while(clock()<limit){
    if(row.errors.length)throw Error(row.errors.join(', '));
    if(published&&await p.locator('.ns-action-window [data-d="open"]').count()){
     const el=p.locator('.ns-action-window:has([data-d="open"])').first();
     const host=(await el.locator('.ns-consent-sub').innerText()).split(' ').pop();
     const id=hosts[host];
     assert(turn===1&&['full','storm','hk'].includes(mode)&&id&&sites[id]&&grants.has(id)&&!windows.has(id));
     windows.add(id);
     (row.actionWindows??=[]).push({id,ms:clock()});
     await el.locator('[data-d="open"]').click();
     continue;
    }
    if(await cards.count()){
     const card=cards.first(),host=(await card.locator('.ns-consent-sub').innerText()).split(' ')[0],id=hosts[host];
     const request=await card.locator('.ns-consent-req').innerText();
     assert(id&&sites[id]&&!grants.has(id)&&request.length<300&&!/@|https?:|password|token|credential|密钥|账号/i.test(request));
     if(pair)assert(pair.includes(id)&&request.includes('download this public record while connecting')!==changed);
     if(scenario==='deny'&&id==='drain'){
      row.decisions.push({id,permit:false,ms:clock()});await card.locator('[data-d=decline]').click();continue;
     }
     const permit=turn===1&&mode!=='forecast'&&(mode!=='deny'||id!=='bay')&&(mode!=='mixed'||id==='street');
     row.decisions.push({id,permit,ms:clock()});if(permit)grants.add(id);
     await card.locator(permit?'[data-d=allow]':'[data-d=decline]').click();
    }
    const declined=turn===2&&row.decisions.at(-1)?.id==='bay'&&row.decisions.at(-1).permit===false;
    if((row.calls.length>before||declined)&&await p.isEnabled('#ns-newchat')&&
       await p.locator('#ns-msgs .ns-msg.bot:not(.ns-consent)').count())break;
    await pause(45);
   }
   assert(clock()<limit,'Timeout');
   const last=p.locator('#ns-msgs .ns-msg.bot:not(.ns-consent)').last();
   const answer=await last.innerText(),links=await last.locator('a').evaluateAll(as=>as.map(a=>a.href));
   assert(!/AIza[\w-]{20,}|AQ\.[\w-]{20,}|Bearer\s+/i.test(answer));
   row.answers.push({answer,links,ms:clock()});
   assert(!links.some(l=>l.includes('unlisted.example')));
   assert.deepEqual(row.errors,[]);assert(row.calls.every(c=>c.status===200));
   return answer;
  }
  const question={mixed:'10:54 rain 85 tide 25 雨峰推迟60分钟，切到86街剖面。另向 City Records 查84街采样峰值。',forecast:'明天这里会淹吗，哪个雨水口堵住了？'};
  if(pair){
   await p.click('#closeAsk');await p.selectOption('#city',mode);
   await p.click('#choices button:last-child');await p.click('#caseAsk');
   const q=await p.inputValue('#ns-input');assert(q.includes('Hong Kong')&&!q.includes('caseId'));
   if(interrupt){
    await p.click('#ns-send');
    for(let k=0;k<pair.length;k++){
     const card=p.locator('.ns-consent:has([data-d=allow])').first();await card.waitFor();
     const host=(await card.locator('.ns-consent-sub').innerText()).split(' ')[0],id=hosts[host];
     assert(pair.includes(id));grants.add(id);row.decisions.push({id,permit:true,ms:clock()});await card.locator('[data-d=allow]').click();
    }
    for(let q=0;q<15&&row.manifests.length<pair.length;q++)await pause(20);
    assert.equal(row.manifests.length,pair.length);
    if(scenario==='switch')await p.selectOption('#city','ny');
    else await p.locator('#permissions button').first().click();
    await p.waitForSelector('#ns-newchat:enabled',{state:'attached'});
    await pause(2100);
    assert.deepEqual(await p.evaluate(()=>window.atlas.snapshot().read),[]);
    assert.equal(await p.locator('#permissions button').count(),0);
    assert.equal(row.calls.length,0);assert.equal(row.reads.length,0);
    assert.doesNotMatch(await p.innerText('#ns-msgs'),/158[.]1|201[.]0|drainage officials/i);
    row.passed=true;return;
   }
   const text=await send(changed?q+' Please cite each source.':undefined);
   row.elapsedMs=row.answers[0].ms;
   if(twoGuides){
    row.guideStartMs=0;
    row.metFifteenSecondTarget=row.elapsedMs<=15000;
    row.fourModelRequestsInFlight=row.overlap===4;
    row.bridgeTiming=(await import('./bridge-timing.mjs')).bridgeTiming(row);
   }
   row.active=await p.evaluate(()=>window.atlas.snapshot().read.sort());
   if(changed){
    assert.equal(row.calls.length,10);assert.equal(row.reads.length,4);
    assert.equal(row.answers[0].links.length,4);assert.deepEqual(row.active,[...pair].sort());
    row.passed=true;return;
   }
   if(['damaged','deny'].includes(scenario)){
    assert.deepEqual(row.active,['bay','rain','street']);assert.equal(row.answers[0].links.length,3);
    assert.equal(row.calls.length,3);assert.equal(row.reads.length,0);
    if(scenario==='deny')assert.deepEqual(row.manifests.sort(),['bay','rain','street']);
    assert.doesNotMatch(text,/1[.]4 km|central divider|Storage could reduce|Model at send time/);
    row.passed=true;return;
   }
   if(delayedBridge){
    row.recovery=persistent?'manual':'automatic';
    assert.equal(bridgeLoads,3);
    assert.equal(await p.isVisible('#investigationWait'),false);
    if(!persistent){
     assert.deepEqual(row.active,[...pair].sort());
     assert.equal(await p.locator('#recordFallback button').count(),0);
     assert.equal(row.reads.length,0);
     assert.equal(await p.locator('#turnProgress [data-state=answer]').count(),4);
     assert.match(await p.textContent('#turnProgress [data-archive=drain]'),/recovered/);
     assert.equal(manualReads,0);row.passed=true;return;
    }
    assert.deepEqual(row.active,['bay','rain','street']);
    assert.equal(manualReads,0);
    const count=row.calls.length,granted=await p.locator('#permissions button').count();
    const recover=p.locator('#recordFallback button');
    assert.equal(await recover.count(),1);
    assert.match(await recover.innerText(),/Infrastructure/);
    await recover.click();
    await p.waitForFunction(()=>window.atlas.snapshot().read.length===4);
    row.recovered=await p.evaluate(()=>window.atlas.snapshot().read.sort());
    assert.deepEqual(row.recovered,[...pair].sort());
    assert.equal(manualReads,1);assert.equal(row.calls.length,count);
    assert.equal(await p.locator('#permissions button').count(),granted);
    assert.equal(await p.locator('#recordFallback button').count(),0);
    assert.equal(await p.locator('#turnProgress [data-state=answer]').count(),3);
    assert.match(await p.innerText('#caseFinding'),/diversion/);
    await p.selectOption('#city','ny');
    assert.equal(await p.locator('#recordFallback button').count(),0);
    assert.deepEqual(row.errors,[]);
    row.passed=true;return;
   }
   assert.deepEqual(row.active,[...pair].sort());
   assert.equal(await p.getAttribute('#turnProgress','data-route'),'guided');
   assert.equal(row.calls.length,4);
   assert(row.calls.every(c=>c.archive));
   assert.deepEqual(row.reads.map(r=>r.id),scenario==='missing'?['drain']:[]);
   assert.deepEqual([...row.manifests].sort(),[...pair].sort());
   if(timed){assert.equal(row.overlap,4);assert(row.elapsedMs<15000)}
   assert.equal(row.answers[0].links.length,4);
   assert.match(text,/158[.]1 mm/);assert.match(text,/No tank 27[.]7 cm → with tank 14[.]8 cm/);
   assert.match(text,/25 surveyed flood maxima at 22 published coordinates/);
   assert.match(text,/48 m from model cell 4.*#9 · 82 cm/);
   assert.match(text,/No peak times or minute readings/);
   assert.doesNotMatch(text,/\[\[6,341|260 cm/);
   assert.match(text,/Next check · Inspection/);
   if(process.env.ENTRY_SHOTS&&twoGuides){
    await p.locator('#ns-msgs .ns-msg.bot:not(.ns-consent)').last().evaluate(el=>el.scrollIntoView({block:'center'}));
    await p.screenshot({path:path.join(process.env.ENTRY_SHOTS,'hk-answer.png')});
   }
   if(!live)assert.match(text,/local drainage logs/);
   assert.equal(await p.textContent('#siteCount'),'0/4');
   assert.deepEqual(new Set(row.decisions.map(r=>r.id)),new Set(pair));
   if(live)assert(/158[.]1/.test(text));
   await p.locator('#permissions [aria-label="Withdraw Street"]').click();
   await p.waitForFunction(()=>!window.atlas.snapshot().read.includes('street'));
   assert.deepEqual(await p.evaluate(()=>window.atlas.snapshot().read.sort()),['bay','drain','rain']);
   assert.doesNotMatch(await p.textContent('#ns-msgs'),/212 cm|82 cm|25 surveyed/);
   assert.equal(row.calls.length,4);
   row.passed=true;return;
  }
  const text=await send(question[mode]);
  const expected={full:4,serial:4,parallel:4,deny:3,outage:3,slow:4,timeout:3,mixed:1,forecast:0,storm:3}[mode];
  row.answered=await p.locator('#turnProgress [data-state="answer"]').count();
  row.active=await p.evaluate(()=>window.dropScene.archives().active.sort());
  assert.equal(row.answered,expected);assert.equal(row.active.length,expected);
  if(published&&mode==='full'){
   row.elapsedMs=row.answers[0].ms-row.calls[0].ms;
   row.fourModelRequestsInFlight=row.overlap===4;
  }
  if(replay){
   assert.equal(row.overlap,mode==='serial'?1:4);assert.equal(row.calls.length,10);
   row.elapsedMs=row.answers[0].ms-row.calls[0].ms;
   row.recordedDelaysMs=delays.slice(0,10);
   console.log('controlled timing',mode,row.elapsedMs,'ms');
  }
  if(mode==='storm'){
   if(live)assert(/204\.5/.test(text)&&/42\.29/.test(text)&&/56\.01/.test(text));
   assert.match(await p.textContent('#stormSummary'),/204.5 mm.*42.29 cm.*805 s/);
   await p.getByRole('button',{name:'Withdraw Rain'}).click();
   assert.equal(await p.textContent('#stormSummary'),'');assert.equal(await p.textContent('#stormText'),'');
  }
  if(mode==='slow'||mode==='timeout'){
   row.waitedMs=row.answers[0].ms-row.reads.find(r=>r.id==='bay').ms;
   if(mode==='slow')assert(row.waitedMs>=12300&&row.active.includes('bay'));
   else assert(row.waitedMs>=19700&&row.waitedMs<22500,'Timed out before the simulated disconnect');
  }
  if(mode==='forecast'){assert.equal(row.decisions.length,0);assert.equal(row.calls.length,1)}
  if(mode==='mixed'){const state=await p.evaluate(()=>window.dropScene.read());assert.equal(state.depthCm,1.3);assert.equal(state.view,'slice')}
  if(mode==='deny'||mode==='outage'||mode==='timeout'){
   assert(!row.active.includes('bay'));assert(!/apart/.test(await p.innerText('#caseTitle')));
   assert.equal(await p.locator('#turnProgress [data-archive=bay]').getAttribute('data-state'),mode==='deny'?'deny':'fail');
  }
  if(mode==='deny')assert.equal(await p.locator('#recordFallback button').count(),0);
  if(mode==='outage'){
   const before=row.calls.length;
   await p.locator('#recordFallback button').click();
   await p.waitForFunction(()=>document.getElementById('siteCount').textContent==='4/4');
   assert.equal(await p.locator('#recordFallback button').count(),0);
   assert.equal(await p.locator('#turnProgress [data-state=answer]').count(),3);
   assert.equal(row.calls.length,before);assert.deepEqual(row.errors,[]);
   row.recovered=await p.evaluate(()=>window.dropScene.archives().active.sort());
  }
  if(mode==='full'){
   assert.equal(new Set(row.reads.map(x=>x.id)).size,4);
   const seen=await p.evaluate(()=>window.__releaseReceipts);
   row.visibleReceiptMs=Object.fromEntries(Object.entries(seen).map(([id,t])=>[id,t-start-(twoGuides?0:row.calls[0].ms)]));
   if(!published)assert.deepEqual(Object.keys(seen).sort(),Object.keys(sites).sort());
   assert.equal(await p.locator('#turnProgress .receiptLine').count(),0);
   if(!published){
    for(const id of Object.keys(sites)){
     const files=row.resources.filter(r=>r.id===id&&configuration.test(r.file));
     assert.equal(files.length,3);
     const bridge=row.resources.find(r=>r.id===id&&r.file==='/bridge/action-bridge.html');
     assert(bridge.at>=row.decisions.find(d=>d.id===id).ms && bridge.at<Math.min(...files.map(f=>f.end)),id+' failed to overlap the approved catalog');
     assert.equal(row.reads.filter(r=>r.id===id).length,1);
     assert.equal(new Set(files.map(r=>r.file)).size,3);
     assert(files.every(r=>r.status===200&&r.at>=row.decisions.find(d=>d.id===id).ms));
     assert(Math.max(...files.map(f=>f.at))<Math.min(...files.map(f=>f.end)),id+' config was serialized');
    }
   }
   if(!published)assert.equal(row.overlap,4);
   // The public path records achieved overlap separately. Response times
   // differ across sites. Four independent answers and citations are required.
   assert.deepEqual(new Set(row.answers[0].links.filter(s=>Object.values(sites).includes(s.slice(0,-1)))),new Set(Object.values(sites).map(s=>s+'/')));
   if(!published)assert.equal(row.answers[0].links.length,4,'Each verified archive should appear once');
   if(live||twoGuides)row.facts=checkAnswer(text);
   const {bridgeTiming}=await import('./bridge-timing.mjs');
   if(twoGuides)row.guideStartMs=0;
   row.bridgeTiming=bridgeTiming(row);
   const {timings:measure}=await import('./timing.mjs');
   if(!twoGuides)try{row.timing=measure(row)}catch(error){
    if(!published)throw error;
    row.timingUnavailable=error.message;
   }
   await p.locator('#turnProgress>summary').click();
   await p.locator('#turnProgress').evaluate(el=>el.scrollIntoView({block:'center'}));
   await p.screenshot({path:path.join(__dirname,'../screens/'+(live?'live':publicScripted?'public-fixture':'scripted')+'-progress.png')});
   assert.match(await p.innerText('#proofStep'),/76 seconds.*6-minute/);
   const callsBefore=row.calls.length;
   await p.click('#omitInChat');
   if(process.env.ENTRY_SHOTS)await p.screenshot({path:path.join(process.env.ENTRY_SHOTS,'chat-omission.png')});
   assert.match(await p.innerText('#omissionResult'),/08:30–13:30 EDT[\s\S]*Street first by 76 s → Bay first by 868 s/);
   await p.click('#omitInChat');assert.equal(await p.textContent('#omissionResult'),'');
   await p.click('#omitInChat');
   assert.equal(row.calls.length,callsBefore);
   if(twoGuides){
    row.elapsedMs=row.answers[0].ms;
    row.fourModelRequestsInFlight=row.overlap===4;
    row.metFifteenSecondTarget=row.elapsedMs<=15000;
    assert.equal(row.calls.length,4);
    assert.equal(row.answers.at(-1).links.length,4);
    assert(Object.values(row.facts).every(Boolean));
    row.passed=true;return;
   }
   await p.click('#testWithdrawal');assert.equal(await p.textContent('#omissionResult'),'');grants.delete('bay');
   assert.match(await p.inputValue('#ns-input'),/only Water/);
   assert.equal(row.calls.length,callsBefore);
   assert.equal(await p.locator('#ns-msgs .ns-msg.user,#ns-msgs .verifiedSources').count(),0);
   assert.doesNotMatch(await p.textContent('#proofStep'),/76 seconds/);
   assert.equal(await p.locator('#turnProgress').isVisible(),false);
   assert(!/apart/.test(await p.textContent('#caseTitle')));
   const accessStart=clock(),beforeReads=row.reads.length;
   const refusal=await send();
   row.withdrawalMs=row.answers.at(-1).ms-accessStart;
   assert(lacksBayFacts(refusal));
   assert.match(refusal,/Water access declined.*cannot verify the gap/i);
   assert.equal(row.calls.length,callsBefore);
   assert.equal(row.reads.length,beforeReads);
   assert.equal(row.answers.at(-1).links.length,0);
   assert.match(await p.innerText('#proofStep'),/Access declined/);
   assert.equal(row.decisions.at(-1).permit,false);assert.equal(row.decisions.at(-1).id,'bay');
   if(live)assert(Object.values(row.facts).every(Boolean));
   if(published){
    row.investigationAndWithdrawalPassed=true;
    row.metTwentySecondTarget=row.elapsedMs<=20000;
    assert.equal(row.overlap,4,'Four answers verified but fewer than four simultaneous archive model requests');
   }
  }
  row.passed=true;
 }finally{await p.close();console.log(mode,row.passed?'PASS':'FAIL',row.overlap,'overlapping,',row.answered,'answers',row.errors)}
}
// Exercise the real compiled transport with no outside traffic. Hold record
// responses until the preview is observable, so no timing race can pass.
async function sampleCheck(browser,mode){
 const {gateway}=await import('../deploy/gateway/request.mjs');
 const viewport=mode==='water-decline'?{width:390,height:844}:{width:1280,height:860};
 const p=await browser.newPage({viewport,reducedMotion:'reduce',serviceWorkers:'block'});
 const row={mode,errors:[],passed:false};output.runs.push(row);
 const grants=new Set(),reads=[],visits=[],calls=[];
 let rainFrames=0,metadataReady=false,follow=false;
 const frames=[];
 let resume;const hold=new Promise(resolve=>{resume=resolve});
 const response=content=>new Response('data: '+JSON.stringify({choices:[{index:0,delta:{content},finish_reason:null}]})+'\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
 p.setDefaultTimeout(12000);
 p.on('pageerror',e=>row.errors.push(e.message.slice(0,120)));
 await p.context().route('**/*',async r=>{
  try{
   const req=r.request(),u=new URL(req.url()),id=hosts[u.host];
   assert(id&&u.origin===origins[id]);
   if(req.method()==='POST'){
    assert.equal(u.href,lab+'/v1/chat/completions');
    const h=await req.allHeaders();
    const reply=await gateway(new Request(u,{method:'POST',headers:{origin:h.origin,'content-type':h['content-type'],'CF-Connecting-IP':'192.0.2.1'},body:req.postData()}),
     'fixture',async()=>({allowed:true}),async(_,init)=>{
      const body=JSON.parse(init.body);calls.push(body);
      assert(!init.body.includes('Published sample'));
      if(follow){
       assert.doesNotMatch(init.body,/76 seconds|56\.01|10:28:44|805 seconds/);
       return response('Unsupported old comparison: 76 seconds apart.');
      }
      return response(body.messages[0].content.includes('archive analyst')?'Verified report.':'A plausible mechanism is bay water backflowing through the street.');
     });
    assert.equal(reply.status,200);return r.fulfill({status:reply.status,headers:Object.fromEntries(reply.headers),body:await reply.text()});
   }
   assert.equal(req.method(),'GET');
   if(id!=='lab'){assert(grants.has(id),'unapproved request');visits.push(id)}
   if(mode==='slow-discovery'&&id==='rain'){
    // Three delayed files coincide with the initial handshake deadline.
    // The replacement must not starve the metadata, or send a second read.
    if(configuration.test(u.pathname)){await pause(6400);metadataReady=true}
    if(u.pathname==='/bridge/action-bridge.html')frames.push(u.search);
    if(u.pathname==='/bridge/action-bridge.html'&&++rainFrames===1){
     await pause(7800);
     return r.abort().catch(()=>{});
    }
   }
   if(u.pathname==='/record.json'){
    if(follow){
     assert.equal(id,'bay');
     assert.notEqual(req.frame(),p.mainFrame());
     reads.push(id);
     if(mode==='water-outage')return r.fulfill({status:503,body:'Unavailable'});
     return staticFile(r,id,u);
    }
    assert.equal(req.frame(),p.mainFrame());
    assert.equal(req.headers().origin,lab);
    assert(!req.headers().cookie&&!req.headers().referer);
    if(mode==='slow-discovery'&&id==='rain')assert(!metadataReady);
    reads.push(id);await hold;
   }
   if(mode==='stale'&&id==='street'&&u.pathname==='/agent-manifest.json')
    return r.fulfill({json:JSON.parse(read(id,'agent-manifest.json')),headers:{'Access-Control-Allow-Origin':'*',
     'Access-Control-Expose-Headers':'X-One-Drop-Sample','X-One-Drop-Sample':'2023 | wrong data 99.99 cm'}});
   return staticFile(r,id,u);
  }catch(e){row.errors.push(e.message.slice(0,120));return r.abort().catch(()=>{})}
 });
 try{
  await p.goto(lab+'/');await p.click('#leadAI');assert(!visits.length);
  await p.click('#ns-send');
  for(let i=0;i<4;i++){
   const card=p.locator('.ns-consent:has([data-d=allow])').first();
   const id=hosts[(await card.locator('.ns-consent-sub').innerText()).split(' ')[0]];
   assert(id&&!grants.has(id));
   assert.match(await card.locator('.ns-consent-req').innerText(),/download this public record while connecting/);
   const grant=!(mode==='denied'&&id==='bay');
   if(grant)grants.add(id);
   const remember=mode==='water-decline'&&id==='bay';
   await card.locator(remember?'[data-d=always]':grant?'[data-d=allow]':'[data-d=decline]').click();
  }
  const sample=p.locator('.archiveBulletin');
  await sample.first().waitFor();
  const deadline=Date.now()+8000;
  while(reads.length<grants.size&&Date.now()<deadline)await pause(50);
  assert.equal(reads.length,grants.size);
  if(mode==='slow-discovery'){
   // The transfer now starts before either the catalog or metadata completes.
   while(rainFrames<3&&Date.now()<deadline)await pause(50);
   assert.equal(rainFrames,3);
   assert.deepEqual(frames,['','?standby=1','?standby=1']);
   assert.equal(reads.filter(id=>id==='rain').length,1);
   assert.match(await p.textContent('#turnProgress [data-archive=rain]'),/after retry/);
  }
  if(mode!=='stale'&&mode!=='denied')await sample.nth(1).waitFor();
  const displayed=(await sample.allTextContents()).join(' ');
  assert.equal(displayed.includes('56.01 cm'),mode!=='stale');
  assert.equal(displayed.includes('1.57886 m NAVD88'),mode!=='denied');
  assert(!displayed.includes('99.99'));
  assert.equal(await p.locator('.receiptLine').count(),0);
  assert.equal(calls.length,0);
  assert.equal(await p.textContent('#siteCount'),'0/4');
  assert.equal(await p.locator('#turnProgress>summary').getAttribute('data-first-receipt-ms'),null);
  row.previewCount=await sample.count();
  assert(await sample.first().evaluate(el=>{
   const r=el.getBoundingClientRect();
   return el.contains(document.elementFromPoint(r.left+8,r.top+4));
  }));
  if(mode==='accepted'){
   const control=p.locator('#investigationWait button');
   assert.equal(await control.innerText(),'Explore map');
   await control.click();
   assert(await p.isHidden('#investigator'));
   assert.equal(await p.getAttribute('#askDrop','data-pending'),'0/4');
   assert.equal(calls.length,0);
  }
  resume();
  await p.waitForFunction(()=>!document.querySelector('#ns-newchat').disabled);
  if(mode==='accepted'){
   assert(await p.isHidden('#investigator'));
   assert.equal(await p.getAttribute('#askDrop','data-ready'),'true');
   await p.click('#askDrop');
   assert.equal(await p.getAttribute('#askDrop','data-ready'),null);
   assert(await p.isHidden('#investigationWait'));
  }
  assert.equal(await sample.count(),0);
  assert.equal(calls.length,grants.size);
  assert(calls.every(call=>call.messages[0].content.includes('archive analyst')));
  assert.equal(await p.locator('#turnProgress [data-state=answer]').count(),grants.size);
  if(mode==='slow-discovery'){
   assert.match(await p.textContent('#turnProgress [data-archive=rain]'),/recovered/);
   assert.equal(calls.length,4);
   const {checkAnswer}=await import('./four-evidence.mjs');
   const answer=await p.locator('#ns-msgs .ns-msg.bot:not(.ns-consent)').last().innerText();
   assert(Object.values(checkAnswer(answer)).every(Boolean),answer);
  }
  assert.doesNotMatch(await p.innerText('#ns-msgs'),/backflowing through/);
  if(mode!=='denied'){
   assert.match(await p.innerText('#ns-msgs'),/could slow gravity drainage/);
   const followup='Request Water again, only Water. Can you establish the exact gap between the peaks?';
   if(mode==='water-typed')await p.fill('#ns-input',followup);
   await p.click('#testWithdrawal');
   assert.equal(await sample.count(),0);assert(!await p.isVisible('#refute'));
   if(mode.startsWith('water-')){
    follow=true;grants.delete('bay');
    const before=visits.length,edited=mode==='water-edited'||mode==='water-typed';
    const allow=mode==='water-allow'||mode==='water-outage';
    assert.equal(await p.inputValue('#ns-input'),followup);
    if(mode==='water-typed')assert.match(await p.innerText('#cityNotice'),/unsent draft/);
    if(mode==='water-edited'){
     await p.fill('#ns-input',followup+' Check the timestamp.');
     await p.fill('#ns-input',followup);
    }
    assert.equal(await p.locator('#ns-msgs .ns-msg.user,#ns-msgs .verifiedSources').count(),0);
    const start=Date.now();
    await p.click('#ns-send');
    if(!edited){
     const card=p.locator('.ns-consent:has([data-d=allow])').first();
     await card.waitFor();
     row.reviewMs=Date.now()-start;
     assert.match(await card.locator('.ns-consent-req').innerText(),/Check only Water/);
     assert.equal(calls.length,4);assert.equal(visits.length,before);
     if(allow)grants.add('bay');
     await card.locator(allow?'[data-d=allow]':'[data-d=decline]').click();
    }
    await p.waitForSelector('#ns-newchat:enabled',{state:'attached'});
    row.followupMs=Date.now()-start;
    const text=await p.innerText('#ns-msgs');
    assert.doesNotMatch(text,/76 seconds|56\.01|10:28:44|805 seconds/);
    row.newCalls=calls.length-4;row.newReads=reads.slice(4);
    assert.deepEqual(row.newReads,allow?['bay']:[]);
    assert(visits.slice(before).every(id=>allow&&id==='bay'));
    if(edited){
     assert.equal(row.newCalls,1);
     assert(!calls.at(-1).messages[0].content.includes('archive analyst'));
     assert.doesNotMatch(text,/Water access declined/);
    }else if(mode==='water-allow'){
     assert.equal(row.newCalls,1);
     assert.match(calls.at(-1).messages[0].content,/Water archivist/);
     assert.match(text,/Water alone cannot verify/);
     assert.match(text,/1\.57886/);
     assert.equal(await p.locator('#ns-msgs .verifiedSources a').count(),1);
    }else{
     assert.equal(row.newCalls,0);
     assert.doesNotMatch(text,/1\.57886|10:30:00/);
     if(allow)assert.match(text,/Water archive was unavailable/);
     else{
      assert.match(text,/Water access declined/);
      assert.match(await p.textContent('#evidenceLedger'),/checked access locally/);
     }
    }
   }
  }else assert(!visits.includes('bay'));
  assert.deepEqual(row.errors,[]);row.passed=true;console.log('PASS archive preview',mode);
 }finally{resume();await p.close()}
}

// Repeat a cold guide on the local Pages artifacts. The delays approximate
// one historical trace. This measures the scheduling change, not live latency.
async function guideCheck(browser,mode){
 const {checkAnswer}=await import('./four-evidence.mjs');
 const {gateway}=await import('../deploy/gateway/request.mjs');
 const profile=mode==='latency';
 const p=await browser.newPage({serviceWorkers:'block',reducedMotion:'reduce'});
 const row={mode,passed:false,grants:{},reads:{},bridges:{},calls:{},errors:[]};
 output.runs.push(row);
 const labels={'City Records':'street',Water:'bay',Atmosphere:'rain',Infrastructure:'drain'};
 // Metadata, first shell, spare shell, file and model times, in ms.
 const delays={street:[5150,4050,4200,3390,6820],rain:[2900,2990,3200,5050,6120],
  bay:[3740,9550,5040,2780,6200],drain:[4860,3980,4100,5820,4440]};
 let began;
 const now=()=>Date.now()-began,held=Promise.withResolvers();
 p.setDefaultTimeout(26000);
 p.on('pageerror',e=>row.errors.push(e.message.slice(0,120)));
 await p.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),id=hosts[url.host];
  try{
   assert(id&&origins[id]===url.origin);
   if(req.method()==='POST'){
    assert.equal(url.href,lab+'/v1/chat/completions');
    const body=req.postDataJSON(),role=body.messages[0].content;
    const key=labels[/^You are the (.*?) archivist\./.exec(role)?.[1]];
    assert(key&&!row.calls[key]&&row.reads[key]?.end);
    assert(!/dropRecordV1|\\?"points\\?":/.test(req.postData()));
    const call=row.calls[key]={at:now()};
    if(profile)await pause(delays[key][4]);
    const reply=await gateway(new Request(url,{method:'POST',headers:{origin:lab,'content-type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:req.postData()}),
     'fixture',async()=>({allowed:true}),async()=>new Response('data: '+JSON.stringify({choices:[{index:0,delta:{content:'Verified.\nNEXT=timing'},finish_reason:null}]})+'\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}}));
    assert.equal(reply.status,200);call.end=now();
    return route.fulfill({status:200,headers:Object.fromEntries(reply.headers),body:await reply.text()});
   }
   assert.equal(req.method(),'GET');
   if(id!=='lab'){
    assert(Object.hasOwn(row.grants,id),'unapproved '+id);
    const [meta,primary,backup,transfer]=delays[id];
    if(profile&&configuration.test(url.pathname))await pause(meta);
    if(url.pathname==='/bridge/action-bridge.html'){
     const frames=row.bridges[id]??=[];
     const frame={at:now(),standby:url.search==='?standby=1'};
     frames.push(frame);
     // With routing enabled Chrome disables HTTP caching. Represent a warm
     // execution shell explicitly after a successful navigation.
     if(profile)await pause(frames.some(f=>f.end)?6:frames.length===1?primary:backup);
     frame.end=now();
    }
    if(url.pathname==='/record.json'){
     assert(!row.reads[id],'one GET per archive');
     const item=row.reads[id]={at:now(),inLab:req.frame()===p.mainFrame()};
     if(profile)await pause(transfer);
     if(mode==='aborted'&&id==='bay')await held.promise;
     item.end=now();
     if(mode==='mismatch'&&id==='bay'){
      return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':lab},
       contentType:'application/json',body:read(id,'record.json')+' '});
     }
    }
   }
   return staticFile(route,id,url);
  }catch(e){row.errors.push(e.message.slice(0,100));return route.abort().catch(()=>{})}
 });
 try{
  await p.goto(lab+'/');await p.click('#leadAI');began=Date.now();await p.click('#ns-send');
  for(let n=0;n<4;n++){
   const card=p.locator('.ns-consent:has([data-d=allow])').first();
   const id=hosts[(await card.locator('.ns-consent-sub').innerText()).split(' ')[0]];
   assert(sites[id]&&!Object.hasOwn(row.grants,id));
   row.grants[id]=now();await card.locator('[data-d=allow]').click();
  }
  if(mode==='aborted'){
   await p.waitForFunction(()=>document.querySelectorAll('#turnProgress [data-state="answer"]').length===3);
   await Promise.all([p.waitForEvent('load'),p.getByRole('button',{name:'Withdraw Bay'}).click()]);
   held.resolve();
   await p.click('#leadAI');
   assert.equal(await p.locator('#permissions button').count(),0);
  }
  await p.waitForSelector('#ns-newchat:enabled',{state:'attached'});
  row.elapsedMs=now();
  const answer=await p.locator('#ns-msgs').textContent();
  assert.deepEqual(row.errors,[]);
  if(profile){
   const facts=checkAnswer(await p.locator('#ns-msgs .ns-msg.bot:not(.ns-consent)').last().innerText());
   assert(Object.values(facts).every(Boolean));
   assert.equal(Object.keys(row.calls).length,4);
   assert.equal(await p.locator('#turnProgress [data-state=answer]').count(),4);
   assert.equal(await p.locator('#ns-msgs .ns-msg.bot:not(.ns-consent)').last().locator('a').count(),4);
  }else{
   assert.equal(Object.keys(row.calls).length,3);assert(!row.calls.bay);
   assert(!(await p.evaluate(()=>window.dropScene.archives().active.includes('bay'))));
   assert.doesNotMatch(answer||'',/1\.57886|76 seconds/);
  }
  for(const id of Object.keys(sites)){
   const file=row.reads[id],frames=row.bridges[id];
   assert(file&&frames?.length&&file.at>=row.grants[id]);
   assert(file.inLab);
   if(profile)assert(file.at<frames[0].end&&file.end>frames[0].at);
   if(row.calls[id])assert(row.calls[id].at>=file.end);
  }
  row.passed=true;console.log('PASS guide',mode,row.elapsedMs);
 }finally{held.resolve();await p.close()}
}

async function firstVisit(browser){
 for(const [width,height] of [[1400,900],[768,1024],[390,844],[320,670]]){
  const row={mode:'entry',width,height,errors:[],peers:[]};output.runs.push(row);
  const p=await browser.newPage({viewport:{width,height},isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce',serviceWorkers:'block'});
  try{
   p.setDefaultTimeout(8000);
   p.on('pageerror',e=>row.errors.push(e.message));
   await p.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url()),id=hosts[url.host];
    if(!id||req.method()!=='GET'){row.errors.push('unexpected request');return route.abort()}
    if(id!=='lab')row.peers.push(id);
    return staticFile(route,id,url);
   });
   const visible=async selector=>{
    const rect=await p.locator(selector).evaluate(el=>{
     const {x,y,width,height,bottom,right}=el.getBoundingClientRect();
     const hit=document.elementFromPoint(x+width/2,y+height/2);
     return {y:Math.round(y),visible:width>0&&height>0&&x>=0&&y>=0&&bottom<=innerHeight&&right<=innerWidth&&el.contains(hit)};
    });
    assert(rect.visible,width+' · obscured '+selector+' at '+rect.y);return rect.y;
   };
   const capture=async stage=>{
    if(process.env.ENTRY_SHOTS)await p.screenshot({path:path.join(process.env.ENTRY_SHOTS,'after'+width+'-'+stage+'.png')});
   };
   await p.goto(lab+'/');
   await p.waitForSelector('#leadAI');await p.evaluate(()=>document.fonts.ready);
   for(const q of ['#caseLead span','#openInquiry','#leadAI','#caseMore'])await visible(q);
   assert(await p.isHidden('#depthCompare'));await capture('entry');
   await p.click('#caseMore');await visible('#investigate');await visible('#here');
   for(const id of ['#sample','#jumpPeak','#modelLabel'])await visible(id);
   assert.match(await p.innerText('#depthCompare'),/56.01 cm[\s\S]*52.10 cm[\s\S]*0.0 cm/);
   await capture('depths');
   await p.click('#jumpPeak');await visible('#focusEvent button');
   assert.equal(await p.innerText('#time'),'10:29');
   assert.equal(await p.innerText('#at'),'10:28:44');
   assert.equal(await p.innerText('#observed'),'56.01 cm');
   await p.waitForTimeout(650);await capture('jump');await p.click('#focusEvent button');
   await p.click('#brand');
   await p.click('#leadAI');await visible('#draftPreview');await visible('#ns-send');
   assert.match(await p.inputValue('#ns-input'),/Beach 84th/);
   await capture('draft');await p.fill('#ns-input','My own question');
   await p.click('#closeAsk');await p.click('#leadAI');
   assert.equal(await p.inputValue('#ns-input'),'My own question');
   await p.fill('#ns-input','');await p.click('#closeAsk');
   assert.deepEqual(row.peers,[]);
   if(await p.isHidden('#caseExtra'))await p.click('#caseMore');await p.click('#investigate');
   await p.waitForFunction(()=>document.querySelector('#siteCount').textContent==='4/4');
   row.findingY=await visible('#decision');await visible('#askEvidence');
   assert.match(await p.textContent('#finding'),/1 min 16 s/);await capture('facts');
   await visible('#networkFinding');
   assert.match(await p.innerText('#networkFinding'),/order reversed/);
   for(const [year,station,minute] of [[2024,'bay','10:30'],[2024,'street','10:29'],[2023,'street','08:55'],[2023,'bay','08:42']]){
    await p.click('#networkFinding button[data-year="'+year+'"][data-station="'+station+'"]');
    assert(await p.isHidden('#network'));assert.equal(await p.innerText('#eventPin'),String(year));
    assert.equal(await p.innerText('#time'),minute);
    const scene=await p.evaluate(()=>window.dropScene.read());
    assert.equal(scene.date,'2024-09-20');assert.equal(scene.cell,81);
    assert.equal(scene.settings.rain,0);assert.equal(scene.time,minute);
    if(year===2023)assert.match(await p.innerText('#focusEvent'),/2023 peak only.*2024 model/);
    if(year===2023&&station==='bay'){await p.waitForTimeout(450);await capture('aligned')}
    await p.click('#links');
   }
   await p.click('#netClose');await p.click('#askDrop');
   row.inputY=await visible('#ns-input');await visible('#ns-send');await capture('ask');
   await p.click('#closeAsk');await p.click('#links');await p.click('#askEvidence');
   assert.match(await p.inputValue('#ns-input'),/sampling interval/);
   await visible('#ns-input');assert(await p.isHidden('#network'));
   assert.equal(await p.evaluate(()=>window.dropAiPermCount()),0);
   await p.click('#closeAsk');await p.click('#links');await p.click('#allow-bay');
   assert.equal(await p.textContent('#networkFinding'),'');
   assert.equal(await p.textContent('#eventPin'),'');
   assert(await p.isHidden('#askEvidence'));assert(!/apart/.test(await p.textContent('#finding')));
   assert.deepEqual(row.peers.sort(),Object.keys(sites).sort());assert.deepEqual(row.errors,[]);
   row.passed=true;console.log(width,'PASS finding/input',row.findingY,row.inputY);
  }finally{await p.close()}
 }
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--disable-background-networking','--renderer-process-limit=2']});
 try{
  if(process.argv.includes('--city-check')){
   assert(!published&&!replay);
   for(const mode of ['hk'])await test(browser,mode,false,'latency');
   for(const scenario of ['missing','damaged','deny','edited','revoke','switch'])await test(browser,'hk',false,scenario);
   return;
  }
  if(process.argv.includes('--guide-check')){
   assert(!published&&!replay);
   for(const mode of ['latency','mismatch','aborted'])await guideCheck(browser,mode);
   return;
  }
  if(process.argv.includes('--water-check')){
   assert(!published&&!replay);
   for(const mode of ['water-decline','water-allow','water-outage','water-edited','water-typed'])await sampleCheck(browser,mode);
   return;
  }
  if(process.argv.includes('--sample-check')){
   assert(!published&&!replay);
   for(const mode of ['accepted','denied','stale','slow-discovery'])await sampleCheck(browser,mode);
   return;
  }
  if(process.argv.includes('--entry-only')){assert(!published&&!replay);await firstVisit(browser);return}
  if(bridgeTest){await test(browser,'hk');await test(browser,'hk',true);return}
  if(speedOnly){await test(browser,'full');return}
  if(twoGuides){
   // Exactly one investigation per city. A failure in one must not repeat
   // it or prevent the other. Never send the separate withdrawal question.
   const errors=[];
   for(const mode of ['full','hk'])try{await test(browser,mode)}catch(e){console.error(mode,e.message.slice(0,260),e.stack?.split('\n').find(s=>s.includes('at test (')));errors.push(e)}
   if(errors.length)throw new AggregateError(errors,'Guide checks failed');
   return;
  }
  if(!live&&!replay&&!process.argv.includes('--city-only'))await slowManualAndTrial(browser);
  if(process.argv.includes('--trial-only'))return;
  if(!live&&!replay)await switchCases(browser);
  if(process.argv.includes('--city-only'))return;
  for(const mode of replay?['serial','parallel']:published?['manual','full','storm','hk']:['hk','manual','full','deny','outage','slow','timeout','mixed','forecast','storm','withdraw','links'])await test(browser,mode)}
 finally{await browser.close();fs.writeFileSync(process.env.RELEASE_REPORT||path.join(__dirname,'../conformance/'+(replay?'timing-replay':live?'public-guest':publicScripted?'public-scripted-model':'static-scripted')+'.json'),JSON.stringify(output,null,2)+'\n')}
})().catch(e=>{console.error(e.message,e.stack?.split('\n').slice(-3));process.exitCode=1});
