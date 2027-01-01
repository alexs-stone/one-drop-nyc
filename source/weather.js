import * as T from 'three';
import {batch,D} from './model.js';
import M from './mesh.json';
import relief from './relief.json';
const {sin,cos,PI,abs,max,min}=Math;
export const V=(...a)=>new T.Vector3(...a);
export const clamp=(v,a,b)=>max(a,min(b,v));
export const solid=()=>new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.92});
export function weather(scene,model){
 let seed=1844;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const water=new T.BufferGeometry(),positions=[],indices=[],depths=new Float32Array(M.pts.length),points=new Map();
 M.pts.forEach(([x,y],i)=>{
   points.set(400*y+x,i);positions.push(x,y,0);
   const b=points.get(400*y+x-1),c=points.get(400*(y-1)+x),d=points.get(400*(y-1)+x-1);
   if(b!=null&&c!=null)indices.push(i,b,c);
   if(b!=null&&c!=null&&d!=null)indices.push(d,c,b);
 });
 water.setIndex(indices);water.setAttribute('position',new T.Float32BufferAttribute(positions,3));water.setAttribute('amount',new T.BufferAttribute(depths,1));
 const reflection=new T.WebGLRenderTarget(640,416,{minFilter:T.LinearFilter,magFilter:T.LinearFilter});
 const mirror=new T.OrthographicCamera();
 const surfacePlane=new T.Plane(V(0,0,1),0);
 const footprints={value:new T.Vector4(1e3,1e3,1e3,1e3)};
 const uniforms={footprints,time:{value:0},raining:{value:0},streetView:{value:0},tMirror:{value:reflection.texture}};
 const mat=new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,uniforms,clipping:true,
 vertexShader:`
 #include <clipping_planes_pars_vertex>
 attribute float amount; varying vec2 screenUV; varying float depth; varying vec2 xy;
 void main(){xy=position.xy;depth=amount;vec4 mvPosition=modelViewMatrix*vec4(position,1.);
 gl_Position=projectionMatrix*mvPosition;screenUV=gl_Position.xy/gl_Position.w*.5+.5;
 #include <clipping_planes_vertex>
 }`,fragmentShader:`
 #include <clipping_planes_pars_fragment>
 varying float depth; varying vec2 xy; varying vec2 screenUV; uniform sampler2D tMirror; uniform float streetView; uniform float time;uniform float raining;
 uniform vec4 footprints;
 float rippleSeed(vec2 g){return fract(sin(dot(g,vec2(43.13,71.83)))*12176.69);}
 float chop(vec2 q){
   vec2 f=fract(q),i=floor(q);f=f*f*(3.-2.*f);
   return mix(mix(rippleSeed(i),rippleSeed(i+vec2(1.,0.)),f.x),
              mix(rippleSeed(i+vec2(0.,1.)),rippleSeed(i+1.),f.x),f.y);
 }
 void main(){
 #include <clipping_planes_fragment>
 if(depth<.002)discard;
 float v=sin(xy.y*7.+sin(xy.x*3.+time*2.)+time*2.1)*sin(xy.x*2.4-time+sin(xy.y*1.8));
 float crest=smoothstep(.84,1.,v)*.35;
 vec3 col=mix(vec3(.07,.58,.63),vec3(.005,.203,.44),smoothstep(.0,.56,depth));
 col=mix(col,vec3(.83,1.,.96),crest+.55*(1.-smoothstep(.0,.024,depth)));
 vec2 cell=floor(xy*1.46);
 float phase=fract(time*1.65+fract(sin(dot(cell,vec2(123.,56.32)))*1393.29));
 float dist=length(fract(xy*1.46)-.5);
 col+=vec3(.19)*raining*(1.-smoothstep(.013,.036,abs(dist-phase*.42)))*(1.-phase);
 float opacity=mix(.46,.89,smoothstep(.0,.34,depth));
 if(streetView>.5){
   float dog=length(xy-footprints.zw),foot=length(xy-footprints.xy);
   float wake=sin(37.*dog-5.2*time)*exp(-3.4*dog)+sin(29.*foot-4.*time)*exp(-3.*foot);
   float wave=chop(xy*vec2(5.,13.)+vec2(.61,.32)*time)*.6+chop(xy*vec2(11.,18.)-.7*time)*.4;
   float fine=chop(xy*vec2(21.,33.)+time*.39);
   float flash=smoothstep(.745,.964,wave)*.42+.24*smoothstep(.79,.96,fine)+.56*max(0.,wake);
   vec2 offset=vec2((fine-.5)*.014,(wave-.5)*.039+wake*.038);
   vec3 reflected=texture2D(tMirror,vec2(1.-screenUV.x,screenUV.y)+offset).rgb;
   col=mix(col*vec3(.81,.78,.64),reflected,.31+.23*wave);
   col*=.81+.19*smoothstep(.05,.6,min(foot,dog));
   col+=vec3(.76,.95,1.)*flash;
   opacity*=.68+.32*smoothstep(.0,.023,depth);
 }
 gl_FragColor=vec4(col,opacity);
 #include <colorspace_fragment>
 }`});
 const flood=new T.Mesh(water,mat);flood.frustumCulled=false;flood.renderOrder=4;model.surface.add(flood);
 // Four units. The schematic drainage follows the mapped inlet distribution, with no asserted pipe layout.
 const network=new T.Group();scene.add(network);
 const pipes=batch(),pool=batch();
 for(const poly of D.land.flat()){
   pipes.cap(poly,-1.3,'#627a79');pipes.wall(poly,-3.8,-1.3,'#455b58');
 }
 for(const [name,w,path] of D.lines){
   for(let j=1;j<path.length;j++){
     const a=path[j-1],b=path[j];pipes.tube([...a,.28],[...b,.28],w>10?2:1.21,'#acc4b7',9);
     pipes.line([...a,1.7],[...b,1.7],.65,.36,'#318080');
   }
 }
 for(const [x,y] of Object.values(D.inlets)){
   pipes.tube([x,y,-1],[x,y,6],1.84,'#dea257',10);pipes.tube([x,y,5],[x,y,6.55],2.4,'#ffd38a',10);
   pool.tube([x,y,-1.08],[x,y,17],.24,'#4ca9b8',5);
 }
 let under=pipes.mesh(solid());under.castShadow=false;
 let rainPath=pool.mesh(solid());rainPath.castShadow=false;network.add(under,rainPath);
 const landPos=[],landCols=[],landIndex=[];
 for(let j=0;j<relief.length;j++){
   const x=j%95,y=Math.floor(j/95),z=clamp(relief[j]*.01,0,3.6);
   landPos.push(-155+x*2,-111+y*2,-.93+z*3.3);
   const col=new T.Color('#268b94').lerp(new T.Color('#94b979'),clamp(z*.72,0,1)).lerp(new T.Color('#d8a568'),clamp((z-1.45)*.87,0,1));
   landCols.push(col.r,col.g,col.b);
   if(x>0&&y>0&&[j,j-1,j-95,j-96].every(i=>relief[i]!=null))landIndex.push(j-96,j-95,j-1,j-1,j-95,j);
 }
 const topo=new T.BufferGeometry();
 topo.setAttribute('position',new T.Float32BufferAttribute(landPos,3));
 topo.setAttribute('color',new T.Float32BufferAttribute(landCols,3));topo.setIndex(landIndex);topo.computeVertexNormals();
 const terrain=new T.Mesh(topo,new T.MeshStandardMaterial({vertexColors:true,roughness:1}));
 scene.add(terrain);
 const seep=new T.Group();scene.add(seep);
 const flowGeometry=new T.BufferGeometry(),drips=new Float32Array(156*6);
 flowGeometry.setAttribute('position',new T.BufferAttribute(drips,3));
 const threads=new T.LineSegments(flowGeometry,new T.LineBasicMaterial({color:0x29a899,transparent:true,opacity:.81}));
 threads.frustumCulled=false;seep.add(threads);
 const seepTargets=M.nodes.filter(n=>n.z>.3);
 const flows=new T.Group();network.add(flows);
 const beads=[],geo=new T.SphereGeometry(.71,6,5),copper=new T.MeshBasicMaterial({color:'#91effc'});
 for(const [x,y] of Object.values(D.inlets)){
   let a=M.nodes.reduce((best,n)=>Math.hypot(n.x-x,n.y-y)<Math.hypot(best.x-x,best.y-y)?n:best);
   for(let j=0;j<4;j++){
    const dot=new T.Mesh(geo,copper);dot.position.set(x,y,0);flows.add(dot);beads.push({dot,a,j});
   }
 }
 // Model clouds, rain shafts and moving rain streaks. Clouds stay above the field of view at street level.
 const sky=new T.Group();scene.add(sky);
 const clouds=[],cloudMat=new T.MeshStandardMaterial({color:0xfffcf2,flatShading:true,roughness:1});
 const puff=new T.IcosahedronGeometry(1,1);
 for(let [x,y,z,r] of [[-128,46,49,1],[-57,85,58,1.18],[4,52,51,.8],[-145,-44,58,.71],[-28,-32,75,.65],[-74,-67,58,.8],[-19,69,85,.6],[-85,3,70,1.1]]){
  let c=new T.Group();
  for(let [dx,dy,dz,radius] of [[-16,0,0,9],[-4,2,3,14],[10,0,2,11],[19,2,-1,6],[-3,-6,-1,10],[6,7,2,7]]){
   let p=new T.Mesh(puff,cloudMat);p.scale.set(radius*1.18,radius,radius*.82);p.position.set(dx,dy,dz);c.add(p);
  }
  sky.add(c);clouds.push({c,x,y,z,r});
 }
 const lines=new Float32Array(6*2700),drops=Array.from({length:2700},()=>[rnd(),rnd(),rnd()]);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(lines,3));
 const rain=new T.LineSegments(g,new T.LineBasicMaterial({color:0x408da5,transparent:true,opacity:.37,depthWrite:false}));
 rain.frustumCulled=false;sky.add(rain);
 const grd=new T.Group();scene.add(grd);
 const bar=batch();bar.box([0,0,1.32],.135,.18,2.64,'#faf2ce');
 for(let n=0;n<=25;n++)bar.box([0,-.01,n*.1+.03],.161,.192,n%5===0?.078:.038,n%5===0?'#b3421c':'#203e47');
 bar.box([0,0,2.72],.27,.27,.11,'#d56129');
 const pole=bar.mesh(solid());grd.add(pole);
 const float=new T.Mesh(new T.TorusGeometry(.24,.064,8,28),new T.MeshBasicMaterial({color:0xff852d}));grd.add(float);
 // A separate turquoise ring locates the selected measured street depth.
 // Bay heights use a different datum and are never placed on this staff.
 const observed=new T.Mesh(new T.TorusGeometry(.36,.048,8,36),new T.MeshBasicMaterial({color:0x00f6d5}));
 observed.visible=false;grd.add(observed);
 let storm=0,mode='district',aim,cell,spread=0;
 function update(f,node,view,flags,spacing,minute,params,observedCm){
   mode=view;cell=node;aim=node;spread=spacing;
   storm=f.intensity/120;model.textureWeather.forEach(u=>u.value=storm);
   const cut=view==='slice',stack=view==='stack';
   model.surface.visible=!stack||flags[1];model.soil.visible=!stack||flags[3];
   terrain.visible=stack&&flags[3]&&spread>5.6;terrain.position.z=-2*spread;
   flows.visible=flags[1]&&flags[2];
   seep.visible=stack&&flags[3]&&flags[1];
   flowGeometry.setDrawRange(0,Math.round(156*params.soak*.01*f.intensity/120)*2);
   for(let b of beads){
     const depth=f.depth[b.a.id],drive=Math.min(depth,depth+b.a.z-f.level);
     b.speed=drive>0.0001?clamp(params.drain*.01*b.a.k*Math.min(1,Math.sqrt(drive/.04)),0,1.5):0;
     b.dot.visible=b.speed>0;
   }
   model.soil.position.z=-spread*2;model.floor.position.z=-11.1-2*spread;
   network.visible=stack&&flags[2];network.position.z=-spread;
   rainPath.scale.z=spread/20;
   network.children[1].visible=!!flags[1];
   sky.visible=!stack||flags[0];
   grd.visible=view==='street';grd.position.set(node.x,node.y,.163);
   // Both rings are referenced to the same staff zero when comparing.
   float.position.z=f.depth[node.id]+(Number.isFinite(observedCm)?0:.06);
   observed.visible=Number.isFinite(observedCm);
   observed.position.z=observed.visible?observedCm/100:0;
   model.bay.position.z=clamp((f.level-1.05)*.79,-1.6,.84);
   model.light.intensity=2.76-1.12*storm;
   model.ambient.intensity=1.91+.14*storm;
   model.light.color.setRGB(1,.89+minute/3400,.73+minute/1700);
   cloudMat.color.setRGB(1-storm*.55,.98-storm*.47,.92-storm*.33);
   uniforms.raining.value=storm; uniforms.streetView.value=view==='street'?1:0;
   const p=water.attributes.position.array;
   for(let i=0;i<M.pts.length;i++){
     let [x,y,a,b,m,r]=M.pts[i];
     const dep=f.depth[a]+(f.depth[b]-f.depth[a])*m*.01;
     // Illustrative crown/curb mask. The DEM drives each longitudinal street storage cell.
     const limit=r/100;
     const head=dep-(r===0?0:.12+limit*.096);
     // Smooth the outer edge of the street-only display. Never paint over the open sea or infer house depths.
     depths[i]=Math.min(head,(3.48-limit)*.34);
     p[i*3+2]=.187+dep*Math.min(1,Math.max(0,(3.55-limit)*1.4));
   }
   water.attributes.position.needsUpdate=water.attributes.amount.needsUpdate=true;
   for(let i=0;i<clouds.length;i++)clouds[i].c.visible=(stack||i<3||storm>.45&&i===3);
 }
 function animate(t){
   if(!aim)return;
   uniforms.time.value=t;
   if(mode==='stack'){
     for(let i=0;i<flowGeometry.drawRange.count/2;i++){
       const b=seepTargets[i%seepTargets.length],x=b.x+4*sin(i*34),y=b.y+4*cos(i*2.11);
       const z=-spread-((i*.418+t*.68)%1)*(spread-8)-2;
       drips.set([x,y,z,x,y,z-2.1],i*6)
     }
     flowGeometry.attributes.position.needsUpdate=true;
   }
   if(mode==='stack')for(const b of beads)b.dot.position.z=4+(spread-4)*(1-((t*b.speed+b.j*.25)%1));
   const wide=mode==='stack'||mode==='district';
   for(let {x,y,z,r,c} of clouds){
     c.position.set(x+sin(t*.21+y)*6,y+cos(t*.17+x)*4,(wide?z:70)+(mode==='stack'?spread*.21:0)+sin(t*.7+y)*.62);
     c.scale.setScalar(r*(.52+storm*.61));
   }
   const n=storm<.001?0:Math.floor((wide?2400:1090)*storm+85);g.setDrawRange(0,n*2);
   const velocity=wide?1.33:1.76;
   for(let i=0;i<n;i++){
     let [u,v,w]=drops[i],z=(1-((w+t*velocity)%1))*(wide?48:18),x=(wide?-150:aim.x-27)+u*(wide?178:54)+z*.088,y=(wide?-106:aim.y-22)+v*(wide?210:44),l=wide?1.86:.57;
     let k=i*6;lines[k]=x;lines[k+1]=y;lines[k+2]=z;lines[k+3]=x+l*.088;lines[k+4]=y;lines[k+5]=z+l;
   }
   rain.material.opacity=wide?.45:.38;rain.material.color.set(wide?0x3e8092:0x96dfff);
   g.attributes.position.needsUpdate=true;
 }
 // Approximate one local plane at the selected street station.
 // Refresh only on a change of camera, location or hydrology.
 function reflect(renderer,camera,focus,frame){
   if(mode!=='street'||!cell)return;
   let level=.187+frame.depth[cell.id];
   mirror.copy(camera);mirror.position.z=2*level-camera.position.z;
   mirror.up.set(0,0,-1);mirror.lookAt(focus.x,focus.y,2*level-focus.z);mirror.updateMatrixWorld();
   surfacePlane.constant=-level+.002;
   const old=renderer.clippingPlanes,clear=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
   const prior=renderer.getRenderTarget();
   try{
     renderer.clippingPlanes=[surfacePlane];flood.visible=false;sky.visible=false;model.floor.visible=false;
     renderer.setRenderTarget(reflection);renderer.setClearColor(0xb5d3d5,1);renderer.render(scene,mirror);
   }finally{
     renderer.setRenderTarget(prior);renderer.setClearColor(clear,alpha);
     renderer.clippingPlanes=old;flood.visible=true;sky.visible=true;model.floor.visible=true;
   }
 }
 // Use the very same two triangles and discard threshold as the flood shader.
 function waterAt(x,y){
   const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,k=j*400+i;
   const a=points.get(k+1),b=points.get(k+400);
   if(a==null||b==null)return 0;
   const upper=u+v>1,c=points.get(k+(upper?401:0));
   if(c==null)return 0;
   const l=upper?1-v:u,m=upper?1-u:v,n=1-l-m;
   if(l*depths[a]+m*depths[b]+n*depths[c]<.002)return 0;
   const p=water.attributes.position.array;
   return l*p[3*a+2]+m*p[3*b+2]+n*p[3*c+2];
 }
 function wake(actor){
   if(actor)footprints.value.set(actor.x,actor.y,actor.dogX,actor.dogY);
   else footprints.value.set(1e3,1e3,1e3,1e3);
 }
 return {update,animate,sky,network,flood,grd,reflect,waterAt,wake};
}
