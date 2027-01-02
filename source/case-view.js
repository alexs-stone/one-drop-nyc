import {wongTaiSin,mapWTS} from './wts-world.js';
import {transects,closest,ground as hkGround} from './wts.mjs';
import * as T from 'three';
import {batch} from './model.js';
import {porchBlend} from './lab-view.js';
import {cast} from './cast.js';
import {part,rng} from './forms.js';
import {district,transect} from './case-world.js';
import {cells,nearestCell,configs} from './basin.mjs';
import {direction,walkerOnMap} from './city.mjs';
import {bindView} from './controls.mjs';
import {approach,band,interval,ramp,retarget,reveal} from './travel.mjs';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const degrees=Math.PI/180;
function build(hk,gl){
 const scene=new T.Scene(),town=part(scene),section=part(scene);
 const city=hk?wongTaiSin(town,gl):district(town,false);
 if(!gl)return {map:city.map};
 const cut=transect(section,hk),actors=cast(town);
 const sun=new T.DirectionalLight('#fff3d6',2.12);
 sun.position.set(-38,-34,85);sun.castShadow=true;
 Object.assign(sun.shadow.camera,{left:-85,right:85,top:85,bottom:-85,near:1,far:210});
 if(hk){
  sun.position.set(-590,-740,1600);
  Object.assign(sun.shadow.camera,{left:-850,right:850,top:850,bottom:-850,near:1,far:3400});
  sun.shadow.camera.updateProjectionMatrix();
 }
 sun.shadow.mapSize.set(1536,1536);sun.shadow.bias=-.00035;sun.shadow.normalBias=.027;
 scene.add(sun,new T.HemisphereLight('#fffdeb','#d1bdad',1.94));
 const camera=new T.OrthographicCamera(-1,1,1,-1,.1,460);
 camera.up.set(0,0,1);
 const b=batch(),random=rng(26);
 for(let i=0;i<680;i++){
  const x=random()*34-17,y=random()*34-17,z=random()*19;
  b.line([x,y,z],[x+.05,y,z-.53],.022,.45,'#99d0e5');
 }
 const rain=b.mesh(new T.MeshBasicMaterial({color:'#a2ddff',transparent:true,opacity:.55}));
 rain.castShadow=rain.receiveShadow=false;town.add(rain);
 const shadow=new T.Mesh(new T.CircleGeometry(.59,22),new T.MeshBasicMaterial({color:'#162a2f',transparent:true,opacity:.3,depthWrite:false}));
 town.add(shadow);
 const point=new T.Mesh(new T.RingGeometry(.62,.82,28),new T.MeshBasicMaterial({color:'#f9b43e',side:T.DoubleSide}));
 town.add(point);
 const destination=point.clone();town.add(destination);
 let prior;
 let blend;
 function draw(s,f,z,t,w,h){
  const mixIn=reveal(z).section;
  if(!mixIn||mixIn===1)return render(s,f,z,t,w,h,mixIn===1);
  blend??=porchBlend();
  blend.target.setSize(gl.domElement.width,gl.domElement.height);
  gl.setRenderTarget(blend.target);
  try{render(s,f,z,t,w,h,true)}finally{gl.setRenderTarget(null)}
  render(s,f,z,t,w,h,false);
  blend.draw(gl,mixIn);
 }
 function render(s,f,z,t,w,h,detail){
  const {walker:p,cell,flags,spread,pan}=s;
  const {layers}=reveal(z);
  section.visible=detail;town.visible=!detail;
  if(f!==prior){city.update(f);prior=f;if(!hk)gl.shadowMap.needsUpdate=true}
  if(hk)city.overview(z);
  const x=p.x,y=p.y;
  // The street-cell values apply to the painted road, never a bridge deck.
  const surface=(x,y)=>hk?hkGround(x,y):Math.abs(x)<7.65?.31:
   Math.abs(cells[nearestCell(x,y)].x-x)>4?.21:.09;
  const depth=(x,y)=>{
   if(hk)return city.depth(x,y,f);
   const c=cells[nearestCell(x,y)];
   return Math.abs(c.x-x)<3.92?f.depth[c.id]:0;
  };
  const waterAt=(x,y)=>surface(x,y)+depth(x,y);
  const ground=surface(x,y);
  const dx=p.dogX,dy=p.dogY;
  const world=interval(z);
  const lerp=values=>mix(values[world.from],values[world.to],world.t);
  const wide=ramp(hk?4.02:3.6,5,z);
  const a=detail?s.cutYaw+layers*.34:s.yaw,tilt=detail?(12+layers*8)*degrees:clamp(lerp(hk?[12,12,19,32,52,67]:[12,12,17,34,48,58])*degrees+s.tilt,.13,1.48);
  const target=detail?new T.Vector3(0,.4,-.92):new T.Vector3(mix(x,0,wide),mix(y,2,wide),hk?mix(ground+lerp([1,1,1.4,5,23,16]),32,wide):lerp([1,1,1.2,1.5,4.4,2.7]));
  const unit=detail?Math.min(w/23,(h-105-layers*70)/(12.8+layers*(4.3+spread*1.7))):hk?Math.min(w/lerp([24,20,16,66,330,1460]),h/lerp([16,12,11,48,237,1310])):Math.min(w/lerp([24,20,13,34,75,154]),h/lerp([16,12,8.7,22,53,144]));
  if(detail)target.z-=(layers*23+14)/unit;
  target.x-=(pan.x*Math.cos(a)+pan.y*Math.sin(a)/Math.sin(tilt))/unit;
  target.y+=(pan.y*Math.cos(a)/Math.sin(tilt)-pan.x*Math.sin(a))/unit;
  camera.left=-(camera.right=w/(2*unit));camera.bottom=-(camera.top=h/(2*unit));
  camera.far=hk&&!detail?4800:460;
  camera.position.set(Math.sin(a)*Math.cos(tilt),-Math.cos(a)*Math.cos(tilt),Math.sin(tilt)).multiplyScalar(hk&&!detail?2300:200).add(target);
  camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  if(detail)cut(f,cell,t,layers,flags,spread);
  else{
   const near=1-ramp(2.66,4.45,z);
   city.actorFocus.value.set(x,y,ground+1,hk?(1-ramp(3.84,4.5,z))*lerp([5,5,7,24,55,0]):near*4.4);
   actors.group.position.set(x,y,ground);
   actors.group.visible=z<4.42;
   if(actors.group.visible)actors.update(t,depth(dx,dy),(f.rain||0)/135,w<520,{
    ...p,base:ground,dogBase:surface(dx,dy),personDepth:depth(x,y),waterAt
   });
   shadow.position.set(x,y,waterAt(x,y)+.018);
   shadow.visible=actors.group.visible;
   point.visible=z>=3.32;point.position.set(x,y,waterAt(x,y)+.04);
   point.scale.setScalar(Math.max(1,9/unit));
   destination.visible=p.steps.length>0;
   if(destination.visible){const [a,b]=p.steps.at(-1);destination.position.set(a,b,waterAt(a,b)+.08)}
   rain.visible=hk&&f.rain>1&&z<4.55;
   if(rain.visible){
    rain.geometry.setDrawRange(0,Math.round(Math.min(1,f.rain/270)*680)*36);
    rain.position.set(x,y,ground-(t*9%6));
   }
  }
  if(detail!==s.section){s.section=detail;gl.shadowMap.needsUpdate=true}
  gl.render(scene,camera);
 }
 function groundAt(u,v){
  const point=new T.Vector3(u,v,0).unproject(camera);
  const dir=camera.getWorldDirection(new T.Vector3());
  if(hk){
   // Intersect the draped map, not a plane at sea level.
   let a=(130-point.z)/dir.z,b=-point.z/dir.z;
   for(let i=0;i<18;i++){
    const t=(a+b)/2;
    if(point.z+dir.z*t>hkGround(point.x+dir.x*t,point.y+dir.y*t))a=t;else b=t;
   }
   return point.addScaledVector(dir,b);
  }
  return point.addScaledVector(dir,-point.z/dir.z);
 }
 function project(x,y,z){
  const p=new T.Vector3(x,y,z).project(camera);
  return [(p.x+1)/2,(1-p.y)/2];
 }
 return {draw,groundAt,project,map:city.map};
}

