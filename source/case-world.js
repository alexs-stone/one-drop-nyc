import * as T from 'three';
import {batch} from './model.js';
import {part,brick,rng} from './forms.js';
import {capacity} from './wts.mjs';
const cream='#fff2cf',iron='#304851',jade='#21766e',gold='#f4ad45',red='#bd4d39';
const material=()=>new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
function tree(b,x,y,k){
 b.tube([x,y,.05],[x,y,2.9],.15,'#765441',7);
 for(const [dx,dy,z,r,c] of [[0,0,3.4,1.55,'#51896a'],[-.7,.15,3.9,1,'#78aa65'],[.6,-.3,4.2,1.12,'#86b075'],[.1,0,4.75,.83,'#acc978']]){
  const a=[x+dx,y+dy,z-r*.77],p=[x+dx,y+dy,z+r*.55];
  b.tube(a,p,r*(1+k*.1),c,7);
 }
}
// Each stratum has its own meshes so the cut can open without rescaling water.
export function transect(root){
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
 const flowMarks=Array.from({length:7},()=>part(machine));
 for(const marker of flowMarks)for(const sign of [-1,1]){
  const bar=brick(marker,'#f5ffd3',0,0,sign*.075,.29,.08,.067);bar.rotation.y=sign*.59;
 }
 surface.box([0,1.85,-.22],20,3.92,.4,'#617578');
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
 function paint(f,id,t){
  const depth=f.depth[id],q=f.rates[id];
  reservoir.visible=f.tank.enabled;
  inlet.visible=f.tank.intercepted>0;
  fill(1.16*f.tank.stored/capacity);
  pond(depth);shaft(q>0?Math.min(3.9,1.1+depth*7):0);drain(Math.min(1,q*380));
  drops.forEach((m,i)=>{m.visible=i<f.rain*.36;m.position.z=1.1+((i*.372-t*4%3+3)%3)});
  return q*460;
 }
 shape(road,surface);shape(machine,system);shape(bed,soil);
 const ruler=batch();
 for(let i=0;i<=12;i++)ruler.box([-2,-1,i*.1],i%5===0?.43:.19,.04,.045,i%5===0?red:iron);
 shape(road,ruler);
 const floors=[0,-.44,-4.25,-5.61];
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
   g.position.set((i/7+t*Math.min(.72,Math.abs(velocity)*.4)*Math.sign(velocity)%1+1)%1*10-2.7,-1.14,-3.97+Math.min(.5,velocity*.4));
  });
 };
}
