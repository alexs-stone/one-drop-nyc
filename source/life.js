import {finishSurface} from './grain.js';
import * as T from 'three';
import {streetSet} from './neighborhood.js';

import {v,rng,part,ball,hoop,sticker} from './forms.js';
import {clamp} from './weather.js';
const {cos,sin,PI}=Math;
function soften(){
 const c=document.createElement('canvas');c.width=c.height=128;
 const ctx=c.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,62);
 grad.addColorStop(0,'rgba(37,24,15,.6)');grad.addColorStop(.52,'rgba(37,24,15,.27)');grad.addColorStop(1,'rgba(37,24,15,0)');
 ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);return new T.CanvasTexture(c)
}
export function diorama(players){
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-3,3,2,-2,.1,120);
 const front=part(scene);
 const {sign,staff,repaint,fixed,house}=streetSet(front);
 const surfaces=[fixed,house].map(m=>finishSurface(m,'porch'));
 const sky=new T.HemisphereLight(0xfffcf1,0xd8dfed,1.88);sky.position.set(0,0,1);
 const light=new T.DirectionalLight(0xffedce,2.73);
 light.position.set(-3.8,-4.4,8);light.target.position.set(0,1,.3);
 light.castShadow=true;light.shadow.mapSize.set(1024,1024);light.shadow.bias=-.00032;light.shadow.normalBias=.012;
 Object.assign(light.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.2,far:30});
 const rim=new T.DirectionalLight(0xbce6ff,.54);rim.position.set(3.2,1,2.6);
 scene.add(light,light.target,sky,rim);
 // Folded paper boat stranded on the asphalt, then lifted by the same water plane.
 const boat=part(scene);
 function fold(color,...points){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));g.computeVertexNormals();
    const m=new T.Mesh(g,new T.MeshStandardMaterial({side:T.DoubleSide,color,roughness:.86}));
    m.castShadow=true;boat.add(m);
 }
 for(const side of [-1,1]){
    let keel=[0,.087*side,0],bow=[.266*side,0,.137],peak=[0,0,.23],back=[-.266*side,0,.137];
    fold('#f2e0ba',keel,bow,back);
    fold('#fdf4d5',peak,[.144,.058*side,.055],[-.144,.058*side,.055]);
    fold('#d04c33',[0,.012*side,.118],bow,back);
    for(const j of [-1,1])fold('#eeb563',[.266*j,0,.137],[.151*j,0,.007],keel)
 }
 const map=soften();
 function ao(x,y,z,l,w){
   const s=new T.Mesh(new T.PlaneGeometry(l,w),new T.MeshBasicMaterial({map,transparent:true,opacity:.76,depthWrite:false}));
   scene.add(s);s.position.set(x,y,z);return s;
 }
 for(let [x,y,l,w] of [[-2.48,.54,.92,.63],[2.15,.4,.91,.65],[.4,1.38,3.16,.89],[-3.54,.79,1.35,.94],[4.16,1.301,1.28,1.18]])ao(x,y,.129,l,w);
 const pawShadow=ao(0,0,.018,1.15,.61),footShadow=ao(0,0,.127,.96,.44);
 const halo=hoop(staff,'#ff6b2f',0,0,.34,.104,.017);
 const rt=new T.WebGLRenderTarget(784,492,{depthBuffer:true,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
 const mirror=new T.OrthographicCamera(),plane=new T.Plane(v(0,0,1),0);
 const uniforms={t:{value:0},h:{value:0},wet:{value:0},pup:{value:new T.Vector2()},eye:{value:v(0,0,1)},flipped:{value:rt.texture},swim:{value:0}};
 const sheet=new T.Mesh(new T.PlaneGeometry(27,14),new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
 vertexShader:`varying vec2 xy;varying vec4 projected;
 void main(){xy=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);projected=gl_Position;}`,
 fragmentShader:`
 uniform float t;uniform float h;uniform float wet;uniform float swim;uniform vec2 pup;uniform sampler2D flipped;
 varying vec2 xy;varying vec4 projected;
 float rand(vec2 p){return fract(sin(dot(p,vec2(43.13,71.83)))*12176.69);}
 float noise(vec2 uv){
 vec2 f=fract(uv);vec2 i=floor(uv);f=f*f*(3.-2.*f);
 return mix(mix(rand(i),rand(i+vec2(1.,0.)),f.x),mix(rand(i+vec2(0.,1.)),rand(i+vec2(1.)),f.x),f.y);}
 void main(){
 vec2 q=xy;
 float pavement=smoothstep(.09,.112,q.y);
 float pocket=noise(q*vec2(1.8,3.8))*.018+noise(q*.75)*.012;
 float tideLine=h-.119*pavement;
 float film=smoothstep(-.006,.007,tideLine-pocket+.005);
 if(film<.01) discard;
 vec2 uv=projected.xy/projected.w*.5+.5;
 float dist=length((q-pup)*vec2(.68,1.));
 float wake=sin(38.*dist-5.*t)*exp(-3.*dist);
 float w=noise(q*vec2(5.,14.)+vec2(t*.63,t*.37))*.62+noise(q*vec2(11.,18.)-t*.8)*.38;
 float glint=smoothstep(.727,.92,w)*.54;
 float flow=noise(q*vec2(1.4,8.)+vec2(.63*t,-.09*t));
 float foam=exp(-abs(q.y-.096)*100.)*(.18+.75*w)*(1.-smoothstep(.10,.14,h));
 float fine=noise(q*vec2(23.,41.)+t*.41);
 glint+=.43*smoothstep(.73,.96,fine)*smoothstep(.56,.81,flow)+foam;
 float rings=0.;
 for(int i=0;i<2;i++){
 vec2 c=q*float(3+i)+float(i)*.43;
 float d=length(fract(c)-.5);float a=fract(t*1.4+rand(floor(c)));
 rings+=(1.-smoothstep(.002,.019,abs(a*.37-d)))*(1.-a)*wet*.66;
 }
 vec2 offset=vec2((w-.5)*.018,(noise(q*vec2(4.,9.)+t*.54)-.5)*.048+wake*.035);
 offset+=vec2(flow-.5,fine-.5)*.008;
 offset*=.45+.92*wet+.45*smoothstep(.0,.48,h);
 vec3 refl=texture2D(flipped,vec2(1.-uv.x,uv.y)+offset).rgb;
 vec3 base=mix(vec3(.073,.39,.43),vec3(.009,.175,.23),smoothstep(.07,.92,h));
 vec3 surface=mix(base,refl,.32+.23*w+.07*flow)+vec3(.008,.031,.046);
 surface*=.82+.23*smoothstep(.06,.57,dist);
 surface+=vec3(.15,.188,.107)*(1.-film);
 float edge=smoothstep(.115,.68,swim)*max(wake,0.);
 surface+=vec3(.72,.94,.98)*(glint+rings+edge*.72);
 gl_FragColor=vec4(surface,film*(.47+.39*smoothstep(.01,.78,h)));
 #include <colorspace_fragment>
 }`}));
 sheet.renderOrder=5;scene.add(sheet);
 // Reflect the above-water scene across the current waterline using an orthographic mirror camera.
 const rand=rng(720);
 const streaks=new Float32Array(6*900),drops=Array.from({length:900},()=>[rand()*25-12.5,rand()*8-5,rand()]);
 const rg=new T.BufferGeometry();rg.setAttribute('position',new T.BufferAttribute(streaks,3));
 const rain=new T.LineSegments(rg,new T.LineBasicMaterial({color:'#dcf5fc',transparent:true,opacity:.41,depthWrite:false}));
 rain.renderOrder=6;rain.frustumCulled=false;scene.add(rain);
 const spray=part(scene),splashes=[];
 const leaves=[];
 for(let i=0;i<11;i++){
    const leaf=part(scene);
    const blade=ball(leaf,['#dda331','#cd6339','#ba8c45','#a2a341'][i%4],0,0,0,.059,.027,.005,8);
    blade.rotation.y=.05;
    leaves.push({leaf,phase:rand()*6.28,x:-10.5+rand()*21,y:-.33-rand()*2.3});
 }
 const spurt=[];
 for(let j=0;j<25;j++){
    const dot=ball(scene,'#dcf1ec',0,0,0,.012,.012,.04,6);dot.castShadow=false;
    spurt.push({dot,phase:rand(),angle:rand()*2*PI});
 }
 for(let i=0;i<19;i++){
   const bead=ball(spray,i%2?'#c0edee':'#f9f9e2',0,0,0,.013+rand()*.015,.013,.019+rand()*.016,7);
   bead.castShadow=false;bead.renderOrder=7;splashes.push(bead);
 }
 const ripples=Array.from({length:8},(_,i)=>{
   let ring=hoop(spray,'#ceefef',0,0,.4,1,.009);
   ring.material=new T.MeshBasicMaterial({color:0xd6faf4,transparent:true,opacity:.64,depthWrite:false});
   ring.castShadow=false;ring.renderOrder=8;return ring;
 });
 let frame,depth=0,stamp=-1,lastTime=-1,refreshed=false;
 let previousRoad='',board=sign;
 // Carry the actual porch, props and trees onto the street before switching
 // to mapped footprints. Its local frame remains aligned to the selected curb.
 function attach(parent,x,y,z,heading){
   if(front.parent!==parent)parent.add(front);
   front.position.set(x,y,z);front.rotation.z=heading;
 }
 function update(s){
   attach(scene,0,0,0,0);front.visible=true;
   if(players.group.parent!==scene){
     scene.add(players.group);players.group.position.set(0,0,0);players.group.rotation.z=0;players.group.visible=true;
   }
   frame=s;depth=s.f.depth[s.node.id];stamp=-1;
   const title={'BCH 84 ST':'BEACH 84 ST','BCH 85 ST':'BEACH 85 ST','BCH 86 ST':'BEACH 86 ST','BCH CHANNEL DR':'CHANNEL DR','ROCKAWAY FWY':'ROCKAWAY FWY'}[s.node.road];
   if(title!==previousRoad){
     previousRoad=title;
     repaint(Math.max(0,['BCH 84 ST','BCH 85 ST','BCH 86 ST','BCH CHANNEL DR'].indexOf(s.node.road)));
     board.removeFromParent();board.geometry.dispose();board.material.map.dispose();board.material.dispose();
     board=sticker(front,title,-2.034,.461,2.692,1.275,.338,'#fffae8','#14604f');
   }
 }
 // Cut the obstructing row of facades away when orbiting behind it.
 const facadeCut=new T.Plane(v(0,-1,-.37).normalize(),2);
 function render(renderer,t,pose,w,h,target=null){
   const {x,y,z,a,p,zoom}=pose;
   const narrow=w<530&&h>w*.75;
   const size=Math.max(narrow?4.58:7.18,(narrow?3.77:4.27)*w/h)/zoom;
   camera.left=-size/2;camera.right=size/2;camera.top=size*(h*.5-pose.lift)/w;camera.bottom=camera.top-size*h/w;
   let focus=v(x,y,z);
   camera.position.set(sin(a)*cos(p)*15,-cos(a)*cos(p)*15,sin(p)*15).add(focus);
   camera.up.set(0,0,1);camera.lookAt(focus);camera.updateProjectionMatrix();camera.updateMatrixWorld();
   const intensity=frame.f.intensity/120,level=depth+.009;
   surfaces.forEach(u=>u.value=intensity);
   light.intensity=2.76-intensity*1.91;
   rim.intensity=.65+intensity*.34;
   sky.color.setRGB(1.-intensity*.26,.99-intensity*.17,.91+intensity*.071);
   light.position.x=-6.1+frame.minute*.021;
   sky.intensity=1.81+intensity*.21;
   const actor=players.update(t,depth,intensity,narrow);
   for(const {leaf,phase,x:lx,y:ly} of leaves){
     const drift=clamp((depth-.008)*18,0,1);
     leaf.position.set(lx+drift*.61*sin(t*.51+phase),ly+drift*.21*cos(t*.97+phase),Math.max(.009,level+.004));
     leaf.rotation.z=phase+drift*(sin(t+phase)*.31+t*.17)
   }
   for(const {dot,phase,angle} of spurt){
     dot.visible=intensity>.1;
     if(!dot.visible)continue;
     let u=(phase+t*1.92)%1,r=.656;
     dot.position.set(actor.person.x-.26+r*cos(angle),actor.person.y+.22+r*sin(angle),level+(2.05-level)*(1-u*u));
     dot.scale.z=.003+.054*u;
   }
   pawShadow.position.set(actor.paw.x,actor.paw.y,.019);pawShadow.material.opacity=.69*(1-actor.swim);
   footShadow.position.set(actor.person.x,actor.person.y,.132);
   const float=clamp((depth-.016)/.125,0,1);
   boat.position.set(-1.78+.5*float*sin(.53*t),-1.115+.29*float*cos(t*.65),.007+Math.max(0,level-.015)+float*.012*sin(3*t));
   boat.rotation.set(.09*float*sin(t*2.37),.071*float*cos(2.9*t),.31+.36*float*cos(.95*t));
   halo.position.z=level;
   uniforms.t.value=t;uniforms.h.value=depth;uniforms.wet.value=intensity;uniforms.swim.value=actor.swim;
   uniforms.pup.value.set(actor.paw.x,actor.paw.y);
   rain.visible=intensity>.008;
   const n=Math.floor(900*intensity);
   for(let i=0;i<n;i++){
     const [x,y,s]=drops[i],z=(1-((s+t*1.4)%1))*5+level;
     streaks.set([x+.124*z,y,z,x+.124*z+.019,y,z+.155],i*6)
   }
   rg.setDrawRange(0,n*2);rg.attributes.position.needsUpdate=true;
   spray.visible=depth>.04;
   splashes.forEach((b,i)=>{
      const u=(t*2.86+i*.642)%1;
      b.position.set(actor.paw.x+.28*sin(i*2.42)+.22*u*cos(i*3.5),actor.paw.y+(.143+u*.2)*(i%2?-1:1),level+sin(u*PI)*(.053+.098*(i%4)/4));
   });
   ripples.forEach((b,i)=>{
     const phase=(t*.875+i*.273)%1,pt=i<4?actor.paw:i<6?actor.person:actor.fish[i-6];
     b.visible=i<4||i<6&&depth>.12||depth>=.42;
     b.position.set(pt.x,pt.y,level+.008);
     b.scale.set(.24+phase*.62,.135+phase*.371,.84);
     b.material.opacity=(1-phase)*.91
   });
   sheet.position.z=level;
   const submerged=depth>.001;
   if(submerged&&(stamp<0||t-lastTime>.078||stamp!==a+zoom+p+x+y+w+h)){
     lastTime=t;stamp=a+zoom+p+x+y+w+h;
     mirror.copy(camera);mirror.position.z=2*level-camera.position.z;
     mirror.up.set(0,0,-1);mirror.lookAt(x,y,2*level-z);mirror.updateMatrixWorld();
     sheet.visible=false;spray.visible=false;rain.visible=false;
     plane.constant=-level+.001;renderer.clippingPlanes=[plane];
     renderer.setRenderTarget(rt);renderer.setClearColor(0xb7d8e3,1);
     renderer.shadowMap.needsUpdate=true;renderer.render(scene,mirror);
     renderer.setRenderTarget(target);renderer.setClearColor(0x000000,0);
     renderer.clippingPlanes=[];spray.visible=depth>.04;rain.visible=intensity>.008;
   }
   sheet.visible=submerged;
   renderer.shadowMap.needsUpdate=true;
   const rear=clamp((.045-cos(a))/.23,0,1);
   if(rear){
     facadeCut.constant=2.38+6.4*(1-rear)**3;
     renderer.clippingPlanes=[facadeCut];
   }
   renderer.setRenderTarget(target);
   try{renderer.render(scene,camera)}finally{
     renderer.setRenderTarget(null);renderer.clippingPlanes=[];
   }
 }
 return {update,render,attach,front}
}
