// Non-model visitor path on a running instance. Every outgoing request is checked.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const {origins,sites}=await import('../agent/origins.mjs');
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--disable-background-networking','--renderer-process-limit=1']});
 try{
  for(const [id,base] of Object.entries(origins)){
   const p=await b.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'});
   const visited=new Set(),errors=[];
   p.setDefaultTimeout(9500);
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',route=>{
    const {protocol,origin}=new URL(route.request().url());
    if(/^https?:$/.test(protocol)){
     visited.add(origin);
     if(!Object.values(origins).includes(origin))return route.abort()
    }
    return route.continue()
   });
   await p.goto(base);await p.click('#askDrop');await p.waitForSelector('#ns-key');
   assert.equal(await p.locator('#ns-key').inputValue(),'');
   await p.click('#geminiSetup');
   assert(await p.locator('#ns-key').evaluate(key=>key.matches(':focus')));
   assert.equal(await p.inputValue('#ns-router'),'https://generativelanguage.googleapis.com/v1beta/openai');
   await p.locator('#investigator').evaluate(el=>el.scrollTop=0);
   assert.deepEqual([...visited],[base]);
   if(id==='lab'){
    if(!await p.isVisible('#sceneCommand'))await p.click('#localTools summary');await p.click('#sceneForm button');await p.click('#readAll');
    await p.waitForFunction(()=>document.querySelector('#siteCount').textContent==='4/4');
    assert.deepEqual(visited,new Set([base,...Object.values(sites)]));
    assert.match(await p.innerText('#caseTitle'),/1 min 16 s/);
    assert.match(await p.innerText('#liveSamples'),/52\.10 cm at 10:59:12/);
    assert.equal(await p.locator('#permissions button').count(),0);
    await p.screenshot({path:path.join(__dirname,'../screens/visitor.png')});
    await p.click('#goRecords');await p.click('#allow-bay');await p.click('#askDrop');
    assert(!/apart/.test(await p.textContent('#caseTitle')));
    await p.click('#closeAsk');
   }else{
    assert.match(await p.innerText('#agent-app'),/1 website actions? connected/);
    await p.click('#closeAsk');assert(await p.isVisible('#value'));
   }
   assert.deepEqual(errors,[]);await p.close();
   console.log('PASS',id,'standalone chat and no-key visitor controls, no external requests');
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
