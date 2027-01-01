const assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),{resolve}=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const {serve}=await import('../serve.mjs');
 const {summary}=await import('./summary.mjs');
 assert(!summary({street:{time:'35:00:00',peakCm:14},bay:{time:'10:40:00',highM:5}}).heading.includes('apart'));
 assert.equal(summary({street:{time:'10:30:00',peakCm:1},bay:{time:'10:28:44',highM:1}}).heading,'20 Sep 2024 · Sample peaks 1 min 16 s apart');
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--disable-background-networking','--renderer-process-limit=1']});
 let app;
 try{
 for(const live of [false,true]){
   if(live)app=await serve();
   const p=await b.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});
   p.setDefaultTimeout(7500);
   const requests=[],errors=[];
   p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.resourceType()==='document'||(live&&!r.url().startsWith(app.reader+'/')))requests.push(r.url())});
   p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,180))});
   if(!live)await p.context().setOffline(true);
   const home=live?app.reader+'/':pathToFileURL(resolve(__dirname,'../One-Drop-Lab.html')).href;
   await p.goto(home);await p.click('#links');
   const wait=n=>p.waitForFunction(n=>document.getElementById('siteCount').textContent===n+'/4',n);
   const count=()=>p.innerText('#siteCount');
   const boundary=async()=>{try{await wait(4)}catch(e){console.log(await p.innerText('#network'),requests,errors);throw e}};
   const shot=n=>p.screenshot({path:resolve(__dirname,'../screens/'+n+'.png')});
   const finding=()=>p.innerText('#finding');
   assert.equal(await count(),'0/4');assert.deepEqual(requests,[home]);
   const curve=await p.getAttribute('#curve','d');
   await p.click('#allow-street');await wait(1);
   assert.ok((await p.innerText('#result-street')).includes('56.01'));
   assert.equal(requests.length,2);assert(!(await finding()).includes('apart'));
   await p.click('#allow-bay');await wait(2);
   assert.equal(await finding(),'20 Sep 2024 · Sample peaks 1 min 16 s apart');
   await p.click('#connectAll');await boundary();
   assert.equal(requests.length,5);
   if(live){
    assert.equal(new Set(requests.map(s=>new URL(s).origin)).size,5);
    assert.deepEqual(new Set(requests.slice(1)),new Set(Object.values(app.sites).map(x=>x+'/embed.html')));
   }else assert(requests.every(u=>u.startsWith('file:')));
   assert.equal(await p.locator('iframe').count(),0);
   if(live)await shot('17-network');
   const prior=await p.innerText('#now-bay');
   await p.locator('#seek').evaluate(e=>{e.value=0;e.dispatchEvent(new Event('input'))});
   assert.notEqual(await p.innerText('#now-bay'),prior);
   assert((await p.innerText('#now-street')).includes('08:33:17'));
   if(live){
    await p.click('#networkFinding button[data-year="2023"][data-station="street"]');
    assert.equal(await p.innerText('#eventPin'),'2023');await p.click('#links');
   }
   await p.click('#allow-bay');await wait(3);
   if(live){
    assert.equal(await p.textContent('#networkFinding'),'');
    assert.equal(await p.innerText('#eventPin'),'2023');
   }
   assert(!(await finding()).includes('apart'));
   assert(!(await p.innerText('#network')).includes('1.58 m'));
   assert.equal(await p.getAttribute('#curve','d'),curve);
   await p.click('#toPeak');assert.equal(await p.innerText('#time'),'10:29');
   await p.click('#links');await p.click('#removeAll');await wait(0);
   assert(!(await p.innerText('#network')).includes('56.01'));
   if(live){
    await p.route(app.sites.bay+'/**',async route=>{await new Promise(r=>setTimeout(r,400));await route.continue().catch(()=>{})});
    await p.click('#allow-bay');await p.click('#allow-bay');await p.waitForTimeout(600);
    assert.equal(await count(),'0/4');assert.equal(await p.locator('iframe').count(),0);
    await p.unroute(app.sites.bay+'/**');
    await new Promise(r=>app.servers[1].close(r));await p.click('#connectAll');
    await wait(3);await p.waitForSelector('#allow-bay:text("Retry")');
    assert(!(await finding()).includes('apart'));
    assert((await p.innerText('#result-bay')).includes('Unavailable'));
    console.log('PASS delayed reply discarded, Water site stopped, other three connected, timing finding absent');
   }
   assert.deepEqual(errors,[]);await p.close();
   console.log('PASS',live?'5 loopback HTTP origins':'file and four independent offline documents','opt-in, peak comparison, clock binding, withdrawal, unchanged simulated curve');
 }
 }finally{app?.close();await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
