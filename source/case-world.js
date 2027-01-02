// Local, schematic districts. Keep the walking mask and visible lots together.
import * as T from 'three';
import {batch} from './model.js';
import {part,brick,rng,sticker} from './forms.js';
import {createGrid} from './grid.mjs';
import {capacity} from './wts.mjs';
import {cells} from './basin.mjs';
const cream='#fff2cf',iron='#304851',jade='#21766e',gold='#f4ad45',red='#bd4d39',glass='#41636d';
const material=()=>new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
const stripes=[-30,-8,14,36];
function tree(b,x,y,k){
 b.tube([x,y,.05],[x,y,2.9],.15,'#765441',7);
 for(const [dx,dy,z,r,c] of [[0,0,3.4,1.55,'#51896a'],[-.7,.15,3.9,1,'#78aa65'],[.6,-.3,4.2,1.12,'#86b075'],[.1,0,4.75,.83,'#acc978']]){
  const a=[x+dx,y+dy,z-r*.77],p=[x+dx,y+dy,z+r*.55];
  b.tube(a,p,r*(1+k*.1),c,7);
 }
}
function house(b,x,y,w,d,h,hk,n){
 const c=(hk?['#f4ceb0','#c8dfc8','#df9a86','#afc8cc','#d5bb91']:['#a55740','#dc946b','#b96848','#d5ad8d','#a55641'])[n%5];
 const roof=['#564250','#a64c32','#615760','#913f2e'][n%4];
 const back=y+d/2,front=y-d/2,L=x-w/2,R=x+w/2;
 b.box([x,y,h/2],w,d,h,c);
 b.box([x,y,.47],w+.12,d+.12,.75,hk?iron:'#93654f');
 if(hk){
  b.box([x,y,h],w+.42,d+.42,.42,cream);
  b.box([x,y,h+.29],w-.55,d-.55,.25,'#807e74');
  b.box([x+.8,y,h+1.22],w*.46,d*.45,2,'#dfd1b2');
  b.tube([x-1.6,y-2,h],[x-1.6,y-2,h+2],.85,'#689a9c');
  b.tube([x+2,y,h],[x+2,y,h+4],.06,iron);
 }else{
  const peak=h+w*.37;
  for(const [u,s] of [[L,-1],[R,1]]){
   b.quad([u,front-.3,h],[u,back+.3,h],[x,back+.3,peak],[x,front-.3,peak],roof);
   for(let i=1;i<6;i++)b.box([x+s*w*i/12,y,peak-w*.37*i/6+.02],.04,d+.6,.06,'#7a5046');
  }
  for(const v of [front,back])b.tri([L,v,h],[R,v,h],[x,v,peak],c);
  b.box([x+w*.19,back-1.5,peak-.24],.82,.74,2.85,c);
  for(let k=-1;k<=1;k+=2)b.tube([x+w*.19+k*.21,back-1.5,peak+1.1],[x+w*.19+k*.21,back-1.5,peak+1.6],.14,'#994331');
  b.box([x,front-.03,h+.55],.62,.13,.9,iron);
 }
 for(const s of [-1,1]){
  const side=x+w*s/2,face=y+d*s/2;
  for(let z=1.75;z<h-.8;z+=3){
   for(let k=-1;k<=1;k++){
    const l=k*w*.3,t=k*d*.32;
    b.box([x+l,face,z],w*.198,.13,1.66,cream);
    b.box([x+l,face+s*.085,z],w*.167,.1,1.45,(k+n+Math.floor(z))%7?glass:gold);
    b.box([side,y+t,z],.14,d*.20,1.59,k?glass:'#6e8c8f');
    if(!hk){
     b.box([x+l,face+s*.15,z],.08,.06,1.46,cream);
     b.box([x+l,face+s*.15,z+.24],w*.17,.06,.07,cream);
     b.box([side+s*.06,y+t,z+.1],.1,d*.21,.08,cream);
    }
   }
   if(hk){
    b.box([x,face,z-1.03],w+.34,.75,.27,cream);
    b.box([side,y,z-.98],.44,d+.26,.22,cream);
    b.box([side+s*.14,y-1,z-.64],.58,.99,.55,'#e7ded0');
   }
  }
  const shade=[red,jade,'#dfa644','#37608a'][n%4];
  b.box([x,face+s*.12,1.34],1.57,.22,2.66,shade);
  if(hk||n%3===1){
   b.box([x,face+s*.68,2.9],w,1.48,.22,shade);
   b.box([side+s*.53,y,2.9],1.1,d,.21,shade);
   for(let i=0;i<7;i++)b.box([L+.48+w*i/7,face+s*1.39,2.67],w/14,.1,.38,cream);
   if(hk)b.box([side+s*.8,y+1.8,6],1.66,.33,4.8,shade);
  }
 }
}
function bus(b,x,y){
 b.box([x,y,2.22],2.4,8.9,4.02,'#deac58');
 b.box([x,y,4.29],2.49,8.95,.21,cream);
 for(const z of [1.64,3.49]){
  b.box([x,y,z],2.46,8.98,1.02,iron);
  for(let i=-3;i<=3;i++)b.box([x,y+i,z],2.51,.063,1.1,'#b99862');
 }
 for(const v of [-2.7,2.7])b.tube([x-1.29,y+v,.52],[x+1.29,y+v,.52],.49,'#253334',12);
 for(const s of [-1,1])b.box([x+s*.83,y-4.49,.83],.48,.08,.23,cream);
}
function tower(b,x,y){
 b.box([x,y,9.5],6.3,6.3,19,'#e0c499');
 for(const u of [-2.95,2.95])for(const v of [-2.95,2.95]){
  b.box([x+u,y+v,11.5],.84,.84,23,cream);
  b.tube([x+u,y+v,23],[x+u,y+v,24],.24,iron);
 }
 for(let k=0;k<4;k++)b.box([x,y,3+k*5.1],6.86,6.86,.52,cream);
 for(const u of [-1.2,0,1.2])for(const sign of [-1,1]){
  b.box([x+u,y+sign*3.16,15.7],.7,.14,3.62,iron);
  b.box([x+sign*3.16,y+u,15.7],.14,.7,3.62,iron);
 }
}
export function district(root,hk){
 const ground=batch(),scenery=batch(),blocks=[],random=rng(hk?53:87);
 const block=(x,y,a,b)=>blocks.push([x,y,a/2+.47,b/2+.47]);
 const streets=[-42,-14,14,42];
 const actorFocus={value:new T.Vector4()};
 const walkways=hk?[[0,110]]:[[-31,48],[31,48]];
 for(const [x,w] of walkways){
  for(const [z,h,c] of [[-2.75,1.8,'#997259'],[-1.2,1.3,'#c99369'],[-.49,.43,'#e5be89'],[-.12,.27,'#b9bd89']])
   ground.box([x,3,z],w,78,h,c);
  for(const y of stripes)ground.box([x,y,.036],w,8,.05,'#89928e');
 }
 for(const x of streets){
  ground.box([x,3,.055],8,78,.05,'#778687');
  for(let i=-34;i<42;i+=3.4)ground.box([x,i,.086],.12,1.42,.008,cream);
  for(const s of [-1,1]){
   for(const y of [-19,3,25]){
    ground.box([x+s*4.8,y,.135],1.6,14,.15,'#ded8c0');
    ground.box([x+s*3.73,y,.086],.11,13,.01,gold);
    tree(scenery,x+s*4.94,y+3.4,random());block(x+s*4.94,y+3.4,.5,.5);
    scenery.tube([x+s*4.56,y-4,.18],[x+s*4.56,y-4,4.21],.069,iron);
    scenery.box([x+s*4.13,y-4,4.21],1,.34,.14,cream);
    block(x+s*4.56,y-4,.15,.15);
    for(let k=0;k<6;k++)ground.box([x+s*3.31,y-2+k*.16,.093],.56,.086,.024,iron);
   }
  }
  for(const y of stripes)for(let i=-3;i<=3;i++)ground.box([x+i,y+3,.09],.5,1.65,.01,cream);
 }
 let n=0;
 for(const x of [-50,-28,0,28,50])for(const y of [-19,3,25]){
  if(!hk&&x===0)continue;
  const outer=Math.abs(x)>40;
  const width=outer?4.65:7.82;
  for(const dx of outer?[0]:[-4,4]){
   const h=hk?(3+Math.floor(random()*6))*3:6+(n%3===1?3:0);
   if(!hk&&x===-28&&y===25&&dx===4)tower(scenery,x+dx,y);
   else house(scenery,x+dx,y,width,11.5,h,hk,n++);
   block(x+dx,y,width,11.5);
  }
 }
 const scene=part(root),water=part(root);
 if(hk){
  for(const [x,y] of [[-12,25],[40,-19],[-44,3]]){bus(scenery,x,y);block(x,y,2.6,9)}
  for(const [i,x] of [-28,0,28].entries()){
   sticker(scene,['茶餐廳','街市','書店'][i],x-4,-2.98,3.83,5.8,1.52,'#fff6e5',['#1e746e','#c04b36','#1d545d'][i]);
  }
  for(const y of [0,28]){
   scenery.box([14,y,5.3],14,2.6,.46,'#ccb694');
   for(const v of [-1,1])scenery.box([14,y+v*1.24,5.88],14,.14,.94,'#7e9d96');
  }
 }else{
  for(const x of [-7.23,7.23])ground.box([x,3,.11],.55,78,.33,'#d3b68c');
  for(const y of [-8,14]){
   ground.box([0,y,.12],15,6,.35,'#bf895f');
   for(const s of [-1,1]){
    ground.box([0,y+s*2.9,.74],14.8,.33,.89,'#aa6446');
    ground.box([0,y+s*2.9,1.22],15,.44,.17,cream);
   }
  }
  for(const x of [-6.5,6.5]){
   scenery.box([x,-24,3.1],1.5,3.4,8.4,'#c69c77');
   scenery.box([x,-24,7.55],1.8,3.7,.45,iron);
  }
  scenery.box([0,-24,6.6],14.1,2.9,1.6,iron);
  scenery.box([0,-24,6.65],13.73,3.1,.44,gold);
  sticker(scene,'FOSS',0,-25.6,6.68,4.6,1.34,cream,'#2c5354');
  for(let i=0;i<8;i++){
   const y=-22.15+i*1.04;
   scenery.tube([-9,y,.53],[-6.6,y,.53],.34,'#548981');
  }
  block(-8,-18.5,2.3,8.4);
 }
 const river=hk?null:brick(water,'#328ea0',0,9,-2,14,66,3);
 const ouse=hk?null:brick(water,'#317c8d',0,-42,-2,110,12,3);
 const mouth=hk?null:brick(water,'#317c8d',0,-30,-2,14,12,3);
 const gate=hk?null:brick(water,'#437472',0,-24,1,12.8,.45,4);
 const pavement=ground.mesh(material()),buildings=scenery.mesh(material());
 scene.add(pavement,buildings);
 // Cut a line of sight around the walker on close views.
 buildings.material.onBeforeCompile=shader=>{
  shader.uniforms.person=actorFocus;
  shader.vertexShader='varying vec3 localP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalP=position;');
  shader.fragmentShader='uniform vec4 person; varying vec3 localP;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 axis=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
    vec3 delta=localP-person.xyz;
    float along=dot(axis,delta);
    if(along>0.8 && person.w>0. && length(delta-axis*along)<person.w)discard;
    #include <opaque_fragment>`);
 };
 const flood=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshPhongMaterial({color:'#3facca',transparent:true,opacity:.74,shininess:55,depthWrite:false}),28);
 flood.frustumCulled=false;water.add(flood);
 const matrix=new T.Matrix4();
 const pos=(m,h)=>{m.scale.z=Math.max(.01,h+3.6);m.position.z=-3.6+m.scale.z/2};
 const active=Array.from({length:8},(_,i)=>hk?null:brick(water,gold,-8.4,-22.15+i*1.04,.92,.48,.56,.18));
 function update(f){
  cells.forEach(({x,y,id})=>{
   const h=f.depth[id];matrix.makeScale(7.84,10.98,h>.001?h:0).setPosition(x,y,h>.001?.084+h/2:-5);
   flood.setMatrixAt(id,matrix);
  });
  flood.instanceMatrix.needsUpdate=true;
  if(hk)return;
  pos(river,Math.min(-.12,(f.foss-8.94)*1.7-.62));
  for(const m of [ouse,mouth])pos(m,Math.min(-.12,(f.ouse-8.94)*1.7-.62));
  gate.position.z=f.gate?3.9:.15;
  active.forEach((m,i)=>m.visible=i<f.pumps);
 }
 const width=217,height=153,mask=new Uint8Array(width*height);
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const x=i/2-54,y=j/2-35;
  if(!hk&&Math.abs(x)<7.85&&![-8,14].some(k=>Math.abs(k-y)<2.35))continue;
  if(blocks.some(([a,b,w,h])=>Math.abs(x-a)<w&&Math.abs(y-b)<h))continue;
  mask[j*width+i]=1;
 }
 const grid=createGrid({width,height,unit:.5,mask});
 const world=([x,y])=>[x-54,y-35];
 const map={open:(x,y)=>grid.open(x+54,y+35),nearest:(x,y)=>world(grid.nearest(x+54,y+35)),
  move:(x,y,a,b)=>world(grid.move(x+54,y+35,a,b)),route:(x,y,u,v)=>grid.route(x+54,y+35,u+54,v+35)?.map(world)??null};
 return {map,update,actorFocus};
}

