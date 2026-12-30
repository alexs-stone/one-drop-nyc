const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--renderer-process-limit=1']});
 try{
 const p=await browser.newPage({viewport:{width:1440,height:930},reducedMotion:'reduce'}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{if(r.request().method()!=='GET'||!r.request().url().startsWith('http://127.0.0.1:49731/')){errors.push('unexpected request');return r.abort()}return r.continue()});
 await p.goto('http://127.0.0.1:49731/');
 const wait=async z=>p.waitForFunction(z=>Math.abs(+document.querySelector('#view').dataset.zoom-z)<.002,z,{timeout:7000});
 const at=()=>p.evaluate(()=>window.dropScene.read());
 const scroll=async dz=>{await p.mouse.move(695,338);await p.mouse.wheel(0,dz*Math.log(2)/.002)};
 await wait(2);await scroll(2.17);await wait(4.17);const state=await at();
 await p.click('#askDrop');await p.waitForSelector('#ns-input');if(!await p.isVisible('#sceneCommand'))await p.click('#localTools summary');await p.click('#sceneForm button');
 await wait(1);assert.equal((await at()).view,'slice');assert.equal((await at()).depthCm,1.3);
 await p.click('#undoDrop');await wait(4.17);assert.deepEqual(await at(),state);
 console.log('PASS Ask AI Run → cutaway and Undo → fractional 4.17 block zoom, readings preserved');
 await p.click('#closeAsk');await scroll(-3.17);await wait(1);
 const line=()=>p.locator('#transect').getAttribute('style'),before=await line();
 await p.locator('#distance').press('ArrowRight');await p.waitForFunction(before=>document.querySelector('#transect').getAttribute('style')!==before,before);
 assert.notEqual((await at()).cell,state.cell);
 await p.setViewportSize({width:1050,height:758});
 await scroll(-1);await wait(0);await scroll(5);await wait(5);
 assert(!await p.isVisible('#sectionEdge')&&!await p.isVisible('#cutControl'));
 await p.locator('#map').press('-');await wait(5);
 await p.locator('#map').press('Home');await wait(5);
 await scroll(-3);await wait(2);
 const stage=key=>p.getAttribute('#view','data-'+key);
 const map=p.locator('#map');
 await map.focus();await p.keyboard.down('d');
 await p.waitForFunction(()=>+document.querySelector('#view').dataset.walk>.32);
 await p.keyboard.up('d');const x=+await stage('walk');
 await map.press('f');await p.waitForFunction(()=>document.querySelector('#view').dataset.camera==='free');
 await p.keyboard.down('a');await p.waitForFunction(x=>+document.querySelector('#view').dataset.walk<x-.14,x);await p.keyboard.up('a');
 await map.press('f');await p.waitForFunction(()=>document.querySelector('#view').dataset.camera==='follow');
 await map.press('Shift+ArrowLeft');await p.waitForFunction(()=>document.querySelector('#view').dataset.camera==='free');
 await map.press('Home');await p.waitForFunction(()=>document.querySelector('#view').dataset.camera==='follow');
 await p.setViewportSize({width:1440,height:930});
 const topics=new Set();
 for(const i of [3,2,1,0]){
   await scroll(3);await wait(5);
   const pin=p.locator('[data-pick=site'+i+'] b');
   await pin.hover();await p.mouse.wheel(0,-3*Math.log(2)/.002);await wait(2);
   assert.equal(await p.getAttribute('#station'+i,'aria-pressed'),'true');
   topics.add((await p.innerText('#effect')).split('?')[0]);
   const cell=(await at()).cell;
   await scroll(-1);await wait(1);assert.equal((await at()).cell,cell);
   await scroll(-1);await wait(0);assert.equal((await at()).cell,cell);
   assert.equal(await p.locator('#pins .pin:visible').count(),4);
   await scroll(2);await wait(2);
 }
 assert.equal(topics.size,4);
 console.log('PASS A/D manual walk and reversal, pan detaches camera, F and Home resume follow, wheel over all four sites into local section and layers');
 assert.equal(await p.locator('#journey button').count(),0);assert.deepEqual(errors,[]);
 console.log('PASS moving transect follows selected cell, viewport resize, layer return, keyboard zoom and Home; only local GET');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
