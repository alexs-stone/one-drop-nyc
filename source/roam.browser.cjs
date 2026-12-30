const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),url=require('node:url');
const host=process.env.OD_ORIGIN,offline=url.pathToFileURL(path.resolve(__dirname,'../One-Drop-Lab.html')).href;
const destination=host||offline;
const errors=[];
const framePath=process.env.OD_SCREENS;
const dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
async function check(browser,mobile){
 const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1360,height:886},reducedMotion:'reduce',hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 try{
 p.setDefaultTimeout(host?65000:8000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,136))});
 if(host){
   await p.route('**/*',r=>{
     if(r.request().method()==='GET'&&r.request().url().startsWith(host))return r.continue();
     errors.push('unexpected request');return r.abort();
   });
 }else await p.context().setOffline(true);
 await p.clock.install({time:new Date('2026-12-30T14:54:00Z')});
 await p.goto(destination,{waitUntil:'domcontentloaded'});await p.waitForSelector('#view[data-zoom]');
 await p.clock.pauseAt(new Date('2026-12-30T15:04:00Z'));
 const step=async(ms=96)=>{
   await p.clock.runFor(ms);assert.deepEqual(errors,[]);
   return p.evaluate(()=>{
     const d=document.getElementById('view').dataset;
     return {x:+d.x,y:+d.y,u:+d.screenX,v:+d.screenY,a:+d.bearing,roam:d.roam,zoom:+d.zoom,
       station:document.querySelector('#name').innerText,depth:document.querySelector('#gaugeDepth').innerText,cell:+d.cell,mode:d.camera,route:d.route}
   });
 };
 const tracked=state=>assert(state.mode==='follow'&&Math.abs(state.u-.5)<.004&&Math.abs(state.v-.5)<.004,JSON.stringify(state));
 const snap=async f=>{if(framePath)await p.screenshot({path:path.join(framePath,f+'.png')})};
 const marker=async(x,y)=>{
   const bounds=await p.locator('#locator').boundingBox();
   await p.mouse.click(bounds.x+3+(x+164)/207*(bounds.width-6),bounds.y+3+(119-y)/239*(bounds.height-6));
 };
 await p.locator('[data-preset=both]').dispatchEvent('click');await step();
 const map=p.locator('#map');await map.focus();const first=await step();
 if(mobile){
   const dev=await p.context().newCDPSession(p),rect=await p.locator('#stick').boundingBox();
   const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
   const move=(type,dx,dy)=>dev.send('Input.dispatchTouchEvent',{type,touchPoints:dx==null?[]:[{x:x+dx,y:y+dy,id:0}]});
   await move('touchStart',0,0);await move('touchMove',29,0);
   const r=await step(970);tracked(r);assert(dist(first,r)>1.4);
   await move('touchMove',0,-28);const up=await step(940);tracked(up);assert(dist(up,r)>1.2);
   await move('touchEnd');const rest=await step();assert.equal(dist(rest,await step(500)),0);
   await snap('25-touch');
   await marker(-99,-16);assert.equal((await step(290)).route,'walking');
   await p.locator('#stopWalk').dispatchEvent('click');assert.equal((await step()).route,'idle');
   console.log('PASS touch stick turns in two directions, camera follows, release holds, Stop cancels route');
   return;
 }
 await p.keyboard.down('d');const right=await step(730);await p.keyboard.up('d');
 assert.equal(right.roam,'on');tracked(right);assert(dist(first,right)>.8);
 const rest=await step(700);assert.equal(dist(right,rest),0);
 await p.keyboard.down('w');const forward=await step(640);await p.keyboard.up('w');tracked(forward);
 assert((forward.y-right.y)*Math.cos(right.a)-(forward.x-right.x)*Math.sin(right.a)>.6);
 await snap('22-walk');
 await p.mouse.move(555,326);await p.mouse.down();await p.mouse.move(792,326,{steps:4});await p.mouse.up();const rotated=await step();
 assert(Math.abs(rotated.a-forward.a)>1.45);tracked(rotated);
 await p.keyboard.down('w');const next=await step(665);await p.keyboard.up('w');tracked(next);
 assert((next.y-forward.y)*Math.cos(rotated.a)-(next.x-forward.x)*Math.sin(rotated.a)>.55);
 await p.keyboard.press('f');await step();await p.keyboard.down('a');const free=await step(520);await p.keyboard.up('a');
 assert.equal(free.mode,'free');assert(Math.abs(free.u-.5)>.04);
 await p.keyboard.press('f');tracked(await step());
 console.log('PASS WASD, stop on release, 88-degree orbit, screen-relative direction and follow after free camera');
 const zoom=async n=>{await p.mouse.move(750,331);await p.mouse.wheel(0,Math.log(2)*n/.002);await p.waitForTimeout(85);return step(120)};
 await p.keyboard.down('d');await step(150);
 await p.keyboard.press('Escape');const halted=await step();
 await p.keyboard.down('d');assert.equal(dist(halted,await step(240)),0);
 await p.keyboard.up('d');
 const mid=await zoom(1);assert.equal(mid.zoom,3);
 const box=await map.boundingBox();
 await p.mouse.click(box.x+box.width*.61,box.y+box.height*.55);
 assert.equal((await step(120)).route,'walking');
 await p.keyboard.down('s');await step(350);await p.keyboard.up('s');
 const stopped=await step();assert.equal(stopped.route,'idle');assert(dist(stopped,await step(600))===0);
 await marker(-90,93);assert.equal((await step()).route,'idle');
 await marker(-98,-16);const going=await step(360);assert.equal(going.route,'walking');tracked(going);
 await snap('23-route');
 let state=going;
 for(let i=0;i<16&&state.route==='walking';i++){state=await step(2000);tracked(state)}
 assert.equal(state.route,'idle');assert(dist(state,{x:-98,y:-16})<2.4,JSON.stringify(state));
 assert.equal(state.station,'Beach 85th St');assert.equal(state.cell,48);assert.equal(state.depth,'35.4 cm');
 await snap('24-arrival');
 console.log('PASS point-to-walk, manual override, bay rejected, 84th to 85th, camera tracked throughout, destination cell 48 at 35.4 cm');
 const cut=await zoom(-2);assert.equal(cut.zoom,1);assert.equal(cut.cell,state.cell);
 const stack=await zoom(-1);assert.equal(stack.zoom,0);assert.equal(stack.cell,state.cell);
 const returned=await zoom(3);tracked(returned);assert.equal(dist(state,returned),0);
 if(host){
   // Cross sections entered via a command skip the intermediate zoom ticks.
   await marker(-145,-28);assert.equal((await step(160)).route,'walking');
   await p.evaluate(()=>window.dropScene.set({view:'slice'}));const paused=await step();
   assert.equal(paused.route,'idle');
   await p.evaluate(()=>window.dropScene.undo());assert.equal(dist(paused,await step(330)),0);
   Object.assign(state,await step());
   await p.locator('#askDrop').dispatchEvent('click');await p.waitForSelector('#ns-input');
   await p.locator('#ns-input').focus();await p.keyboard.type('wasd');
   assert.equal(dist(state,await step(600)),0);
   await p.locator('#sceneForm button').dispatchEvent('click');await step(250);
   await p.locator('#undoDrop').dispatchEvent('click');const undo=await step(220);
   assert.equal(undo.cell,state.cell);assert(dist(state,undo)<.01);tracked(undo);
   console.log('PASS typing does not move the character, Run and Undo restore the precise walk location');
 }
 console.log('PASS cutaway and layers preserve district position and street sample');
 }finally{await p.close()}
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--disable-background-networking','--renderer-process-limit=1']});
 try{await check(browser,false);await check(browser,true);assert.deepEqual(errors,[])}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
