import {frameTrial} from './frame-trial.mjs';
import {inletView} from './inlet-view.js';
import {cast} from './cast.js';
import {diorama} from './life.js';
import * as T from 'three';
import M from './mesh.json';
import {build,D} from './model.js';
import {cityMap,walkerOnMap,direction} from './city.mjs';
import {walkingScene} from './city-view.js';
import {walkControls} from './roam-ui.js';
import {bindView} from './controls.mjs';
import {V,weather,clamp} from './weather.js';
import {anchor,retarget,offset,approach,interval,ramp,reveal,sceneMode,band} from './travel.mjs';
import {section} from './section.js';
const {min,max,sin,cos,abs,PI}=Math,$=k=>document.getElementById(k);
const nearest=(x,y)=>M.nodes.reduce((best,n,i)=>Math.hypot(n.x-x,n.y-y)<Math.hypot(M.nodes[best].x-x,M.nodes[best].y-y)?i:best,0);
M.nodes.forEach((n,i)=>n.id=i);
function axis(node){
 const matches=M.edges.filter(e=>e.includes(node.id)).map(e=>M.nodes[e.find(i=>i!==node.id)]);
 const b=matches.find(a=>a.road===node.road)||matches[0];
 let angle=Math.atan2(b.y-node.y,b.x-node.x)-PI/2;
 while(angle>PI/2)angle-=PI;
 while(angle<-PI/2)angle+=PI;
 if((node.road==='BCH CHANNEL DR'||node.road==='ROCKAWAY FWY')&&angle>0)angle-=PI;
 return angle;
}
const mix=(a,b,t)=>a+(b-a)*t;
function aim(cam,{x,y,z,a,p},px,w,h,lift=0){
 const focus=V(x,y,z);
 cam.left=-w/(2*px);cam.right=-cam.left;
 cam.top=(h/2-lift)/px;cam.bottom=cam.top-h/px;
 cam.position.set(sin(a)*cos(p)*550,-cos(a)*cos(p)*550,sin(p)*550).add(focus);
 cam.up.set(0,0,1);cam.lookAt(focus);cam.updateProjectionMatrix();cam.updateMatrixWorld();
 return focus;
}
// The porch and map are both live 3D models. They share the same cast, time,
// orthographic scale and screen-space origin throughout their short overlap.
export function porchBlend(){
 const target=new T.WebGLRenderTarget(1,1);
 target.texture.colorSpace=T.SRGBColorSpace;
 const screen=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,2);
 const ink=new T.MeshBasicMaterial({map:target.texture,transparent:true,depthTest:false,depthWrite:false});
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),ink);quad.position.z=-1;screen.add(quad);
 return {target,draw(renderer,opacity){
   ink.opacity=opacity;renderer.autoClear=false;
   try{renderer.render(screen,lens)}finally{renderer.autoClear=true}
 }};
}
export function start({pick,layout,staticMode,arrive,focusSite,visit}){
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,1300),detail=camera.clone();
 const canvas=$('map'),view=$('view'),ray=new T.Raycaster(),ctx=canvas.getContext('webgl2',{alpha:true,antialias:true});
 if(!ctx){staticMode();return {update(){},reset(){},seek(){},zoom(){},pan(){},dirty(){},still:true}}
 const renderer=new T.WebGLRenderer({canvas,context:ctx,alpha:true,antialias:true});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
 const players=cast(scene),model=build(scene),world=weather(scene,model),cut=section(scene);
 const slicePlane=new T.Plane(),clip=[slicePlane],blend=porchBlend();
 let lost=false,life,layersView,current,node,dirty=true,refresh=true,localRate=0;
 let position=2,goal=2,lastMove=0,frame,panX=0,panY=0,yaw=0,pitch=0;
 let panning=false,down=false,w=0,h=0,px=1,dpr=0,old=0,animElapsed=0;
 const prefers=matchMedia('(prefers-reduced-motion: reduce)');
 const walking=new Set();
 let tourReady=0,entry=null,eye=null,city=null,map=null,automatic=false,visiting=false,leg=0,stick=null,run=false;
 const district=walkingScene(scene,model);
 const ground=(x,y)=>[.008,.135,.163][map.ground(x,y)];
 const controls=walkControls({destination,steer,stop:halt,follow});
 const measuring=()=>city&&position>=1.54;
 const routeStops=[91,76,11,25,54,38,2,66,26,16,5,80];
 function town(){return map??=cityMap(D,model.obstacles)}
 function startPoint(){
   const a=axis(node)+PI/2,u=players.path.x,v=-min(.91,node.w*.18);
   return [node.x+u*cos(a)-v*sin(a),node.y+u*sin(a)+v*cos(a)];
 }
 function follow(){
   eye=eye==null?(city?{x:city.x,y:city.y}:players.path.x):null;
   panX=panY=0;dirty=true;
 }
 function enter(){
   if(city)return;
   if(life&&frame.street===0&&position>=1.96&&!prefers.matches){
     entry={pose:frame.lifePose,elapsed:0};
   }
   const [x,y]=startPoint();
   city=walkerOnMap(town(),x,y,frame.pose.a);
   city.bearing=frame.pose.a-yaw;city.screenX=players.path.x;
   city.waterAt=world.waterAt;
   [city.dogX,city.dogY]=map.move(city.x,city.y,cos(city.yaw)*.93,sin(city.yaw)*.93);
   if(eye!=null)eye={x:city.x,y:city.y};
   dirty=refresh=true;
 }
 function leave(){
   tourReady=0;
   if(!city)return;
   entry=null;city=null;automatic=false;district.hide();release();
   eye=null;dirty=refresh=true;
 }
 function snapshot(){
   if(!city)return null;
   const {x,y,dogX,dogY,yaw:face,bearing,screenX,distance}=city;
   return {cell:node.id,x,y,dogX,dogY,face,bearing,screenX,distance,yaw,pitch};
 }
 function restore(saved,id){
   if(!saved||id!==saved.cell)return;
   city=walkerOnMap(town(),saved.x,saved.y,saved.face);
   const {dogX,dogY,bearing,screenX,distance}=saved;
   Object.assign(city,{dogX,dogY,bearing,screenX,distance,waterAt:world.waterAt});
   automatic=false;yaw=saved.yaw;pitch=saved.pitch;dirty=refresh=true;
 }
 function halt(){
   const busy=!!(city?.steps.length||automatic||walking.size||stick);
   automatic=false;city?.clear();release();dirty=true;return busy;
 }
 function takeOver(){
   $('walkNote').hidden=true;enter();automatic=false;city.clear();
   if(position>=4.47&&goal>=4.47){goal=3.18;lastMove=performance.now()}
   dirty=true;
 }
 function steer(x,y){
   if(!x&&!y){stick=null;if(city)city.pace=0;dirty=true;return}
   if(position<1.54||!frame)return;
   if(!stick){takeOver();walking.clear()}
   stick=[x,y];
 }
 let messageTimer;
 function message(text){
   const note=$('walkNote');note.textContent=text;note.hidden=false;
   clearTimeout(messageTimer);messageTimer=setTimeout(()=>note.hidden=true,1800);
 }
 function destination(x,y){
   if(!frame||position<1.54)return;
   const [u,v]=town().nearest(x,y);
   if(Math.hypot(u-x,v-y)>1.6){message('Choose open ground or a street');return}
   release();enter();
   if(!city.go(u,v)){message('No clear path');return}
   $('walkNote').hidden=true;automatic=false;eye=null;panX=panY=0;dirty=true;
   if(position>=4.47){goal=3.18;lastMove=performance.now()}
 }
 function nextLeg(){
   const n=M.nodes[routeStops[leg++%routeStops.length]];
   if(!city.go(n.x,n.y,4))automatic=false;
 }
 function advanceCity(dt,manual,motion){
   if(!city||position<1.54)return;
   const {x,y}=city;
   const axisInput=stick||[Number(walking.has('KeyD'))-Number(walking.has('KeyA')),Number(walking.has('KeyW'))-Number(walking.has('KeyS'))];
   const heading=frame.pose.a;
   const velocity=manual?direction(...axisInput,heading):null;
   const depth=max(0,world.waterAt(x,y)-ground(x,y));
   const speed=(manual?(stick?3.35:run?5.35:2.25):automatic?1.69:4.55)*(1-min(.47,depth*.66));
   if(automatic&&motion&&!city.steps.length)nextLeg();
   if(automatic&&!motion)city.pace=0;
   else city.step(dt,velocity,speed);
   city.screenX+=(city.x-x)*cos(heading)+(city.y-y)*sin(heading);
   const id=nearest(city.x,city.y);
   const dist=n=>Math.hypot(n.x-city.x,n.y-city.y);
   if(id!==node.id&&dist(M.nodes[id])+.26<dist(node)){
     visiting=true;
     try{visit(id)}finally{visiting=false}
   }
   dirty=true;
 }
 const resetOffsets=()=>{panX=panY=yaw=pitch=0;eye=null;dirty=true};
 function seek(mode,z=anchor(mode)){
   if(z<1.54)halt();
   entry=null;position=goal=z;lastMove=0;resetOffsets();refresh=true;
 }
 function reset(){
   seek(band(position));
 }
 function apply(s){
   if(lost)return;
   if(!visiting&&(node!==s.node||current!==s)){leave();resetOffsets();players.reset();leg=0}
   node=s.node;current=s;dirty=refresh=true;
 }
 function zoom(scale,x,y){
   const next=retarget(position,goal,scale);
   if(next===goal)return;
   if(position===goal)lastMove=performance.now();
   // A wheel gesture starting over a location dives into that location.
   if(position>=4.65&&goal>=4.65&&scale>1&&x!=null&&y!=null&&frame){
     const box=canvas.getBoundingClientRect();
     const pin=document.elementFromPoint(x,y)?.closest('[data-pick^="site"]');
     let i=pin?Number(pin.dataset.pick.slice(4)):-1,best=min(w,h)*.125;
     if(i<0&&!city)M.sites.forEach((id,index)=>{
       const n=M.nodes[id],[cx,cy]=project([n.x,n.y,.4+current.f.depth[id]]);
       const d=Math.hypot(cx+box.left-x,cy+box.top-y);
       if(d<best){best=d;i=index}
     });
     if(i>=0&&M.sites[i]!==node.id)focusSite(i);
   }
   // A small touch-centroid drift should not send the entire district offscreen.
   const keep=Math.exp(-Math.abs(goal-next)*.82);
   panX*=keep;panY*=keep;
   goal=next;dirty=true;
 }
 // Camera distances grow geometrically. The selected road stays under the
 // camera through street and block; only the last leg recentres the full map.
 function compose(position){
   const tall=w<530&&h>w*.75, a=axis(node), heading=a+PI/2;
   const {street,section,layers}=reveal(position);
   const z=max(0,position-2),depth=current.f.depth[node.id];
   const split=Math.round(h*(tall?.49:.5)),strip=Math.round(split*section);
   const headroom=tall?64:38,homeWidth=max(tall?4.58:7.18,(tall?3.77:4.27)*w/h);
   const full=min(w/(tall?219:299),max(110,h-headroom)/(tall?235:196));
   const stops=[w/homeWidth,min(w/(tall?15.4:27),(h-headroom)/12),min(w/(tall?60:94),(h-headroom)/56),full];
   const step=interval(z),t=mix(step.t,ramp(0,1,step.t),.36);
   px=max(.025,Math.exp(mix(Math.log(max(.1,stops[step.from])),Math.log(max(.1,stops[step.to]??full)),t)))*(1+.19*section);
   const towardStreet=ramp(.44,1.10,z),towardMap=ramp(1.42,2.99,z),center=ramp(1.86,3,z);
   let tilt=mix(.305,.785,ramp(.22,.77,z))-.25*ramp(.79,1.28,z);
   const site=M.sites.indexOf(node.id);
   const streetA=a+mix([.67,-.46,.35,-.56][site]??.54,.14,ramp(1.05,1.78,z));
   const angle=mix(heading+.214,streetA,towardStreet);
   // Elevate the rear view over the sidewalk as the facade moves out of sight.
   tilt+=.39*ramp(.04,.64,-cos(angle-heading+yaw))*(1-ramp(.38,.86,z));
   const walkX=city?0:eye??players.path.x, lift=strip/2;
   const lifePose={x:walkX,y:.37-.41*section,z:mix(1.03,1.58,ramp(.22,.95,z))-.34*section,a:angle-heading+yaw,p:clamp(tilt+pitch+section*.22,.105,1.44),zoom:px*homeWidth/w,lift};
   const curb=min(3.04,node.w*.47),u=lifePose.x-5.4,v=lifePose.y+curb;
   const ax=node.x+u*cos(heading)-v*sin(heading),ay=node.y+u*sin(heading)+v*cos(heading);
   const slide=ramp(.84,1.46,z),geoX=mix(ax,node.x,slide),geoY=mix(ay,node.y,slide);
   const pose={x:mix(geoX,-60.5,center),y:mix(geoY,-.5,center),
     z:mix(mix(lifePose.z+.178,1.58,slide),tall?4:7,towardMap),
     a:mix(angle,tall?.114:.567,towardMap)+yaw,
     p:clamp(mix(tilt+section*.22,tall?.934:.568,towardMap)+pitch,.105,1.44)};
   if(city){
     // Street geometry changes underfoot, while the heading and player stay
     // in world coordinates. Only the district overview leaves follow range.
     const target=eye??city,far=ramp(2.02,3,z);
     pose.x=mix(target.x,-60.5,far);pose.y=mix(target.y,-.5,far);
     pose.z=mix(.91-.33*section,tall?4:6,far);
     pose.p=clamp(mix(.69+.23*ramp(0,1.4,z),tall?.934:.568,far)+pitch,.28,1.45);
     const rotation=(tall?.114:.567)-city.bearing;
     pose.a=city.bearing+yaw+far*Math.atan2(sin(rotation),cos(rotation));
     px*=mix(.69,1,ramp(0,.89,z));
   }
   offset(lifePose,panX,panY,px);offset(pose,panX,panY,px);
   const sectionPoint={x:node.x,y:node.y,angle:a,node};
   const focus=aim(camera,pose,px,w,h,lift);
   if(strip){
     slicePlane.normal.set(-sin(a),cos(a),0);slicePlane.constant=node.x*sin(a)-node.y*cos(a)+.015;
     const scale=min(w/(tall?16.8:23),split/(tall?13.4:11.2));
     aim(detail,{x:node.x,y:node.y,z:-2.32,a:a+.055+clamp(yaw*.25,-.43,.43),p:clamp(.207+pitch*.3,.09,.43)},scale,w,split);
   }
   return {position,street:city?1:street,section,strip,split,layers,heading,lifePose,focus,pose,sectionPoint,depth,curb,walkX,roaming:city,
     reflect:true,variant:strip?'slice':z<1.63?'street':'district'};
 }
 function project(point,cam=camera){
   const v=V(...point).project(cam);
   return [(v.x+1)*w/2,cam===camera?(1-v.y)*h/2:h-frame.strip+(1-v.y)*frame.split/2];
 }
 function render(){
   const ww=view.clientWidth,hh=view.clientHeight;
   if(!ww||!hh)return;
   const moving=down||position!==goal;
   const pixel=min(devicePixelRatio||1,1.7,1560/max(ww,hh))*(moving?.76:1);
   if(ww!==w||hh!==h||pixel!==dpr){
     w=ww;h=hh;dpr=pixel;renderer.setDrawingBufferSize(w,h,dpr);
   }
   const prior=frame;
   frame=compose(position);
   const {variant,street,strip,sectionPoint,layers}=frame;
   if(!city&&position<3.72&&!life)life=diorama(players);
   if(!city&&life&&position<3.72&&(refresh||!prior||prior.position>=3.72||street<1))life.update(current);
   if(street>0||strip){
     if(refresh||!prior||prior.variant!==variant||(!prior.street&&street>0)){
       world.update(current.f,node,variant,current.flags,0,current.minute,current.params,current.observedCm);
       renderer.shadowMap.needsUpdate=true;
     }
     if(strip)localRate=cut.update(sectionPoint,current.f,current.params.drain);
     cut.group.visible=false;
   }
   world.wake(city);
   if(city){
     world.grd.visible=false;
     city.base=ground(city.x,city.y);city.dogBase=ground(city.dogX,city.dogY);
     city.personDepth=max(0,world.waterAt(city.x,city.y)-city.base);
     city.dogDepth=max(0,world.waterAt(city.dogX,city.dogY)-city.dogBase);
     district.update(city,position,ground);
   }
   if(layers>0){
     layersView??=inletView();
     frame.labels=layersView.update(current,localRate,{w,h,position,yaw,pitch,panX,panY});
   }
   view.style.setProperty('--cut',strip+'px');
   view.classList.toggle('opening',layers>.01&&layers<.995);
   const tracking=eye==null?'follow':'free';
   if(view.dataset.camera!==tracking){
     view.dataset.camera=tracking;
     $('followHint').textContent=eye==null?'F · Free camera':'F · Follow';
   }
   view.dataset.roam=city?'on':'off';
   view.dataset.walk=(city?.screenX??players.path.x).toFixed(3);
   view.dataset.route=city?.steps.length?automatic?'auto':'walking':'idle';
   view.dataset.cell=String(node.id+1);
   view.dataset.bearing=frame.pose.a.toFixed(5);
   if(city){
     const [cx,cy]=project([city.x,city.y,.91]);
     view.dataset.screenX=(cx/w).toFixed(4);view.dataset.screenY=(cy/h).toFixed(4);
   }else{delete view.dataset.screenX;delete view.dataset.screenY}
   const [sx,sy]=city?[city.x,city.y]:startPoint();
   view.dataset.x=sx.toFixed(3);view.dataset.y=sy.toFixed(3);
   controls.draw(city??{x:sx,y:sy,steps:[]},frame.pose.a,position,project,automatic);
   view.dataset.zoom=position.toFixed(4);
   view.dataset.moving=String(position!==goal);
   $('scaleLine').style.setProperty('--travel',(position/5*100)+'%');
   layout(project,{w,h,rate:localRate,sectionProject:p=>project(p,detail),...frame});
   refresh=dirty=false;
 }
 // Render the same cell again through a clipped camera in a moving lower
 // viewport. Never let the cut plane, scissor or visibility leak to the map.
 function crossSection(t){
   const {strip,split}=frame;
   const prior=[players.group,model.buildings,world.sky,world.network,world.grd,district.shadow,district.trails].map(o=>[o,o.visible]);
   try{
     renderer.setScissorTest(true);renderer.setScissor(0,0,w,strip);
     renderer.setViewport(0,strip-split,w,split);
     renderer.clippingPlanes=clip;
     district.shadow.visible=district.trails.visible=players.group.visible=world.sky.visible=world.network.visible=world.grd.visible=false;
     cut.group.visible=true;model.buildings.visible=current.houses;
     cut.animate(t);renderer.render(scene,detail);
   }finally{
     renderer.clippingPlanes=[];renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);
     cut.group.visible=false;for(const [obj,visible] of prior)obj.visible=visible;
   }
 }
 function drawInlet(t){
       if(frame.layers>0){
         if(frame.layers===1)layersView.draw(renderer,t);
         else{
           // The inlet rises from the cut. A wheel stopped halfway always
           // leaves two solid, readable views instead of ghosted geometry.
           const amount=Math.round(h*frame.layers);
           renderer.setScissorTest(true);renderer.setScissor(0,0,w,amount);
           renderer.setViewport(0,amount-h,w,h);
           try{layersView.draw(renderer,t)}finally{
             renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);
           }
         }
       }
 }
 function drawWalk(t){
   if(frame.layers<1){
     if(players.group.parent!==scene)scene.add(players.group);
     if(life)life.front.visible=false;
     players.group.rotation.z=0;
     players.group.position.set(city.x,city.y,city.base);
     players.group.visible=true;
     players.update(t,city.dogDepth,current.f.intensity/120,w<530,city);
     if(frame.variant==='street'){
       renderer.shadowMap.needsUpdate=true;
       if(frame.reflect){world.reflect(renderer,camera,frame.focus,current.f);frame.reflect=false}
     }
     world.animate(t);renderer.render(scene,camera);
     if(frame.strip)crossSection(t);
   }
   drawInlet(t);
 }
 function draw(t,motion){
   if(!frame)return;
   if(city){
     if(entry){
       const q=ramp(0,.48,entry.elapsed);
       blend.target.setSize(canvas.width,canvas.height);
       life.update(current);
       life.render(renderer,t,{...entry.pose,p:entry.pose.p+.27*q,zoom:entry.pose.zoom*(1-.42*q)},w,h,blend.target);
       drawWalk(t);
       blend.draw(renderer,1-ramp(.12,1,q));return;
     }
     return drawWalk(t);
   }
   const {street,lifePose,heading,depth,variant,strip,curb}=frame;
   if(street<1){
     if(life.front.parent===scene)life.update(current);
     if(street===0){
       if(frame.layers<1){
         life.render(renderer,t,lifePose,w,h);
         if(strip){world.animate(t);crossSection(t)}
       }
       drawInlet(t);
       return;
     }
     blend.target.setSize(canvas.width,canvas.height);
     life.render(renderer,t,lifePose,w,h,blend.target);
     renderer.shadowMap.needsUpdate=true;
   }
   if(players.group.parent!==scene)scene.add(players.group);
   players.group.visible=true;
   players.group.rotation.z=heading;
   const anchorX=node.x-5.4*cos(heading)-curb*sin(heading),anchorY=node.y-5.4*sin(heading)+curb*cos(heading);
   players.group.position.set(anchorX,anchorY,.178);
   const detailWeight=1-ramp(3.36,3.72,position);
   if(life){
     if(detailWeight)life.attach(scene,anchorX,anchorY,.178,heading);
     life.front.visible=detailWeight>0;
   }
   if(players.group.visible)players.update(t,depth,current.f.intensity/120,w<530&&h>w*.75);
   if(variant==='street'&&motion)renderer.shadowMap.needsUpdate=true;
   if(variant==='street'&&frame.reflect){
     world.reflect(renderer,camera,frame.focus,current.f);frame.reflect=false;
   }
   world.animate(t);
   // Blend two full depth-tested passes only while the illustrative frontage
   // gives way to the surveyed footprint. Keeping the meshes opaque avoids
   // stippling and prevents interior walls showing through the facade.
   const changing=detailWeight>0&&detailWeight<1;
   if(changing){
     blend.target.setSize(canvas.width,canvas.height);
     renderer.setRenderTarget(blend.target);
     try{renderer.render(scene,camera)}finally{renderer.setRenderTarget(null)}
     life.front.visible=false;
   }
   renderer.render(scene,camera);
   if(street<1||changing)blend.draw(renderer,changing?detailWeight:1-street);

 }
 const countFrame=frameTrial();
 function tick(now){
   requestAnimationFrame(tick);
   if(!current||document.hidden||document.body.classList.contains('away'))return;
   if(position!==goal){
     const elapsed=clamp((now-lastMove)/1000,.005,.048);lastMove=now;
     const next=prefers.matches?goal:approach(position,goal,elapsed);
     const before=band(position);
     position=prefers.matches||abs(next-position)<=.145?next:position+.145*Math.sign(next-position);
     if(band(position)!==before){
       if(position<1.54)halt();
       arrive(sceneMode(position),band(position));
     }
     dirty=true;
   }
   const motion=current.motion&&!prefers.matches||current.forced;
   const manual=(walking.size>0||stick!==null)&&position>=1.54;
   if(entry){
     entry.elapsed+=clamp((now-old)/1000,0,.05);
     if(entry.elapsed>=.48||position!==goal||position<1.96)entry=null;
     dirty=true;
   }
   const moving=manual||!!(measuring()&&city.steps.length&&(!automatic||motion));
   if(!dirty&&(!(motion||moving)||now-old<1000/30))return;
   const dt=(motion||moving)?clamp((now-old)/1000,0,.09):0;
   if(city&&(dt||dirty))advanceCity(dt,manual,motion);
   if(dirty)render();
   animElapsed+=dt;
   old=now;draw(animElapsed+.75,motion);
   if(frame)countFrame?.();
 }
 function orbit(dx,dy){
   yaw-=dx*.0065;pitch=clamp(pitch+dy*.004,-.65,.68);dirty=true;
 }
 function pan(dx,dy){
   if(!frame)return;
   if(position>1.46&&position<(city?4.55:3.5)&&eye==null)eye=city?{x:city.x,y:city.y}:players.path.x;
   panX=clamp(panX+dx,-w*.49,w*.49);
   panY=clamp(panY+dy,-h*.76,h*.76);
   dirty=true;
 }
 function hit(x,y){
   if(!frame||position!==goal)return;
   if(band(position)==='stack'){pick('cross',node.id);return}

   const b=canvas.getBoundingClientRect();
   if(y-b.top>=h-frame.strip){pick('cross',node.id);return}
   ray.setFromCamera(new T.Vector2((x-b.left)/w*2-1,1-(y-b.top)/h*2),camera);
   if(!city&&band(position)==='life'){
     const point=ray.ray.intersectPlane(new T.Plane(V(0,0,1),-.17-frame.depth),V());
     if(point){
       const [u,v]=startPoint();
       destination(u+point.x-frame.focus.x,v+point.y-frame.focus.y);
     }
     return;
   }
   const obj=ray.intersectObjects(model.surface.visible?model.items.filter(el=>el.visible):[],false)[0];
   if(!obj)return;
   const key=obj.object.userData.ids[obj.faceIndex],{x:X,y:Y}=obj.point;
   if(key==='bay'||key?.startsWith('B')||key?.startsWith('CB'))pick(key);
   else if(obj.point.z<.32)destination(X,Y);
   else message('Choose open ground or a street');
 }
 bindView(canvas,{overlay:$('pins'),pan,zoom,orbit,pick:hit,mode:()=>panning?'pan':'orbit',busy:v=>{down=v;dirty=true;canvas.classList.toggle('busy',v)}});
 view.addEventListener('wheel',e=>{
   if(e.defaultPrevented||e.target.closest('#info,input,select'))return;
   e.preventDefault();
   const unit=e.deltaMode===1?16:e.deltaMode===2?h:1;
   zoom(Math.exp(clamp(-e.deltaY*unit*.002,-4,4)));
 },{passive:false});
 function release(){walking.clear();stick=null;controls.up();run=false;if(city)city.pace=0;dirty=true}
 window.addEventListener('keyup',e=>{
   if(walking.delete(e.code)){if(city&&!walking.size)city.pace=0;dirty=true}
   run=e.shiftKey;
 });
 window.addEventListener('blur',halt);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)halt()});
 document.addEventListener('focusin',e=>{if(e.target!==canvas){
   if(e.target.closest?.('input,textarea,[contenteditable=true],#network,#info,#askDrop,#links'))halt();
   else release();
 }});
 window.addEventListener('keydown',e=>{
   if(document.querySelector('#field[open]')||document.body.classList.contains('away')||e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented||position<1.54||!frame)return;
   if(e.target!==document.body&&e.target!==canvas&&!e.target.closest?.('#tools,#stations,#motion,#brand,#walkHint'))return;
   run=e.shiftKey;
   if(['KeyA','KeyD','KeyW','KeyS'].includes(e.code)){
     e.preventDefault();if(!e.repeat&&!walking.has(e.code)){takeOver();controls.up();walking.add(e.code)}
   }
   if(e.code==='KeyF'&&!e.repeat){e.preventDefault();follow()}
 });
 canvas.onkeydown=e=>{
   const key=e.key;
   if(key==='Home')reset();
   else if(['+','=','-'].includes(key))zoom(key==='-'?.74:1.36);
   else if(key.startsWith('Arrow'))(e.shiftKey?pan:orbit)(key==='ArrowLeft'?-32:key==='ArrowRight'?32:0,key==='ArrowUp'?-29:key==='ArrowDown'?29:0);
   else return;
   e.preventDefault()
 };
 new ResizeObserver(()=>{dirty=true;}).observe(view);
 canvas.addEventListener('webglcontextlost',()=>{lost=true;current=null;staticMode()});
 requestAnimationFrame(tick);
 return {update:apply,reset,zoom,seek,snapshot,restore,halt,position:()=>position,pan(){panning=!panning;canvas.style.cursor=panning?'move':'grab';return panning},dirty(){dirty=true}};
}
