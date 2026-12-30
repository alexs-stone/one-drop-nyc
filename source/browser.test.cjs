const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const url=pathToFileURL(path.resolve(path.resolve(__dirname,'..'),'One-Drop-Lab.html')).href;
let errors=[],net=[];
const observe=p=>{p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));p.on('console',s=>{if(s.type()==='error')errors.push(s.text().slice(0,750))});p.on('request',r=>{if(r.url().startsWith('http'))net.push(r.url().slice(0,100))})};
const stable=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
const shot=async(p,n)=>{await stable(p);await p.screenshot({path:path.join(path.resolve(__dirname,'..'),'screens',n+'.png')})};
const test=async()=>{
const {chromium}=require('playwright');
require('node:fs').mkdirSync(path.resolve(__dirname,'../screens'),{recursive:true});
const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN || undefined,
  args:['--no-first-run','--disable-background-networking','--renderer-process-limit=1']});
try{
const p=await b.newPage({viewport:{width:1440,height:940}});
observe(p);
await p.addInitScript(()=>{
 window.__draws=0;
 for(const key of ['drawElements','drawArrays']){
  const original=WebGL2RenderingContext.prototype[key];
  WebGL2RenderingContext.prototype[key]=function(...args){window.__draws++;return original.apply(this,args)};
 }
 const Base=window.AudioContext;
 window.AudioContext=class extends Base{
  constructor(){super();window.__audio=this;window.__count=(window.__count||0)+1}
  createDynamicsCompressor(){
    const out=super.createDynamicsCompressor();
    window.__probe=this.createAnalyser();out.connect(window.__probe);
    return out;
  }
 };
});
await p.context().setOffline(true);await p.goto(url);await stable(p);
const val=async (name,n,page=p)=>{await page.evaluate(([k,x])=>{let e=document.querySelector('#'+k);e.value=x;e.dispatchEvent(new Event('input',{bubbles:true}))},[name,n]);await stable(page);await stable(page)};
const click=async (selector,page=p)=>{await page.click(selector);await stable(page)};
// Exercise the very same wheel path a visitor uses, including intermediate stops.
const zoomTo=async(name,page=p)=>{
 const z={stack:0,slice:1,life:2,street:3,block:4,district:5}[name];
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 const view=page.locator('#view'),start=Number(await view.getAttribute('data-zoom'));
 const box=await view.boundingBox();
 await page.mouse.move(box.x+box.width*.27,box.y+box.height*.32);
 if(start!==z)await page.mouse.wheel(0,(z-start)*Math.log(2)/.002);
 await page.waitForFunction(z=>{
   const d=document.querySelector('#view').dataset;
   return Math.abs(+d.zoom-z)<.002&&d.moving==='false'
 },z,{timeout:18000});
 assert.equal(await view.getAttribute('data-scale'),name);
 await stable(page);
};
const snapshot=()=>p.locator('#stations .reading b').allTextContents();
const text=id=>p.innerText('#'+id);
const start=['33.6','35.4','37.0','12.7'];
const stage=()=>p.getAttribute('#map','data-stage');
assert.equal(await stage(),'walk');
assert.equal(await p.locator('[data-scene],#lifeButtons,#story').count(),0);
assert.equal(await p.evaluate(()=>window.__count||0),0);
assert.equal(await text('time'),'10:54');
assert.equal(await p.inputValue('#rain'),'0');
assert.equal(await text('gaugeDepth'),'0.0 cm');
await p.waitForTimeout(3000);assert.equal(await text('time'),'10:54');
assert.equal(await p.getAttribute('#view','data-route'),'idle');
await click('[data-preset=both]');
console.log('PASS stationary, rain-free opening before opt-in storm');
await click('#audio');
await p.waitForFunction(()=>{
 if(!window.__audio||window.__audio.state!=='running')return false;
 const arr=new Float32Array(1024);window.__probe.getFloatTimeDomainData(arr);
 return arr.some(x=>Math.abs(x)>.00001)
});
await click('#audio');await p.waitForFunction(()=>window.__audio.state==='suspended');
await click('#audio');await click('#audio');assert.equal(await p.evaluate(()=>window.__count),1);
console.log('PASS audio off on load, nonzero Web Audio waveform on opt-in, suspended after mute, one context');
await click('#motion');
for(const [i,phase,depth] of [[0,'walk','0.0'],[1,'swim','33.6'],[2,'fish','49.0']]){
 await val('seek',[0,144,191][i]);assert.equal(await stage(),phase);
 assert.equal(await text('gaugeDepth'),depth+' cm');
 await shot(p,(13+i)+'-'+phase);
}
await click('#station3');assert.equal(await stage(),'walk');assert.equal(await text('gaugeDepth'),'7.7 cm');
await click('#station2');assert.equal(await stage(),'fish');assert.equal(await text('gaugeDepth'),'43.3 cm');
await click('#station0');await val('seek',144);assert.equal(await stage(),'swim');
await val('shift',60);assert.equal(await stage(),'walk');assert.equal(await text('gaugeDepth'),'4.8 cm');
await click('#reset');await click('[data-preset=both]');assert.equal(await stage(),'swim');
await click('#player');await p.waitForTimeout(310);await val('drain',30);
assert.equal(await p.getAttribute('#player','aria-label'),'Play scenario');
console.log('PASS station and timing drive actors, parameter edit takes over playback');
await click('#brand');await click('[data-preset=both]');
assert.equal(await p.locator('#journey button,[data-modebtn]').count(),0);
await zoomTo('district');
await shot(p,'01-district');
const img=async()=>p.locator('#map').screenshot();
const before=await img();await p.waitForTimeout(300);assert(!(await img()).equals(before));
await click('#motion');await stable(p);assert.equal(await p.getAttribute('#motion','aria-label'),'Resume animation');const still=await img(),draws=await p.evaluate(()=>window.__draws);
await p.waitForTimeout(300);const later=await img();
assert(draws>0);assert.equal(await p.evaluate(()=>window.__draws),draws,'WebGL drew while paused');
if(!later.equals(still)){
 // One compositor rounding level in at most four pixels. Still reject any new draw above.
 const diff=await p.evaluate(async images=>{
  const read=async base64=>{
   const im=new Image();im.src='data:image/png;base64,'+base64;await im.decode();
   const c=new OffscreenCanvas(im.width,im.height),ctx=c.getContext('2d');
   ctx.drawImage(im,0,0);return ctx.getImageData(0,0,im.width,im.height).data;
  };
  const [a,b]=await Promise.all(images.map(read));
  let changed=0,peak=0;
  for(let i=0;i<a.length;i+=4){
   const d=Math.max(...[0,1,2,3].map(k=>Math.abs(a[i+k]-b[i+k])));
   if(d)changed++;peak=Math.max(d,peak);
  }
  return {changed,peak,sameSize:a.length===b.length};
 },[still,later].map(buf=>buf.toString('base64')));
 assert(diff.sameSize&&diff.changed<=4&&diff.peak<=1,JSON.stringify(diff));
}
const position=async()=>await p.locator('[data-pick="site0"]').boundingBox();
const a=await position();await p.mouse.move(817,445);await p.mouse.down();await p.mouse.move(897,495,{steps:3});await p.mouse.up();await stable(p);
assert.ok(Math.abs((await position()).x-a.x)>10);
await click('#home');assert.ok(Math.abs((await position()).x-a.x)<1);
console.log('PASS animated rain, pause, rotate, reset');
const recorded=await text('observed');const path=()=>p.locator('#curve').getAttribute('d');
const base=await path();
for(const [k,n] of [['rain',0],['tide',-40],['drain',0],['soak',85],['shift',60]]){
 await click('#reset');await click('[data-preset=both]');await val(k,n);assert.notDeepEqual(await snapshot(),start);assert.notEqual(await path(),base);
 assert.equal(await text('observed'),recorded);assert(await p.isVisible('#impact'));
 if(k==='shift')assert.deepEqual(await snapshot(),['4.8','17.3','1.3','1.2']);
}
await shot(p,'02-shifted-peak');
await click('#reset');await click('[data-preset=both]');await click('#gate');assert.notDeepEqual(await snapshot(),start);
await click('[data-preset=tide]');const tide=await snapshot();await click('[data-preset=storm]');assert.notDeepEqual(tide,await snapshot());await click('[data-preset=both]');assert.deepEqual(await snapshot(),start);
console.log('PASS five independent sliders, boundary switch, comparison, three presets, unchanged measured value');
await click('[data-pick="site0"]');await val('seek',0);assert.equal(await text('gaugeDepth'),'0.0 cm');await shot(p,'03-dry');
const dry=await img();
await val('seek',144);await shot(p,'04-water');
assert(!(await img()).equals(dry));assert.equal(await text('gaugeDepth'),'33.6 cm');
await val('tide',70);await val('rain',120);await val('seek',220);assert.equal(await text('gaugeDepth'),'97.6 cm');await shot(p,'05-high');
await click('#reset');await click('[data-preset=both]');await val('seek',144);
for(let i=0;i<4;i++){await click('#station'+i);assert.equal(await text('gaugeDepth'),start[i]+' cm')}
await zoomTo('slice');await shot(p,'06-section');
const report=await text('status');assert(!report.includes('0.00 L/s'));
await val('drain',0);assert((await text('status')).includes('0.00 L/s'));
await click('#reset');await click('[data-preset=both]');await click('#station0');await shot(p,'07-pressure');
const section=await img(),cell=await text('position');
await val('distance',4);assert.notEqual(await text('position'),cell);assert(!(await img()).equals(section));
await click('#station0');await zoomTo('stack');await shot(p,'08-layers');
for(let j=0;j<4;j++){
 const name='[data-layer="'+j+'"]';let prior=await img();await click(name);assert(!(await img()).equals(prior));assert.equal(await p.getAttribute(name,'aria-pressed'),'false');await click(name)
}
const packed=await img();await val('gap',59);assert(!(await img()).equals(packed));
await click('#player');await p.waitForTimeout(520);await click('#player');assert.notEqual(await text('time'),'10:54');
await click('#peak');assert.equal(await text('time'),'12:06');
await click('#sources');assert((await text('details')).includes('56.01'));await click('#close');
console.log('PASS four street cameras, 0 to 97.6 cm depth, moving cut, discharge shuts off, four layer toggles, layer spacing and replay');
const frozen=await snapshot(),moment=await text('time');
for (const point of ['stack','slice','life','street','block','district','block','street','life','slice','stack','life']){
 await zoomTo(point);assert.deepEqual(await snapshot(),frozen);assert.equal(await text('time'),moment);
 assert.equal(await p.isVisible('#cutControl'),point==='slice');
 assert.equal(await p.isVisible('#layerControl'),point==='stack');
 if(point==='district'||point==='stack'){
   await p.mouse.wheel(0,point==='district'?1050:-1050);await stable(p);
   assert.equal(+(await p.getAttribute('#view','data-zoom')),point==='district'?5:0);
   assert.equal(await p.locator('#map').evaluate(el=>getComputedStyle(el).opacity),'1');
 }
 if(point==='block')await shot(p,'18-block');
}
console.log('PASS wheel reversal across the full path, both hard stops, readings retained');
const changes=await p.evaluate(async()=>{
 const el=document.querySelector('#map'),view=document.querySelector('#view');
 const scroll=d=>el.dispatchEvent(new WheelEvent('wheel',{deltaY:d,bubbles:true,cancelable:true}));
 const frame=()=>new Promise(r=>requestAnimationFrame(()=>r(+view.dataset.zoom)));
 scroll(1400);let moving=await frame();
 if(moving<2.002)moving=await frame();
 scroll(-200);
 return [moving,await frame(),await frame()];
});
assert(changes[0]>2&&changes[1]<changes[0]&&changes[2]<=changes[1],JSON.stringify(changes));
await p.waitForFunction(()=>document.querySelector('#view').dataset.moving==='false');
console.log('PASS reversing the wheel cancels queued travel immediately');
await p.close();
const m=await b.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844},reducedMotion:'reduce'});
observe(m);await m.context().setOffline(true);await m.goto(url);await stable(m);
assert.equal(await m.getAttribute('#player','aria-label'),'Play scenario');assert.equal(await m.innerText('#time'),'10:54');await m.locator('[data-preset=both]').dispatchEvent('click');await val('seek',191,m);
assert.equal(await m.innerText('#gaugeDepth'),'49.0 cm');await shot(m,'16-mobile-fish');
await m.tap('#brand');await m.locator('[data-preset=both]').dispatchEvent('click');await zoomTo('district',m);await m.tap('#drawer');await val('shift',60,m);await shot(m,'09-mobile-factors');
assert.equal(await m.innerText('#station0 b'),'4.8');await m.tap('#reset');await m.tap('#drawer');
await m.tap('[data-pick="site0"]');await shot(m,'10-mobile-street');
await zoomTo('slice',m);await val('distance',15,m);await shot(m,'11-mobile-section');
await zoomTo('stack',m);await shot(m,'12-mobile-stack');
await zoomTo('district',m);
const cdp=await m.context().newCDPSession(m);
let X=async()=>(await m.locator('[data-pick="site0"]').boundingBox()).x,first=await X();
const touch=(type,coords)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:coords.map(([x,y],id)=>({x,y,id}))});
await touch('touchStart',[[125,499],[235,499]]);await touch('touchMove',[[110,499],[250,499]]);await touch('touchEnd',[]);await stable(m);assert.ok(await X()>first+8);
await m.tap('#home');await stable(m);
const pin=await m.locator('[data-pick="site0"]').boundingBox();
const near=pin.x+22,yy=pin.y+22;
await touch('touchStart',[[near,yy],[near-100,yy]]);
await touch('touchMove',[[near+12,yy],[near-112,yy]]);
await touch('touchEnd',[]);await stable(m);
assert.equal(await m.getAttribute('#view','data-mode'),'district');
assert.ok(await X()>first+1);
await m.tap('#home');await zoomTo('life',m);
for(let [width,height] of [[320,568],[375,812],[430,932],[768,1024],[1024,768],[1280,800]]){
 await m.setViewportSize({width,height});await stable(m);
 const ok=await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.documentElement.scrollHeight<=innerHeight+1);
 const clash=await m.evaluate(()=>{
 const overlap=(a,b)=>{let x=document.querySelector(a).getBoundingClientRect(),y=document.querySelector(b).getBoundingClientRect();return x.width&&y.width&&x.right>y.left&&x.bottom>y.top&&x.left<y.right&&x.top<y.bottom};
 return !!(overlap('#brand','.actions')||overlap('#journey','.actions'))
});
assert.ok(!clash,'Life controls overlap at '+width);
assert.ok(ok,width+'x'+height)
}
console.log('PASS touch edit, two-finger zoom, mobile section and responsive widths');
await m.close();
const f=await b.newPage();observe(f);await f.context().setOffline(true);
await f.addInitScript(()=>{let origin=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...args){return t==='webgl2'?null:origin.call(this,t,...args)}});
await f.goto(url);await stable(f);assert((await f.innerText('#subtitle')).includes('Still image'));await val('seek',0,f);
assert.equal(await f.innerText('#station0 b'),'0.0');assert.deepEqual(errors,[]);assert.deepEqual(net,[]);
console.log('PASS WebGL disabled chart fallback, no remote requests or page errors');
}finally{await b.close()}};
test().catch(e=>{console.error(e,errors);process.exitCode=1});
