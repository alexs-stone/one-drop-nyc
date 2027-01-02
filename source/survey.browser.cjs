// All origins resolve to the local production build. No model calls.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const origins=require('../deploy/prod-origins.json');
const byOrigin=new Map(Object.entries(origins).map(([key,value])=>[value,key]));
const build=path.resolve(__dirname,'../dist');

async function check(browser,width){
 const mobile=width<760;
 const p=await browser.newPage({viewport:{width,height:mobile?812:920},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[],reads=[];let damage=width===320;
 p.on('pageerror',err=>errors.push(err.message));p.setDefaultTimeout(8500);
 await p.context().route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),id=byOrigin.get(u.origin);
  if(req.method()!=='GET'||!id){errors.push(u.pathname);return route.abort()}
  const file=path.join(build,id,u.pathname==='/'?'index.html':u.pathname);
  if(u.pathname==='/cases.json'){
   reads.push(id);
   const data=JSON.parse(fs.readFileSync(file,'utf8'));
   if(damage)data.hk.maxima=data.hk.maxima.replace('212','999');
   return route.fulfill({json:data,headers:{'access-control-allow-origin':origins.lab}});
  }
  return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404});
 });
 const shot=async name=>{
  if(process.env.WTS_SHOTS)await p.screenshot({path:path.join(process.env.WTS_SHOTS,'survey-'+width+'-'+name+'.png')});
 };
 const snap=()=>p.evaluate(()=>window.atlas.snapshot());
 const download=async()=>{
  await p.click('#caseTest');const file=p.waitForEvent('download');await p.click('#caseSave');
  const text=fs.readFileSync(await (await file).path(),'utf8');await p.keyboard.press('Escape');return text;
 };
 try{
  await p.goto(origins.lab+'/#wts=1.4.52.5.1581.70.15.0.50.60.1.1.0');await p.waitForSelector('#caseSurvey');
  const before=await snap();assert.equal(before.city,'hk');
  await shot('entry');
  await p.click('#caseSurvey');await p.waitForSelector('#depthRead');
  assert.deepEqual(reads,[]);assert.equal(await p.locator('#depthList').count(),0);
  await p.click('#depthRead');
  if(damage){
   await p.waitForFunction(()=>document.querySelector('#depthStatus')?.textContent.includes('Retry'));
   assert.deepEqual((await snap()).read,[]);assert.equal(await p.locator('#depthMap').count(),0);
   damage=false;await p.click('#depthRead');
  }
  await p.waitForSelector('#depthMap');
  assert.equal(await p.locator('#depthMap [data-survey-id]').count(),22);
  assert.equal(await p.locator('#depthList [data-row]').count(),25);
  assert.equal(await p.locator('#depthList [aria-pressed=true]').count(),1);
  assert.match(await p.innerText('#depthDetail'),/Survey #9[\s\S]*82 cm/);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('#depthDialog').scrollWidth<=document.querySelector('#depthDialog').clientWidth+1));
  assert(await p.isVisible('.depthCredit a'));
  await shot('nearest');
  await p.click('#depthZoom');assert.match(await p.textContent('#depthMap'),/25 m/);
  await p.click('#depthZoom');assert.match(await p.textContent('#depthMap'),/100 m/);
  await p.click('#depthHigh');assert.match(await p.innerText('#depthDetail'),/Survey #24[\s\S]*212 cm/);
  await p.click('#depthList [data-row="19"]');assert.match(await p.innerText('#depthDetail'),/42 cm[\s\S]*75 cm/);
  await p.click('#depthDetail [data-row="20"]');assert.match(await p.innerText('#depthDetail'),/Survey #20[\s\S]*75 cm/);
  await shot('overlap');
  await p.locator('#depthMap [data-survey-id="8"]').click();assert.match(await p.innerText('#depthDetail'),/Survey #8/);
  await p.click('#depthNear');assert.match(await p.innerText('#depthDetail'),/82 cm/);
  await p.keyboard.press('Escape');
  assert.deepEqual(await snap(),{...before,read:['street']});
  const report=await download();
  assert.match(report,/1\/4/);assert.match(report,/zenodo.org\/records\/15226732/);
  assert.equal(report.match(/^\d+ \| \d+ \| \d+ \| \d+$/gm).length,25);
  assert.match(report,/24 \| 838032 \| 822547 \| 212/);
  await p.click('#caseTest');await p.click('#caseTiming');await p.click('#caseTest');await p.click('#studySurvey');
  assert.match(await p.innerText('#depthDetail'),/82 cm/);
  await p.click('#depthHigh');await p.click('#depthMove');assert.notEqual((await snap()).cell,before.cell);
  await p.click('#caseUndo');assert.equal((await snap()).cell,before.cell);
  await p.click('#caseEvidence');await p.click('#caseRecords [data-archive=street]');
  const stale=JSON.parse(fs.readFileSync(path.join(build,'street','cases.json'),'utf8')).hk;
  assert.deepEqual(await p.evaluate(record=>{
   const atlas=window.atlas;
   window.postMessage({type:'drop:archive',key:'street',payload:{caseId:'hk',record}},location.origin);
   return [typeof atlas.receive,typeof atlas.takeArchiveReceiver];
  },stale),['undefined','undefined']);
  assert.deepEqual((await snap()).read,[]);
  assert.doesNotMatch(await download(),/zenodo|212 cm|LONG & DUAN|FIELD SURVEY/i);
  await p.click('#caseSurvey');await p.waitForSelector('#depthRead');
  assert.doesNotMatch(await p.innerText('#depthDialog'),/212 cm|Survey #/);
  assert.deepEqual(reads,width===320?['street','street']:['street']);assert.deepEqual(errors,[]);
  console.log('PASS',width,'survey consent, 22 locations, 25 rows, shared coordinates, report, timing, undo, removal');
 }finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--disable-background-networking','--renderer-process-limit=2']});
 try{for(const w of [1440,375,320])await check(b,w)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
