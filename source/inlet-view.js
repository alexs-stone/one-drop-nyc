import * as T from 'three';
import {batch} from './model.js';
import {buildInlet} from './inlet.mjs';
import {solid,clamp,V} from './weather.js';

// A local schematic, with depths and discharge from the selected street cell.
// The section is open at the front so the flow can be read independently of rain.
export function inletView(){
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,150);
 scene.background=new T.Color(0xe6f0ed);
 camera.up.set(0,0,1);
 const sun=new T.DirectionalLight(0xffefcc,2.25);
 sun.position.set(-3,-6,9);
 scene.add(sun,new T.HemisphereLight(0xf6ffff,0xd8c6b3,1.94));
 const groups=Array.from({length:4},()=>new T.Group()),[rain,street,pipe]=groups;
 scene.add(...groups);
 const slabs=[batch(),batch(),batch()];
 buildInlet(...slabs);
 slabs.forEach((b,i)=>groups[i+1].add(b.mesh(solid())));

 const cube=new T.BoxGeometry(),stone=new T.IcosahedronGeometry(1,1);
 function add(parent,geo,mat,x,y,z,l,d,h){
   const obj=new T.Mesh(geo,mat);
   obj.scale.set(l,d,h);obj.position.set(x,y,z);parent.add(obj);return obj;
 }
 const mist=new T.MeshStandardMaterial({color:0xe8edf1,flatShading:true});
 for(const [x,y,z,r] of [[-1.6,.2,0,1],[.1,-.4,.24,.68],[1.75,.2,.17,.76]]){
   for(const [u,v,k] of [[-.67,0,.53],[.52,.05,.61],[.07,.24,.72],[-.25,-.09,.66],[.77,-.07,.38]]){
     add(rain,stone,mist,x+u*r,y+.24*Math.sin(5*u),z+v*r,k*r,.79*k*r,.63*k*r);
   }
 }
 const streaks=new T.InstancedMesh(cube,new T.MeshBasicMaterial({color:0x5eaebd}),112);
 streaks.frustumCulled=false;rain.add(streaks);
 const glass=new T.MeshStandardMaterial({color:0x299db7,roughness:.23,transparent:true,opacity:.67,depthWrite:false});
 const puddle=add(street,cube,glass,0,-.585,0,6.7,1.87,1);
 const overflow=add(street,cube,glass,0,.935,0,6.7,1.17,1);
 const stream=add(pipe,cube,new T.MeshBasicMaterial({color:0x218ea5}),.405,.096,0,4.7,.135,1);
 const glint=new T.MeshBasicMaterial({color:0xb5f6f4});
 const eddies=new T.InstancedMesh(new T.RingGeometry(.87,1,20),glint,22);
 eddies.frustumCulled=false;street.add(eddies);
 const tracers=new T.InstancedMesh(stone,glint,21);
 tracers.frustumCulled=false;pipe.add(tracers);
 const o=new T.Object3D();
 function instance(mesh,i,x,y,z,l,d,h){
   o.position.set(x,y,z);o.scale.set(l,d,h);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);
 }
 let gap,depth,flow;
 return {
   update(s,rate,{w,h,position,yaw,pitch,panX,panY}){
     const tall=w<530,limit=1.52+.018*(s.spread-14);
     gap=limit*(1-.29*position);
     groups.forEach((g,i)=>{g.position.z=(1.5-i)*gap;g.visible=s.flags[i]});
     depth=s.f.depth[s.node.id];flow=rate;
     puddle.visible=depth>.001;puddle.scale.z=depth;puddle.position.z=depth/2;
     overflow.visible=depth>.12;overflow.scale.z=Math.max(.001,depth-.12);overflow.position.z=(depth+.12)/2;
     stream.visible=depth>.001||flow>.001;
     stream.scale.z=.085+clamp(flow*.017,0,.263);
     stream.position.z=-.197+stream.scale.z/2;
     tracers.visible=flow>.001;eddies.visible=puddle.visible;
     mist.color.setScalar(clamp(1-s.f.intensity*.005,.41,.97));
     streaks.count=Math.round(clamp(s.f.intensity*1.2,0,112));
     const a=.29+yaw,p=clamp(.277+pitch,.095,1.22);
     const px=Math.max(8,Math.min(w/(tall?8.7:11.6),(h-(tall?166:119))/(3*limit+2.64)))*(1-.15*position);
     camera.left=(-w/2-panX)/px;camera.right=camera.left+w/px;
     camera.top=(h/2-(tall?31:39)+panY)/px;camera.bottom=camera.top-h/px;
     camera.position.set(Math.sin(a)*Math.cos(p)*60,-Math.cos(a)*Math.cos(p)*60,Math.sin(p)*60);
     camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
     // Label the outer silhouette, including when the user rotates to the back.
     return groups.map((g,i)=>{
       const sign=i%2?-1:1,r=i===0?2.08:2.86;
       const point=V(sign*r*Math.cos(a),sign*r*Math.sin(a),g.position.z+[.1,depth/2,0,-.32][i]).project(camera);
       const x=(point.x+1)*w/2;
       return [tall?clamp(x,Math.min(118,w*.39),Math.max(w-118,w*.61)):x,(1-point.y)*h/2];
     });
   },
   draw(renderer,t){
     for(let i=0;i<streaks.count;i++){
       const k=(t*1.56+i*.368)%1;
       instance(streaks,i,5.1*((i*.618)%1-.5)-k*.17,(i*.376%1-.5)*1.82,-.14-k*Math.max(.28,gap-.34-depth),.017,.017,.118);
     }
     streaks.instanceMatrix.needsUpdate=true;
     for(let i=0;i<eddies.count;i++){
       const r=.035+.095*((t*.88+i*.381)%1);
       instance(eddies,i,6.24*(i*.618%1-.5),-1.31+(i*.432%1)*1.47,depth+.008,r,r,1);
     }
     eddies.instanceMatrix.needsUpdate=true;
     if(tracers.visible){
       for(let i=0;i<21;i++){
         const k=(t*(.38+Math.min(.46,flow*.023))+i/21)%1;
         if(k<.24)instance(tracers,i,-1.75+.08*Math.sin(i*14),.05,.62+(gap-.81)*(1-k/.24),.033,.033,.083);
         else instance(tracers,i,-1.75+(k-.24)*5.89,-.006,stream.position.z+.012*Math.sin(i*11),.085,.026,.024);
       }
       tracers.instanceMatrix.needsUpdate=true;
     }
     renderer.render(scene,camera);
   }
 };
}
