// Offline, including shader compilation. Run after the source build.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const app=pathToFileURL(path.resolve(__dirname,'../One-Drop-Lab.html')).href;
async function run(browser,mobile){
 const errors=[];
 const p=await browser.newPage({viewport:mobile?{width:360,height:810}:{width:1420,height:910},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'});
 p.setDefaultTimeout(9000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
 await p.context().setOffline(true);
 const snap=()=>p.evaluate(()=>window.atlas.snapshot());
 const view=async name=>{
  await p.click('#caseViews [data-view='+name+']');
  await p.waitForSelector('#caseViews [data-view='+name+'][aria-pressed=true]');
 };
 const slide=(id,v)=>p.locator('#'+id).evaluate((el,x)=>{
  el.value=x;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
 },v);
 try{
  await p.goto(app);await p.waitForFunction(()=>window.atlas);
  const nyState=()=>p.evaluate(()=>[document.querySelector('#time').textContent,...[...document.querySelectorAll('#sliders input')].map(el=>el.value)]);
  const ny=await nyState(),saved={};
  for(const city of ['hk','york']){
   await p.selectOption('#city',city);await p.waitForSelector('#caseMap');
   const start=await snap(),hk=city==='hk';
   assert.equal(start.rendering,'3D');assert.equal(start.place,hk?'Lung Cheung Rd':'Foss bank');
   assert.equal(start.time,hk?'23:52 HKT':'19:12 GMT');
   assert.equal(start.depthCm,start.referenceCm);
   assert.equal(await p.locator('#caseImage').count(),0);
   assert.equal(await p.locator('#caseFactors input').count(),hk?6:4);
   assert.equal(await p.locator('#casePresets button').count(),3);
   assert.equal(await p.locator('#caseSites button').count(),4);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.equal(start.settings.useGauges,true);
   if(hk){
    assert.deepEqual([start.east,start.north],[838190,822515]);
    assert.equal(start.settings.storage,false);assert.equal(start.storageM3,0);
    const peer=await p.evaluate(()=>window.atlas.action('compare',{caseCity:'hk',storage:true}));
    assert(peer.ok&&peer.depthCm<start.depthCm&&peer.storageM3>0);
    assert.deepEqual(await snap(),start);
    await p.click('#choices button:last-child');assert.equal((await snap()).depthCm,peer.depthCm);
    await slide('caseMinute',120);assert.equal((await snap()).storageM3,47000);
    assert.equal((await snap()).spillM3,4255);assert.match(await p.textContent('#tankState'),/Full/);
    await slide('case-diversion',0);const zero=await snap();assert.equal(zero.storageM3,0);
    assert.equal(zero.depthCm,zero.referenceCm);
    await slide('case-area',10);await slide('case-diversion',60);assert((await snap()).storageM3<47000);
    await p.click('#caseReset');assert.deepEqual(await snap(),start);
    await p.locator('#caseStage').scrollIntoViewIfNeeded();
    await p.waitForFunction(()=>[...document.querySelectorAll('#casePins button')].every(b=>b.style.left&&b.getBoundingClientRect().width));
    for(const btn of await p.locator('#casePins button').all()){
     assert(await btn.evaluate(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),'district pin is covered '+await btn.textContent()+' '+await btn.evaluate(b=>{const r=b.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.outerHTML.slice(0,80)}));
    }
   }
   const reading=await p.textContent('#stationReading');
   assert.match(reading,hk?/No total/:/Between samples/);
   await p.click('#forcing button:last-child');
   assert.notEqual((await snap()).depthCm,start.depthCm);
   assert.equal(await p.textContent('#stationReading'),reading);
   await p.click('#caseUndo');assert.deepEqual((await snap()).settings,start.settings);
   await p.click('#stationOpen');
   assert(await p.isVisible('#stationDialog'));
   assert.equal(await p.locator('#stationSamples tbody tr').count(),hk?2:9);
   assert(await p.locator('#stationDialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   const point=await p.textContent('#surveyReadout');
   await p.focus('#surveyGrid');await p.keyboard.press('ArrowLeft');
   assert.notEqual(await p.textContent('#surveyReadout'),point);
   assert.match(await p.textContent('#surveyReadout'),hk?/HKPD/:/ODN/);
   await p.click('#stationSamples [data-time="60"]');
   assert.equal((await snap()).minute,60);assert(!await p.isVisible('#stationDialog'));
   assert.match(await p.textContent('#stationReading'),hk?/158.1 mm/:/9.257.*8.928/);
   await slide('caseMinute',start.minute);
   await p.click('#caseTest');await p.click('#caseApply');
   assert.notEqual((await snap()).depthCm,start.depthCm);
   await p.click('#caseUndo');assert.equal((await snap()).depthCm,start.depthCm);
   for(const [i,button] of (await p.locator('#caseSites button').all()).entries()){
    await button.click();
    const now=await snap();
    assert.equal(now.place,await button.locator('span').textContent());
    assert.equal(now.depthCm,parseFloat(await button.locator('b').textContent()));
   }
   await p.locator('#caseSites button').first().click();
   await slide('caseMinute',hk?60:30);
   assert.equal((await snap()).time,hk?'00:00 HKT':'18:30 GMT');
   await p.click('#casePlay');await p.waitForFunction(m=>window.atlas.snapshot().minute>m,hk?60:30);await p.click('#casePlay');
   await slide('caseMinute',start.minute);
   await slide(hk?'case-drain':'case-pumps',0);
   assert((await snap()).depthCm>start.depthCm);
   await p.click('#caseReset');await view('district');
   assert.equal(await p.locator('#casePins button:visible').count(),4);
   const r=await p.locator('#caseMap').boundingBox();
   await p.mouse.move(r.x+r.width*.55,r.y+r.height*.57);
   const over=await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.outerHTML.slice(0,50),[r.x+r.width*.55,r.y+r.height*.57]);
   await p.mouse.wheel(0,-1950);
   await p.waitForTimeout(300);
   if((await snap()).view!=='stack')console.log('Wheel target',over,(await snap()).view,errors);
   await p.waitForSelector('#caseStrata:visible');
   assert.equal((await snap()).view,'stack');
   await slide('caseGap',45);assert.equal((await snap()).spacing,4.5);
   for(const b of await p.locator('#caseToggles button').all())await b.click();
   assert.deepEqual((await snap()).layers,[false,false,false,false]);
   for(const b of await p.locator('#caseToggles button').all())await b.click();
   await view('slice');await slide('caseDistance',6);assert.notEqual((await snap()).cell,start.cell);
   await view('life');await p.locator('#caseMap').focus();
   const a=(await snap()).walker;
   if(mobile){
    const r=await p.locator('#caseStick').boundingBox();
    await p.mouse.move(r.x+30,r.y+29);await p.mouse.down();await p.mouse.move(r.x+58,r.y+30);
   }else await p.keyboard.down('w');
   await p.waitForFunction(a=>{const b=window.atlas.snapshot().walker;return Math.hypot(b.x-a.x,b.y-a.y)>.4},a);
   if(mobile)await p.mouse.up();else await p.keyboard.up('w');
   await p.waitForTimeout(140);
   const before=await snap();
   const invalid=await p.evaluate(city=>window.atlas.action('set',{caseCity:city==='hk'?'york':'hk',cell:7}),city);
   assert.equal(invalid.ok,false);assert.deepEqual(await snap(),before);
   await p.click('#caseReset');await slide('caseMinute',81);
   saved[city]=await snap();
   console.log('PASS',city,mobile?'mobile':'desktop','3D, controls, site values, clock, cut, layers, walking, isolation');
  }
  for(const city of ['hk','york']){
   await p.selectOption('#city',city);assert.deepEqual(await snap(),saved[city]);
  }
  await p.selectOption('#city','ny');
  assert.deepEqual(await nyState(),ny);
  assert.deepEqual(errors,[]);
 }finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--enable-unsafe-swiftshader','--renderer-process-limit=1']});
 try{await run(b,false);await run(b,true)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
