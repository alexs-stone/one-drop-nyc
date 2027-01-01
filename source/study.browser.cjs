// Offline integration with the actual compiled Pages trees. No model traffic.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../dist'),origins=require('../deploy/prod-origins.json'),lab=origins.lab;
const types={html:'text/html',mjs:'text/javascript',js:'text/javascript',css:'text/css',json:'application/json',woff2:'font/woff2',webp:'image/webp'};
const dir=process.env.STUDY_SHOTS;
async function check(browser,width){
 const p=await browser.newPage({viewport:{width,height:width>600?960:800},serviceWorkers:'block',reducedMotion:'reduce'});
 const errors=[],gets=[];
 const shot=async label=>{if(dir)await p.screenshot({path:path.join(dir,'study-'+width+'-'+label+'.png')})};
 p.setDefaultTimeout(9000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.context().route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url()),id=Object.keys(origins).find(k=>origins[k]===u.origin);
  if(!id||req.method()!=='GET'){errors.push('unexpected traffic');return r.abort()}
  const file=u.pathname==='/'?'index.html':u.pathname.slice(1),target=path.resolve(root,id,file);
  if(!target.startsWith(path.join(root,id)+'/')||!fs.existsSync(target))return r.fulfill({status:404});
  gets.push([id,file]);return r.fulfill({path:target,headers:{'Access-Control-Allow-Origin':'*'},contentType:types[path.extname(file).slice(1)]});
 });
 try{
  await p.goto(lab+'/');
  await p.waitForSelector('#leadChallenge');
  await shot('entry');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  assert(!gets.some(([id])=>id!=='lab'));
  await p.click('#leadChallenge');
  await p.waitForSelector('#missingTest[open]');
  assert.deepEqual([...new Set(gets.map(([id])=>id))].sort(),['bay','lab','street']);
  await p.click('#omit-street');
  assert.match(await p.innerText('#testHeadline'),/Bay first by 868/);
  await p.click('#restoreTest');await p.click('#cadenceBox>summary');
  await p.click('#tryPhase');assert.equal(await p.inputValue('#phase'),'1');
  assert.match(await p.innerText('#phaseResult'),/Bay first by 284 s.*Reversed/);
  assert.match(await p.innerText('#phaseLegend'),/Street first 5.*Bay first 7/);
  await p.click('#earlierPhase');assert.match(await p.innerText('#phaseResult'),/Street first by 76 s/);
  await p.focus('#phase');await p.keyboard.press('ArrowRight');
  assert.match(await p.innerText('#boundary'),/08:31/);
  await p.locator('#phasePanel').evaluate(el=>el.scrollIntoView({block:'center'}));await shot('phase');
  assert.equal(await p.evaluate(()=>window.dropAiPermCount?.()||0),0);
  await p.click('#netClose');
  await p.evaluate(()=>window.dropScene.set({site:'86th',time:'10:54',reference:true}));
  if(await p.isHidden('#caseExtra'))await p.click('#caseMore');await p.click('#sample');
  assert.equal(await p.evaluate(()=>window.dropScene.read().site),'84th');
  assert.match(await p.innerText('#pairedDepth'),/10:59:12[\s\S]*52.10 cm[\s\S]*10:54/);
  assert.match(await p.innerText('#details'),/5m 12s later/);
  await shot('pair');
  assert(await p.locator('#pairedDepth').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await p.click('#close');
  await p.goto('about:blank');
  gets.length=0;
  await p.goto(lab+'/#playground');await p.waitForSelector('#toolBench[open]');
  assert(!gets.some(([id,f])=>id!=='lab'||f.startsWith('open/')));
  for(const name of ['test_sample_sensitivity','get_flood_evidence','compare_peak_times','compare_drainage_scenario']){
   await p.selectOption('#whichTool',name);await p.click('#runTool');await p.waitForSelector('#toolRaw');
   const value=JSON.parse(await p.textContent('#toolJson'));assert.match(await p.innerText('#toolRequests'),/GET https:.*open\/v1\/.*json/);
   assert(await p.locator('#toolBench').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   if(name==='test_sample_sensitivity'){
    assert.equal(value.trial.deltaSeconds,868);await shot('tool');
    await p.selectOption('#toolStation','bay');await p.click('#runTool');await p.waitForSelector('#toolRaw');
    assert.equal(JSON.parse(await p.textContent('#toolJson')).trial.deltaSeconds,284);
    await p.fill('#toolTime','10:31:00');await p.click('#runTool');await p.waitForFunction(()=>!document.querySelector('#runTool').disabled);
    assert.match(await p.textContent('#toolSummary'),/No matching/);assert.equal(await p.textContent('#toolJson'),'');
   }else if(name==='get_flood_evidence')assert.equal(await p.locator('#toolViz circle').count(),103);
   else if(name==='compare_peak_times')assert.deepEqual(value.pairs.map(x=>x.deltaSeconds),[-76,805]);
   else assert.equal(value.deltaFromReferenceCm,0.2);
  }
  await p.click('#toolScene');assert.equal(await p.evaluate(()=>window.dropScene.read().cell),82);
  assert.equal(await p.evaluate(()=>window.dropScene.read().depthCm),44.4);
  assert(!gets.some(([id])=>id!=='lab'));if(await p.isHidden('#caseExtra'))await p.click('#caseMore');await p.click('#investigate');
  await p.waitForFunction(()=>document.querySelector('#siteCount').textContent==='4/4');
  await p.click('#missingTest>summary');await p.click('#omit-street');
  assert.match(await p.innerText('#coverage'),/11m 33s.*15m 44s/);
  await p.click('#cadenceBox>summary');await p.selectOption('#cadence','12');await p.click('#laterPhase');await p.check('#guide');
  await p.waitForSelector('#cadencePlot polyline');
  assert.equal(await p.locator('#cadencePlot polyline').count(),2);
  assert.equal(await p.inputValue('#omitRow'),'street/10:28:44');
  await p.locator('#cadenceBox').evaluate(el=>el.scrollIntoView({block:'center'}));await shot('cadence');
  const caption=await p.textContent('#cadenceText');
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#reportDownload')]);
  const html=fs.readFileSync(await download.path(),'utf8');
  assert.match(html,/868 s/);assert.match(html,/284 s/);assert.match(html,/54\.31/);
  assert.match(html,/12 min bins/);assert.match(html,/08:31 EDT/);assert.match(html,/#queens=2,/);assert.match(html,/Cell 82/);assert.doesNotMatch(html,/<script|iframe|chat\/completions|NEXT=/i);
  const href=html.match(/href="([^"]+#queens=[^"]+)"/)[1];
  if(width>600){
   if(dir)await download.saveAs(path.join(dir,'Queens-study.html'));
   const offline=await browser.newPage({javaScriptEnabled:false});
   await offline.context().setOffline(true);await offline.setContent(html);
   const pdf=await offline.pdf({format:'A4'});
   assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,1);
   await offline.close();
  }
  await p.click('#restoreTest');assert(await p.isHidden('#askTest'));assert.equal(await p.inputValue('#cadence'),'0');
  await p.click('#allow-bay');assert(await p.isHidden('#reportDownload'));assert.equal(await p.textContent('#coverage'),'');
  gets.length=0;await p.goto('about:blank');await p.goto(href);
  await p.waitForSelector('#resumeStudy');assert(await p.isDisabled('#resumeApply'));
  assert(!gets.some(([id])=>id!=='lab'));
  await p.click('#allow-street');await p.click('#allow-bay');await p.click('#resumeApply');
  assert.equal(await p.inputValue('#omitRow'),'street/10:28:44');
  assert.equal(await p.textContent('#cadenceText'),caption);assert.equal(await p.evaluate(()=>window.dropScene.read().depthCm),44.4);
  assert.equal(await p.evaluate(()=>window.dropAiPermCount?.()||0),0);
  assert.deepEqual(errors,[]);console.log('PASS',width,'public tools, controls, omissions, offline report, replay, withdrawal');
 }catch(e){console.log(errors.slice(0,2));await shot('error');throw e}finally{await p.close()}
}
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--renderer-process-limit=2']});
 try{for(const w of [1440,390,320])await check(b,w)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