// Each stratum has its own meshes so the cut can open without rescaling water.
export function transect(root,hk){
 const strata=Array.from({length:4},()=>part(root));
 const [air,road,machine,bed]=strata;
 const soil=batch(),surface=batch(),system=batch(),rand=rng(55);
 for(const [z,h,c] of [[-4.98,1.25,'#905e49'],[-3.74,1.23,'#b17a59'],[-2.56,1.12,'#d4a476'],[-1.45,1.1,'#bc895c'],[-.69,.42,'#876b54']]){
  soil.box([0,2,z],20,4,h,c);
  for(let i=0;i<56;i++){
   const x=rand()*19.85,u=z+(rand()-.5)*h;
   soil.box([x-10,-.012,u],.05+rand()*.24,.04,.084,i%2?'#eac295':'#7a5747');
  }
 }
 const shape=(group,b)=>group.add(b.mesh(material()));
 const box=(g,p,a,b,c,color)=>brick(g,color,...p,a,b,c);
 const stage=(group,x,y,w,d,base,color)=>{
  const mesh=box(group,[x,y,base],w,d,1,color);
  return h=>{mesh.visible=h>.001;mesh.scale.z=Math.max(h,.001);mesh.position.z=base+h/2};
 };
 const plate=(x,w)=>surface.box([x,1.85,-.22],w,3.92,.4,'#617578');
 const flowMarks=Array.from({length:7},()=>part(machine));
 for(const marker of flowMarks)for(const sign of [-1,1]){
  const bar=brick(marker,'#f5ffd3',0,0,sign*.075,.29,.08,.067);bar.rotation.y=sign*.59;
 }
 let paint;
 if(hk){
  plate(0,20);
  for(const s of [-1,1]){
   surface.box([s*8,1.9,.11],4,4,.26,'#cbbaa1');
   for(let i=0;i<4;i++)surface.box([s*(6.5+i),1.9,.267],.94,3.98,.06,'#efddbf');
  }
  for(let i=0;i<9;i++)surface.box([-4.8+i*.22,1.81,.048],.107,3.66,.12,iron);
  system.box([-4,-.23,-1.84],2,.38,3.7,cream);
  system.box([-4,-.46,-1.84],1.52,.15,3.64,iron);
  system.box([2.43,-.3,-3.45],11.95,.46,1.48,cream);
  system.box([2.43,-.56,-3.45],11.95,.16,1.11,iron);
  for(let j=0;j<8;j++)system.box([-4.59,-.66,-.38-j*.37],.32,.12,.074,gold);
  for(let j=0;j<9;j++)for(const z of [-4.09,-2.81])system.box([j-2,-.62,z],.11,.13,.23,'#88928c');
  // A separate, compressed system section. This is not the surveyed pipe route.
  const reservoir=part(bed);
  const casing='#bdc4bb';
  for(const x of [-8.75,8.75])brick(reservoir,casing,x,-.32,-4.88,.26,1.22,1.37);
  for(const z of [-5.55,-4.24])brick(reservoir,casing,0,-.32,z,17.75,1.22,.13);
  brick(reservoir,'#1f4647',0,-.16,-4.9,17.44,.24,1.19);
  const fill=stage(reservoir,0,-.65,17.42,.46,-5.48,'#2da5c2');
  for(let i=-3;i<=3;i++)brick(reservoir,casing,i*2.2,-.97,-4.88,.15,.22,1.24);
  const inlet=brick(reservoir,'#72d9e3',6.7,-.94,-4.44,.36,.12,1.02);
  const pond=stage(road,0,1.6,11.93,3.72,0,'#369db6'),shaft=stage(machine,-4,-.6,1.45,.15,-3.96,'#167b91');
  const drain=stage(machine,2.39,-.7,11.88,.12,-3.97,'#29b9d2');
  // Keep the forcing layer distinguishable even when the storm has ended.
  const drops=Array.from({length:88},(_,i)=>brick(air,i%3?'#3e99b8':'#6cbccb',rand()*15-7.5,rand()*3,rand()*3,.034,.034,.32));
  const treeBatch=batch();tree(treeBatch,8.6,1,1);shape(road,treeBatch);
  paint=(f,id,t)=>{
   const depth=f.depth[id],q=f.rates[id];
   reservoir.visible=f.tank.enabled;
   inlet.visible=f.tank.intercepted>0;
   fill(1.16*f.tank.stored/capacity);
   pond(depth);shaft(q>0?Math.min(3.9,1.1+depth*7):0);drain(Math.min(1,q*380));
   drops.forEach((m,i)=>{m.visible=i<f.rain*.36;m.position.z=1.1+((i*.372-t*4%3+3)%3)});
   return q*460;
  };
 }else{
  for(const x of [-9,9]){plate(x,2);system.box([x,-.34,-2],2,.6,3.91,'#ac866a')}
  for(const y of [0,3]){
   surface.box([0,y,2.01],1.13,1,5,iron);
   surface.box([0,y,4.33],1.47,1.15,.41,gold);
  }
  surface.box([0,1.5,4.11],.67,3,.53,iron);
  for(const x of [-4,4]){
   system.box([x,-.3,-4.1],8,.5,.24,cream);
   system.box([x,-.34,-1.98],7.96,.58,4.02,'#28434a');
  }
  const gate=brick(road,'#376c67',0,-.8,-.7,.78,.47,4.45);
  const foss=stage(air,-4,-.77,7.91,.2,-3.96,'#37a6bc');
  const ouse=stage(air,4,-.77,7.91,.2,-3.96,'#267b97');
  const spill=stage(road,-9,1,1.97,2.8,0,'#1c9bb9');
  const pumps=Array.from({length:8},(_,i)=>{
   const x=(i-3.5)*1.09;
   system.tube([x,-.21,-4.83],[x,-.72,-4.83],.44,iron,16);
   system.tube([x,-.72,-4.83],[x,-.76,-4.83],.34,'#76918b',16);
   return brick(machine,gold,x,-.81,-4.83,.61,.096,.125);
  });
  paint=(f,id,t)=>{
   gate.position.z=f.gate?1.81:-1.83;
   foss(Math.max(.18,f.foss-6.7));ouse(Math.max(.18,f.ouse-6.7));spill(f.depth[id]);
   pumps.forEach((m,i)=>{m.visible=i<f.pumps;m.rotation.y=t*3+i});
   return f.exchange*.018;
  };
 }
 shape(road,surface);shape(machine,system);shape(bed,soil);
 const ruler=batch();
 for(let i=0;i<=12;i++)ruler.box([hk?-2:-7.4,-1,(hk?0:-3.5)+i*(hk?.1:.28)],i%5===0?.43:.19,.04,.045,i%5===0?red:iron);
 shape(road,ruler);
 const floors=(hk?[0,-.44,-4.25,-5.61]:[-4,-4.2,-5.3,-5.61]);
 const decks=strata.map((g,i)=>brick(g,[jade,iron,'#d49b55','#92654a'][i],0,1.25,floors[i]-.2,20.5,6,.34));
 return (frame,id,t,split,flags,spread)=>{
  const velocity=paint(frame,id,t);
  strata.forEach((g,i)=>{
   g.scale.z=1-split*.56;
   const base=(1.5-i)*(3.25+spread*.55)-2.1;
   g.position.z=split*(base-floors[i]*g.scale.z);
   decks[i].visible=split>.28;
   g.visible=split<.1||flags[i];
  });
  flowMarks.forEach((g,i)=>{
   g.visible=Math.abs(velocity)>.0001;g.rotation.z=velocity<0?Math.PI:0;
   g.position.set((i/7+t*Math.min(.72,Math.abs(velocity)*.4)*Math.sign(velocity)%1+1)%1*(hk?10:14)-(hk?2.7:7),-1.14,hk?-3.97+Math.min(.5,velocity*.4):-3.38);
  });
 };
}
