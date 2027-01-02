const {chromium}=require('playwright'),assert=require('node:assert/strict');
const live=process.argv.includes('--live');
const root=live?require('../deploy/prod-origins.json').lab:'http://127.0.0.1:49731';
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--enable-unsafe-swiftshader','--renderer-process-limit=1']});
 try{
 const p=await b.newPage({viewport:{width:1400,height:930},reducedMotion:'reduce'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
 const shot=async name=>p.screenshot({path:'screens/'+(live?'public-':'')+name+'.png'});
 if(!live)await p.route('https://onedrop-street.pages.dev/**',r=>r.fulfill({path:'archive-kit/'+new URL(r.request().url()).pathname.slice(1),headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json'}));
 await p.goto(root);await p.waitForFunction(()=>window.dropScene);await p.waitForTimeout(750);await shot('ny');
 if(await p.isHidden('#caseExtra'))await p.click('#caseMore');await p.click('#sample');await p.locator('#nearbySample').waitFor();
 assert.match(await p.innerText('#details'),/56.01 cm.*recorded peak[\s\S]*52.10 cm[\s\S]*0.0 cm.*simulation[\s\S]*no reverse flow/);
 await p.click('#close');
 const before=await p.evaluate(()=>window.dropScene.read());assert(before.nearestInlet.id.startsWith('CB'));
 if(await p.isHidden('#caseExtra'))await p.click('#caseMore');await p.click('#here');await shot('field');
 await p.click('#applyField');
 const afterField=await p.evaluate(()=>window.dropScene.read());
 assert.equal(afterField.settings.drain,30);assert.equal(afterField.settings.rain,85);
 await p.click('#applyField');
 const restoredField=await p.evaluate(()=>window.dropScene.read());
 assert.equal(restoredField.settings.drain,before.settings.drain);assert.equal(restoredField.settings.rain,before.settings.rain);
 const run=await p.evaluate(()=>window.dropScene.set({shift:60,site:'86th',time:'10:54'}));
 assert.equal(run.depthCm,1.3);assert.match(run.assumptions,/rain/);
 await p.evaluate(()=>window.dropScene.undo());
 if(!live){
  const test=await p.evaluate(()=>window.dropScene.set({cell:82,time:'10:54',reference:true,drain:30}));
  assert.equal(test.selectedChange.cell,82);
  assert.equal(test.selectedChange.matchesReferenceExceptDrain,true);
  assert.deepEqual(['beforeCm','referenceCm','afterCm','deltaFromReferenceCm'].map(k=>test.selectedChange[k]),[0,44.2,44.4,0.2]);
  assert.equal(test.referenceDepthCm,44.2);
  assert.match(await p.textContent('#cellComparison'),/Previous settings \(65% drainage\) · 0\.0 cm.*65% drainage · 44.2 cm.*30% drainage · 44.4 cm \(\+0.2 cm vs storm\)/s);
  assert.equal(test.selectedChange.onlyDrainChanged,false);
  assert.doesNotMatch(await p.textContent('#cellComparison'),/vs previous/);
  const back=await p.evaluate(()=>window.dropScene.set({drain:65}));
  assert.equal(back.selectedChange.onlyDrainChanged,true);
  assert.equal(back.selectedChange.deltaFromReferenceCm,0);
  assert.equal(back.selectedChange.deltaFromPriorCm,-0.2);
  assert.match(await p.textContent('#cellComparison'),/30% → 65% · -0\.2 cm vs previous/);
  const firstUndo=await p.evaluate(()=>window.dropScene.undo());
  assert.equal(firstUndo.cell,82);assert.equal(firstUndo.settings.drain,30);
  assert.equal(firstUndo.depthCm,44.4);
  const undo=await p.evaluate(()=>window.dropScene.undo());
  assert.equal(undo.cell,before.cell);assert.equal(undo.settings.rain,0);
  assert.equal(await p.locator('#cellComparison').count(),0);
 }
 const local=await p.evaluate(()=>window.dropScene.set({drain:30}));
 assert.equal(local.selectedChange.matchesReferenceExceptDrain,false);
 assert.equal(local.selectedChange.beforeCm,before.depthCm);assert.equal(local.cell,before.cell);assert.equal(local.time,before.time);
 await shot('counterfactual');await p.evaluate(()=>window.dropScene.undo());
 if(!live){
  let pending;
  await p.route('**/cases.json',async route=>{pending=route});
  await p.selectOption('#city','hk');await p.click('[data-archive=rain]');
  await p.waitForFunction(()=>document.querySelector('[data-archive=rain]').textContent.startsWith('Cancel'));
  await p.click('[data-archive=rain]');await pending?.continue().catch(()=>{});
  await p.unroute('**/cases.json');assert.deepEqual(await p.evaluate(()=>window.atlas.snapshot().read),[]);
  await p.selectOption('#city','ny')
 }
 await p.click('#links');await p.click('#extra summary');await p.click('#discover');await p.click('#peerRead');
 await p.waitForFunction(()=>document.querySelector('#peerStatus').textContent.includes('Matches'));
 assert.equal(await p.isDisabled('#removeAll'),false);
 await p.click('#removeAll');assert.equal(await p.innerText('#peerStatus'),'');
 if(!live){
  const {mkdtemp,rm}=require('node:fs/promises'),path=require('node:path');
  const {generate}=await import('../archive-kit/generate.mjs');
  const dir=await mkdtemp(path.join(require('node:os').tmpdir(),'drop-host-')),files=[];
  try{
   await generate('archive-kit/synthetic.json',dir+'/host');
   await p.route('https://separate.example/**',route=>{
    const req=route.request(),file=new URL(req.url()).pathname;files.push(file);
    assert.equal(req.method(),'GET');assert(!req.headers().authorization&&!req.headers().cookie);
    assert(['/.well-known/one-drop.json','/comparison.json'].includes(file));
    return route.fulfill({path:dir+'/host'+file,headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/json'});
   });
   await p.fill('#peerUrl','https://separate.example');
   await p.click('#discover');await p.waitForSelector('#peerRead');
   assert.deepEqual(files,['/.well-known/one-drop.json']);await p.click('#peerRead');
   await p.waitForFunction(()=>document.querySelector('#peerStatus').textContent.includes('Conflicts'));
   assert.match(await p.innerText('#peerStatus'),/39.5 cm[\s\S]*42.29 cm/);
   assert.deepEqual(files,['/.well-known/one-drop.json','/comparison.json']);
   assert.equal(await p.innerText('#siteCount'),'0/4');await p.click('#forget');assert.equal(await p.innerText('#peerStatus'),'');
   console.log('PASS generated standalone HTTPS fixture, consent before read, disagreement isolated and removable');
  }finally{await rm(dir,{recursive:true,force:true})}
 }
 await p.click('#netClose');
 for(const w of [1400,390,320]){
  await p.setViewportSize({width:w,height:w===1400?930:820});
  for(const city of ['ny','hk']){
   await p.selectOption('#city',city);await p.waitForTimeout(200);
   if(city!=='ny'){
    await p.click('#choices button:last-child');
    await p.waitForFunction(()=>document.querySelector('#caseMap').width>300&&window.atlas.snapshot().kind.includes('simulation'));
    for(const k of await p.locator('#caseRecords button').all())await k.click();
    await p.waitForFunction(()=>document.querySelector('#caseCount').textContent.startsWith('4/4'));
    assert((await p.innerText('#caseFinding')).length>40);
    await shot(city+w);await p.locator('#caseRecords button').first().click();await p.locator('#caseRecords button').last().click();
    assert.equal(await p.innerText('#caseFinding'),'');
    for(const k of await p.evaluate(()=>window.atlas.snapshot().read))await p.click('#caseRecords [data-archive="'+k+'"]');
    assert.deepEqual(await p.evaluate(()=>window.atlas.snapshot().read),[]);
   }else await shot(city+w);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
 }
 await p.selectOption('#city','ny');const back=await p.evaluate(()=>window.dropScene.read());assert.deepEqual(back.settings,before.settings);assert.equal(back.cell,before.cell);
 assert.deepEqual(errors,[]);console.log('PASS two cities, peer discovery, withdrawal, same-cell comparison and restoration',local.selectedChange)
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
