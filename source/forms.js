import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const {sin,cos,PI}=Math;
const materials=new Map(),geos=new Map();
export const v=(x,y,z)=>new T.Vector3(x,y,z);
export const mat=c=>{if(!materials.has(c))materials.set(c,new T.MeshStandardMaterial({color:c,roughness:.78}));return materials.get(c)};
export function part(root,x=0,y=0,z=0){const g=new T.Group();root.add(g);g.position.set(x,y,z);return g}
const geo=(k,create)=>{if(!geos.has(k))geos.set(k,create());return geos.get(k)};
export function shape(g,geometry,c,x,y,z){
 const m=new T.Mesh(geometry,typeof c==='object'?c:mat(c));m.castShadow=m.receiveShadow=true;m.position.set(x,y,z);g.add(m);return m
}
export function ball(g,c,x,y,z,a,b=a,d=a,k=14){
 const s=shape(g,geo('s'+k,()=>new T.SphereGeometry(1,k,Math.max(6,Math.ceil(k*.67)))),c,x,y,z);
 s.scale.set(a,b,d);return s;
}
export function brick(g,c,x,y,z,a,b,d,r=0){
 if(r>0)return shape(g,geo([a,b,d,r].join('/'),()=>new RoundedBoxGeometry(a,b,d,1,r)),c,x,y,z);
 const obj=shape(g,geo('box',()=>new T.BoxGeometry()),c,x,y,z);obj.scale.set(a,b,d);return obj
}
export function rod(g,c,p,q,r,s=r,sides=12){
 let a=v(...p),b=v(...q),center=a.clone().lerp(b,.5),dir=b.clone().sub(a);
 let m=shape(g,geo([r,s,sides].join('-'),()=>new T.CylinderGeometry(s,r,1,sides)),c,...center.toArray());
 m.scale.y=dir.length();m.quaternion.setFromUnitVectors(v(0,1,0),dir.normalize());return m
}
export function tube(g,c,points,r=.01,segments=16){
 const curve=new T.CatmullRomCurve3(points.map(p=>v(...p)));
 return shape(g,new T.TubeGeometry(curve,segments,r,7,false),c,0,0,0)
}
export function hoop(g,c,x,y,z,r,t=.008){
 return shape(g,geo([r,t].join('r'),()=>new T.TorusGeometry(r,t,6,28)),c,x,y,z)
}
export function batchPart(group){
 group.updateMatrixWorld(true);
 const inverse=group.matrixWorld.clone().invert();
 const positions=[],normals=[],colors=[],indices=[];
 const pos=new T.Vector3(),normal=new T.Vector3(),tr=new T.Matrix4(),normalMat=new T.Matrix3();
 group.traverse(m=>{
  if(!m.isMesh)return;
  const geo=m.geometry,offset=positions.length/3,attrs=geo.attributes;
  tr.multiplyMatrices(inverse,m.matrixWorld);normalMat.getNormalMatrix(tr);
  const tint=m.material.color;
  for(let i=0;i<attrs.position.count;i++){
   pos.fromBufferAttribute(attrs.position,i).applyMatrix4(tr);normal.fromBufferAttribute(attrs.normal,i).applyNormalMatrix(normalMat);
   positions.push(pos.x,pos.y,pos.z);normals.push(normal.x,normal.y,normal.z);
   if(attrs.color)colors.push(attrs.color.getX(i),attrs.color.getY(i),attrs.color.getZ(i));else colors.push(tint.r,tint.g,tint.b);
  }
  for(let i=0;i<(geo.index?.count||attrs.position.count);i++)indices.push(offset+(geo.index?geo.index.getX(i):i));
 });
 const geometry=new T.BufferGeometry();
 for(let [name,data] of [['position',positions],['normal',normals],['color',colors]])geometry.setAttribute(name,new T.Float32BufferAttribute(data,3));
 geometry.setIndex(indices);group.clear();
 const mesh=shape(group,geometry,new T.MeshStandardMaterial({roughness:.82,vertexColors:true}),0,0,0);
 return mesh
}
export function sticker(g,message,x,y,z,width,height,ink,paper){
 const c=document.createElement('canvas');c.width=512;c.height=160;
 const ctx=c.getContext('2d');ctx.fillStyle=paper;ctx.fillRect(0,0,512,160);
 ctx.strokeStyle=ink;ctx.lineWidth=6;ctx.strokeRect(8,8,496,144);ctx.fillStyle=ink;
 ctx.textBaseline='middle';ctx.textAlign='center';ctx.font='bold 86px Arial';ctx.fillText(message,256,85,467);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 let m=shape(g,new T.PlaneGeometry(width,height),new T.MeshStandardMaterial({map}),x,y,z);
 m.rotation.x=PI/2;return m;
}
export function rng(seed=283){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