export function caseView(el,changed){
 const canvas=el.querySelector('#caseMap'),mini=el.querySelector('#caseLocator'),stick=el.querySelector('#caseStick');
 const pins=el.querySelector('#casePins');
 const ctx=canvas.getContext('webgl2',{alpha:true,antialias:true});
 const gl=ctx?new T.WebGLRenderer({canvas,context:ctx,alpha:true}):null;
 if(gl){
  gl.setPixelRatio(Math.min(devicePixelRatio,1.65));gl.shadowMap.enabled=true;
  gl.shadowMap.type=T.PCFSoftShadowMap;gl.shadowMap.autoUpdate=false;
 }else el.classList.add('caseFlat');
 const worlds={},held=new Set();
 let s,old=0,job=0,dirty=true,clock=0,axis=null,drag=false,panMode=false;
 let w,h;
 const sleep=()=>{held.clear();axis=null;stick.firstElementChild.style.transform='';if(s)s.walker.clear()};
 const invalidate=()=>{dirty=true;if(!job&&s)job=requestAnimationFrame(tick)};
 const moving=()=>s&&s.z>=1.54;
 function focus(id){
  const point=(s.city==='hk'?transects:cells)[id];
  s.walker=walkerOnMap(worlds[s.city].map,point.x,point.y,Math.PI/2);
  el.querySelector('#caseNearest').textContent='';
  s.cell=id;s.pan={x:0,y:0};invalidate();
 }
 function zoom(f){
  if(!s)return;
  s.goal=retarget(s.z,s.goal,f);s.pan={x:0,y:0};invalidate();
 }
 function go(x,y){
  if(!moving())return;
  s.pan={x:0,y:0};
  const ok=s.walker.go(x,y,6);
  el.querySelector('#casePath').textContent=ok?'Walking · Esc stops':'Choose an open street';
  invalidate();
 }
 function tap(surface,x,y){
  const r=surface.getBoundingClientRect(),u=(x-r.left)/r.width,v=(y-r.top)/r.height;
  if(surface===mini||!gl){if(s.city==='hk')go(u*1200-600,550-v*1100);else go(u*110-55,42-v*78)}
  else if(moving()){
   const p=worlds[s.city].groundAt(u*2-1,1-v*2);go(p.x,p.y);
  }
 }
 mini.onclick=e=>tap(mini,e.clientX,e.clientY);
 bindView(canvas,{overlay:pins,mode:()=>panMode?'pan':'orbit',busy:on=>{drag=on;canvas.style.cursor=on?'grabbing':'grab'},
  pick:(x,y)=>tap(canvas,x,y),zoom,
  orbit:(x,y)=>{
   if(!s)return;
   if(moving()){s.yaw+=x*.008;s.tilt=clamp(s.tilt+y*.006,-.33,.38)}
   else s.cutYaw=clamp(s.cutYaw+x*.006,-.81,.81);
   invalidate();
  },pan:(x,y)=>{if(s){s.pan.x=clamp(s.pan.x+x,-w*.45,w*.45);s.pan.y=clamp(s.pan.y+y,-h*.42,h*.42);invalidate()}}
 });
 function key(e){
  if(!s||document.querySelector("#caseTrial[open]")||e.metaKey||e.ctrlKey||e.altKey||e.target.closest?.('input,select:not(#city),textarea,dialog,[contenteditable],#investigator'))return;
  const k=e.key.toLowerCase();
  if(e.type==='keyup'){held.delete(k);return}
  if(['w','a','s','d','shift'].includes(k)&&moving())held.add(k);
  else if(k==='+'||k==='=')zoom(1.53);
  else if(k==='-')zoom(1/1.53);
  else if(k==='escape'){sleep();el.querySelector('#casePath').textContent=''}
  else if(k==='f'){s.pan={x:0,y:0};panMode=false;el.querySelector('#casePan').setAttribute('aria-pressed','false')}
  else if(k==='arrowleft'||k==='arrowright'){
   const turn=k==='arrowleft'?-.12:.12;
   if(moving())s.yaw+=turn;else s.cutYaw=clamp(s.cutYaw+turn,-.81,.81);
  }else return;
  if(k!=='shift')e.preventDefault();invalidate();
 }
 document.addEventListener('keydown',key);
 window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()));
 addEventListener('blur',sleep);document.addEventListener('visibilitychange',sleep);
 function steer(e){
  const r=stick.getBoundingClientRect(),x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height/2;
  const radius=r.width*.32,n=Math.max(radius,Math.hypot(x,y));
  axis=[x/n,-y/n];stick.firstElementChild.style.transform='translate('+x*radius/n+'px,'+y*radius/n+'px)';invalidate();
 }
 stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);steer(e)};
 stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId))steer(e)};
 stick.onlostpointercapture=stick.onpointercancel=stick.onpointerup=()=>{axis=null;stick.firstElementChild.style.transform=''};
 new ResizeObserver(invalidate).observe(canvas);
 function map(surface){
  const c=surface.getContext('2d'),f=s.frames[s.minute];
  c.save();c.scale(surface.width/110,surface.height/78);
  c.fillStyle='#d2dcb9';c.fillRect(0,0,110,78);
  if(surface===canvas&&!moving()){
   // Keep the cross-section controls meaningful without WebGL.
   const york=s.city==='york',stack=band(s.z)==='stack',gap=stack?s.spread*2:0;
   c.fillStyle='#e6eee4';c.fillRect(0,0,110,78);
   const rows=configs[s.city].layers;
   const ratios=york?[(f.foss-8)/2,f.gate?.12:1,f.pumps/8,1]:[f.rain/360,f.depth[s.cell]*2,f.rates[s.cell]*360,f.tank.stored/47000];
   rows.forEach((name,i)=>{
    if(stack&&!s.flags[i])return;
    const y=28+i*6+(i-1.5)*gap;
    c.fillStyle='#fff9e9';c.fillRect(17,y,76,5.8);
    c.fillStyle=['#88c9dc','#5eb1b6','#27778c','#bc8e63'][i];c.fillRect(40,y,53*clamp(ratios[i],0,1),5.8);
    c.font='3px sans-serif';c.fillStyle='#123e41';c.fillText(name,19,y+4);
   });
   c.restore();return;
  }
  if(s.city==='hk'){mapWTS(c,s,f);c.restore();return}
  if(s.city==='york'){
   c.fillStyle='#458b9c';c.fillRect(48,0,14,78);
   c.fillStyle='#eedaba';for(const y of [28,50])c.fillRect(46,y-2.8,18,5.6);
  }
  for(const {x,y,id} of cells){
   c.fillStyle='#f7edda';c.fillRect(x+51,42-y-5.5,8,11);
   c.fillStyle='rgba(4,116,155,'+Math.min(.95,f.depth[id]*3)+')';c.fillRect(x+51,42-y-5.5,8,11);
  }
  c.fillStyle='#b64018';c.strokeStyle='white';c.lineWidth=.99;
  c.beginPath();c.arc(s.walker.x+55,42-s.walker.y,2.7,0,7);c.fill();c.stroke();c.restore();
 }
 function tick(now){
  job=0;if(!s||document.hidden)return;
  const dt=clamp((now-old)/1000,0,.07);old=now;
  const prev=band(s.z),p=s.walker;
  const motion=s.motion&&!drag;
  if(s.z!==s.goal){
   s.z=s.motion?approach(s.z,s.goal,dt):s.goal;
   dirty=true;
  }
  if(prev!==band(s.z)){if(!moving())sleep();changed('view')}
  const x=Number(held.has('d'))-Number(held.has('a')),y=Number(held.has('w'))-Number(held.has('s'));
  const manual=axis||((x||y)?[x,y]:null);
  if(moving()&&(manual||p.steps.length||p.pace)){
   p.step(dt,manual?direction(...manual,s.yaw):null,held.has('shift')?9:4.5);
   s.pan={x:0,y:0};dirty=true;
   if(!p.steps.length)el.querySelector('#casePath').textContent='';
   const id=(s.city==='hk'?closest:nearestCell)(p.x,p.y);
   if(id!==s.cell){s.cell=id;changed('cell')}
   if(s.city==='hk'){
    const at=transects[id];
    const distance=Math.hypot(at.x-p.x,at.y-p.y);
    el.querySelector('#caseNearest').textContent=distance>8?'Nearest probe · '+Math.round(distance)+' m away':'';
   }
  }
  if(motion)clock+=dt;
  if(dirty||motion){
   const width=canvas.clientWidth,height=canvas.clientHeight;
   if(!width||!height)return;
   if(width!==w||height!==h){
    w=width;h=height;
    if(gl)gl.setSize(w,h,false);else{canvas.width=w;canvas.height=h}
   }
   if(gl)worlds[s.city].draw(s,s.frames[s.minute],s.z,clock,w,h);
   else map(canvas);
   if(dirty){
    map(mini);
    pins.hidden=!gl||band(s.z)!=='district';
    if(!pins.hidden){
     const cfg=configs[s.city];
     cfg.sites.forEach((id,i)=>{
      const b=pins.children[i],p=(s.city==='hk'?transects:cells)[id],value=s.frames[s.minute].depth[id];
      const [u,v]=worlds[s.city].project(p.x,p.y,(p.elevation??0)+value+.35);
      b.style.left=(100*u)+'%';b.style.top=(100*v)+'%';
      b.classList.toggle('pinBelow',s.city==='hk'&&(i===0||i===2&&w<550));
      b.hidden=u<.08||u>.92||v<.1||v>.9;
      b.firstElementChild.textContent=cfg.places[i];
      b.lastElementChild.textContent=(value*100).toFixed(1)+' cm';
     });
    }
   }
   dirty=false;
  }
  if(motion||s.z!==s.goal||manual||p.steps.length||p.pace)invalidateFrame();
 }
 function invalidateFrame(){if(!job)job=requestAnimationFrame(tick)}
 document.addEventListener('visibilitychange',invalidate);
 return {focus,zoom,invalidate,stop:sleep,flat:!gl,
  pan(){panMode=!panMode;return panMode},
  show(state){
   sleep();s=state;panMode=false;el.querySelector('#casePan').setAttribute('aria-pressed','false');
   el.querySelector('#casePath').textContent='';
   el.querySelector('#caseNearest').textContent='';
   if(!s)return;
   worlds[s.city]??=build(s.city==='hk',gl);
   pins.replaceChildren(...configs[s.city].sites.map(id=>{
    const btn=document.createElement('button');
    btn.innerHTML='<span></span><b></b>';btn.onclick=()=>{focus(id);s.goal=3;changed('cell')};return btn;
   }));
   if(!s.walker)focus(s.cell);
   if(gl)gl.shadowMap.needsUpdate=true;
   invalidate();
  }};
}
