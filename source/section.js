import * as T from 'three';
import {batch} from './model.js';
import {solid,clamp} from './weather.js';
export function section(scene){
 const group=new T.Group();scene.add(group);
 const slab=batch();
 let bed=[-11,-8.86,-8.3,-6.5,-6.1,-4.3,-3.52,-2.7,-1.77,-1,-.34,.04];
 let hues=['#745340','#b78e67','#916949','#dcb18a','#af835f','#c19b7d','#e0b98c','#cda77f','#b88b63','#8a6f59','#65605a'];
 for(let i=0;i<hues.length;i++)slab.box([0,.35,(bed[i]+bed[i+1])/2],110,.25,bed[i+1]-bed[i],hues[i]);
 // Cross-bedded aggregate and stones on the exposed face.
 let seed=921;const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 for(let i=0;i<1140;i++){
   let x=random()*34-17,z=-.32-random()*9.65,r=.014+.069*random();
   let tint=z< -7?['#977354','#ad8161','#654f3c']:z< -3?['#a67752','#cda27b','#8e7459']:['#a48768','#c6996d','#8d6747'];
   slab.tube([x,.22,z],[x,.214,z],r,tint[i%3],5);
 }
 for(let j=0;j<22;j++)slab.box([-10.5+j,.206,-.124],.964,.08,.245,'#666560');
 // The surface sample depth and road width are metric. All subsurface sizes are explanatory.
 slab.box([-4,.25,-2.16],1.81,.23,4.45,'#e5d6b2');
 slab.box([-4,.156,-2.2],1.42,.075,4.12,'#354b49');
 for(let i=-4;i<=4;i++)slab.box([-4+i*.19,.16,.119],.124,.38,.15,'#2a4242');
 slab.box([.15,.17,-3.62],7.63,.23,1.3,'#ede4cb');
 slab.box([.15,.118,-3.62],7.63,.19,.99,'#354d51');
 slab.box([5.49,.174,-3.3],3.11,.1,6.66,'#557475');
 for(let u of [3.89,7.09])slab.box([u,.147,-3.29],.12,.25,6.72,'#d5c8aa');
 slab.box([5.49,.098,-6.55],3.22,.15,.25,'#c9b899');
 for(let j=-3;j<=3;j++){
   slab.box([j,.089,-3.086],.101,.053,.198,'#a69376');
   slab.box([j,.089,-4.158],.101,.053,.186,'#a69376');
   for(let z of [-3.10,-4.16])slab.tube([j,.083,z],[j,.04,z],.038,'#555c58',6)
 }
 for(let k=0;k<8;k++){
   slab.box([-4.541,.064,-.48-k*.431],.272,.061,.044,'#efca6a');
   slab.box([6.80,.041,-.39-k*.754],.38,.062,.035,'#ffdb91')
 }
 for(let i=0;i<52;i++)slab.box([4.04+.055*i,.04,-6.44],.07,.06,.079+.141*random(),'#b7936a');
 const fixed=slab.mesh(solid());fixed.castShadow=false;group.add(fixed);
 function bar(x,z,w,col,top=.1){
   const mesh=new T.Mesh(new T.BoxGeometry(w,.026,1),new T.MeshBasicMaterial({color:col}));
   mesh.position.set(x,top,z);group.add(mesh);
   return h=>{mesh.visible=h>.001;mesh.scale.z=Math.max(.001,h);mesh.position.z=z+h/2};
 }
 const water=bar(0,.163,1,'#1183b9',.03),well=bar(-4,-4.195,1.35,'#16a8b7',.05),
 pipe=bar(.18,-4.066,7.69,'#37bbc7',.023),bay=bar(5.48,-6.4,3.04,'#168ea3',.052);
 const tideTop=bar(5.48,-6.4,3.04,'#8ce0ea',.022);
 const tideLip=group.children.at(-1);
 const ticks=batch();
 for(let j=0;j<=20;j++)
   ticks.box([-2.65,.08,.17+j*.1],j%5===0?.43:.23,.064,.035,j%5===0?'#ef753b':'#f8f7ed');
 ticks.box([-2.83,.111,1.17],.069,.05,2.17,'#354447');
 const ruler=ticks.mesh(solid());ruler.castShadow=false;group.add(ruler);
 const film=bar(0,.165,1,'#b2f8ff',.014);
 const lip=group.children.at(-1);
 const arrows=[];
 for(let i=0;i<6;i++){
   let tip=batch();
   for(let sign of [-1,1])tip.tube([-.15,.003,sign*.12],[.04,.003,0],.015,'#fffdbd',5);
   let a=tip.mesh(solid());a.castShadow=false;arrows.push(a);group.add(a);
 }
 let rate=0,h=0;
 const cover=group.children[1];
 function update(sect,frame,drain){
  group.visible=!!sect;
  if(!sect)return;
  const {x,y,angle,node}=sect;
  group.position.set(x,y,0);group.rotation.z=angle;
  h=frame.depth[node.id];
  rate=drain*.01*node.k*3.8*Math.min(1,Math.sqrt(Math.max(0,Math.min(h,node.z+h-frame.level))/.04));
  const back=clamp((frame.level-node.z+.86)/1.72,0,1);
  const fill=clamp(h*1.3+.56*back,.0,1);
  well(fill*3.96);pipe(fill*.87);bay(clamp((frame.level-node.z)*1.72+3.01,.02,6.3));
  const level=clamp((frame.level-node.z)*1.72+3.01,.02,6.3);
  tideTop(.038);tideLip.position.z=-6.4+level;
  water(h);cover.scale.x=node.w+Math.min(8,Math.max(0,h-.12)*14);
  film(h>0.001?.036:0);lip.position.z=.17+h;lip.scale.x=cover.scale.x;
  arrows.forEach(a=>a.visible=rate>.002);
  return rate;
 }
 function animate(t){
  arrows.forEach((a,i)=>a.position.set(((i/6+t*Math.min(.65,rate*.17))%1)*7.3-3.35,0,-3.68));
 }
 return {group,update,animate}
}
