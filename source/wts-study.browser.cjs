// Exercise the built offline file with no model, internet access or system clipboard.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
const app=pathToFileURL(path.resolve(__dirname,'../One-Drop-Lab.html')).href;
async function run(browser,mobile){
 const p=await browser.newPage({viewport:mobile?{width:375,height:813}:{width:1440,height:926},reducedMotion:'reduce',hasTouch:mobile,isMobile:mobile});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
 await p.context().setOffline(true);
 await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.copied=t}}}));
 const snap=()=>p.evaluate(()=>window.atlas.snapshot());
 const shot=async key=>{
  if(process.env.WTS_SHOTS)await p.screenshot({path:path.join(process.env.WTS_SHOTS,key+(mobile?'-phone':'')+'.png')});
 };
 try{
  await p.goto(app);await p.waitForFunction(()=>window.atlas);
  assert.deepEqual(await p.locator('#city option').allTextContents(),['New York','Hong Kong']);
  await p.selectOption('#city','hk');
  await p.waitForSelector('#caseStreet',{state:'attached'});
  await p.waitForTimeout(320);await shot('district');
  assert.equal(await p.locator('#caseStreet option').count(),16);
  const before=await snap();
  await p.click('#caseTest');await shot('experiment');
  assert.match(await p.innerText('#caseTrial'),/Front-loaded/);
  await p.click('#caseTiming');assert.equal((await snap()).depthCm,30.3);
  await p.click('#caseUndo');assert.equal((await snap()).depthCm,before.depthCm);
  await p.click('#caseTest');await p.click('#studyFill');
  assert.equal((await snap()).storageM3,47000);assert.equal((await snap()).time,'00:37 HKT');
  await p.click('#caseUndo');assert.equal((await snap()).minute,52);
  for(let i=0;i<16;i++){
   await p.selectOption('#caseStreet',String(i));
   const s=await snap();assert.equal(s.cell,i*7+4);
   assert.equal(await p.textContent('#caseName'),s.place);
  }
  await p.click('#caseViews [data-view=slice]');
  await p.locator('#caseDistance').fill('7');
  const last=await snap();assert.equal(last.cell,112);
  await p.click('#caseTest');assert.match(await p.innerText('#caseTrial'),/no water from here/i);await p.click('#caseApply');
  assert.equal((await snap()).depthCm,last.depthCm);
  await p.click('#caseViews [data-view=street]');
  await p.locator('#caseStage').scrollIntoViewIfNeeded();await p.waitForTimeout(220);await shot('street');
  await p.click('[data-archive=rain]');await p.click('[data-archive=street]');
  await p.click('[data-archive=street]');assert.deepEqual((await snap()).read,['rain']);
  await p.click('#caseTest');
  const download=p.waitForEvent('download');await p.click('#caseSave');
  const file=await download;
  const report=fs.readFileSync(await file.path(),'utf8');
  assert.match(report,/cell 112/);assert.match(report,/1\/4/);assert.match(report,/158.1 mm/);assert.doesNotMatch(report,/figure346|4176CD|legco/);
  await p.click('#caseShare');const link=await p.evaluate(()=>window.copied);
  const state=await snap();
  assert.match(link,/#wts=[0-9.]+$/);
  await p.goto('about:blank');await p.goto(link);await p.waitForFunction(()=>window.atlas);
  const actual=await snap();assert.deepEqual(actual.read,[]);
  for(const k of ['place','cell','minute','view','settings','depthCm','storageM3'])assert.deepEqual(actual[k],state[k],k);
  await p.selectOption('#city','ny');await p.selectOption('#city','hk');assert.equal((await snap()).cell,112);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.goto('about:blank');await p.goto(app+'#wts=1.bad');
  await p.waitForSelector('.replayError');assert.equal((await snap()).city,'ny');
  assert.deepEqual(errors,[]);console.log('PASS',mobile?'phone':'desktop','all 16 sections, timing, undo, controls, export, cold replay, invalid link');
 }finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--enable-unsafe-swiftshader','--renderer-process-limit=1']});
 try{await run(b,false);await run(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
