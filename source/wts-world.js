import * as T from 'three';
import {buildWalkingDistrict} from './wts-walk.mjs';
import {batch} from './model.js';
import {rng,sticker} from './forms.js';

export const west=-600,north=550;
const cream='#fff4d6',jade='#185a5a';const park=[-310,-420];
function landTexture(roads){
 const canvas=document.createElement('canvas');
 canvas.width=3072;canvas.height=2816;
 const c=canvas.getContext('2d');
 c.scale(2.56,-2.56);c.translate(600,-550);
 c.fillStyle='#ddd5b4';c.fillRect(-600,-550,1200,1100);
 // Landscaping is illustrative. Roads are labelled centrelines, not surveyed widths.
 function patch(x,y,a,b,color,rot=0){
  c.save();c.translate(x,y);c.rotate(rot);c.fillStyle=color;
  c.beginPath();c.roundRect(-a/2,-b/2,a,b,Math.min(12,a/6,b/6));c.fill();c.restore();
 }
 patch(-285,-264,298,420,'#91b373');
 patch(-222,-370,142,250,'#9bbc7c',-.53);
 patch(-463,364,146,162,'#8db378');
 patch(-84,139,252,164,'#a3b372',.13);
 patch(-340,-236,105,160,'#73a372');
 for(let j=0;j<7;j++)patch(-340,-300+j*21,99,10,'#7aaa76');
 for(let x=-386;x<=-296;x+=45)for(let y=-148;y<=-98;y+=50)patch(x,y,34,43,'#ce9267');
 // Paths and planted verges are schematic details on the road layer.
 for(const y of [-394,-444])patch(-306,y,189,4,'#eee0b4');
 for(const x of [-380,-240])patch(x,-378,4,174,'#eee0b4');
 for(const x of [113,147,212,235,263])patch(x,38,21,12,'#a1b780');
 for(const x of [108,159,213,249])patch(x,-6,22,8,'#97b679');
 for(const [mode,color] of ['#f5e5c2','#758789','#fff4d3'].entries()){
  for(const [name,main,points] of roads){
   if(mode===2&&!name)continue;
   const w=name==='Lung Cheung Road'&&main?21:main?14:name?9:5;
   c.lineWidth=[w+3,w,.55][mode];c.strokeStyle=color;c.lineJoin='round';c.lineCap=mode===2?'butt':'round';
   c.setLineDash(mode===2?[4,5]:[]);c.beginPath();for(const p of points)c.lineTo(...p);c.stroke();
  }
 }
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
function land({ground,roads}){
 const mesh=new T.PlaneGeometry(1200,1100,240,220);
 const {position:p}=mesh.attributes;
 for(let i=0;i<p.count;i++)p.setZ(i,ground(p.getX(i),p.getY(i)));
 mesh.computeVertexNormals();
 const m=new T.Mesh(mesh,new T.MeshLambertMaterial({map:landTexture(roads)}));
 m.receiveShadow=true;return m;
}
function skyline(root,focus,{lots,ground}){
 const walls=batch(),roof=batch(),random=rng(2023);
 const colors=['#eac696','#dce2cf','#afbfc1','#dfb3a3','#b4cbc3','#e4cfbb','#d7d2ab'];
 for(const [base,top,podium,rings] of lots){
  const [x,y]=rings[0][0],bottom=base??ground(x,y),height=top??bottom+12;
  const tint=podium?'#c1b6a7':colors[Math.floor(random()*colors.length)];
  const low=Math.min(bottom,...rings[0].map(([x,y])=>ground(x,y)))-1;
  walls.wall(rings,low,height,tint);roof.cap(rings,height,podium?'#a9ae98':'#ede3c8');
  if(height-bottom>28){
   const [a,b]=rings[0][1],u=(a+x)/2,v=(b+y)/2;
   roof.box([u,v,height+.78],3.1,2.2,1.56,'#899899');
  }
 }
 // Procedural window bands, not photos. Reveal the walker through foreground facades.
 function make(b,windows){
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  mat.customProgramCacheKey=()=>windows?'wts-facade':'wts-roof';
  mat.onBeforeCompile=shader=>{
   shader.uniforms.person=focus;
   shader.vertexShader='varying vec3 lotP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlotP=position;');
   const pattern=windows?`
    vec2 tile=vec2((lotP.x+lotP.y*.96)/3.1,lotP.z/3.05);
    vec2 cell=fract(tile);
    float win=step(.2,cell.x)*step(.24,cell.y)*step(cell.y,.87);
    float farFade=1.-smoothstep(.32,.96,fwidth(tile.x)+fwidth(tile.y));
    diffuseColor.rgb*=mix(vec3(.79,.84,.85),mix(vec3(1.),vec3(.29,.48,.58),win),farFade);`:'';
   shader.fragmentShader='uniform vec4 person; varying vec3 lotP;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 axis=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
    vec3 delta=lotP-person.xyz;
    float along=dot(axis,delta);
    if(along>.65&&person.w>0.&&length(delta-axis*along)<person.w)discard;
    `+pattern);
  };
  const m=b.mesh(mat);root.add(m);
 }
 make(walls,true);make(roof,false);
}
export function mapWTS(c,s,f,{lots,roads,transects}){
 const width=c.canvas.width,height=c.canvas.height;
 c.save();c.setTransform(width/1200,0,0,-height/1100,width/2,height/2);
 c.fillStyle='#dbd7b9';c.fillRect(-600,-550,1200,1100);
 c.fillStyle='#7aa874';c.fillRect(-432,-470,294,436);
 c.fillStyle='#acae98';
 for(const [,,,poly] of lots){c.beginPath();for(const p of poly[0])c.lineTo(...p);c.fill()}
 for(const [n,m,points] of roads){
  c.beginPath();for(const p of points)c.lineTo(...p);c.lineWidth=m?15:7;c.strokeStyle='#fff9e5';c.stroke();
 }
 const scale=Math.max(1,180/width);
 for(const {id,x,y} of transects){
  c.fillStyle=id===s.cell?'#ba4c14':f.depth[id]>.001?'#157e96':'#a18766';
  c.beginPath();c.arc(x,y,id===s.cell?12:5,0,7);c.fill();
 }
 for(const [i,id] of [3,10,17,24].entries()){
  const {x,y}=transects[id];c.fillStyle='#047c90';c.beginPath();c.arc(x,y,(9+f.depth[id]*45)*scale,0,7);c.fill();
  if(width>300){
   c.save();c.translate(x,y);c.scale(1,-1);c.font='bold 28px sans-serif';c.textAlign='center';
   c.fillStyle='#104746';c.fillText(['Lung Cheung','WTS station','Chuk Yuen','Morse Park'][i],0,i===0?56:-39);c.restore();
  }
 }
 c.beginPath();c.arc(s.walker.x,s.walker.y,16*scale,0,7);c.fillStyle='#ca501c';c.fill();c.lineWidth=6*scale;c.strokeStyle='#fff';c.stroke();c.restore();
}
export function wongTaiSin(root,gl,district){
 const {ground,transects,closest,halfWidth,capacity}=district;
 const map=buildWalkingDistrict(district.lots);
 if(!gl)return {map};
 const actorFocus={value:new T.Vector4()};
 root.add(land(district));skyline(root,actorFocus,district);
 const b=batch(),random=rng(4176);
 function tree(x,y){
  const z=ground(x,y),r=1.6+random()*1.5;
  b.tube([x,y,z-.6],[x,y,z+4],.22,'#906445',5);
  b.tube([x,y,z+2],[x,y,z+3.8+r],r,random()>.5?'#438069':'#749958',7);
  b.tube([x+.37*r,y+.35*r,z+3.5],[x+.37*r,y+.35*r,z+4.5+r],r*.74,'#89aa64',7);
 }
 for(let i=0;i<540;i++){
  const x=random()*1170-585,y=random()*1060-530;
  if(!map.open(x,y)||Math.abs(y-14)<22||Math.abs(y-397)<12)continue;
  tree(x,y);
 }
 for(let i=0;i<63;i++)tree(-424+random()*240,-380+random()*272);
 for(const y of [-434,-406])for(let i=-5;i<=5;i++)tree(-310+i*11,y);
 for(let i=0;i<18;i++)tree(99+i*10,i%2?34:-6);
 for(const [x,y] of [[190,15],[-32,12],[-245,398]]){
  for(const side of [-1,1])for(let i=-2;i<=2;i++){
   const a=x+i*18+8,t=y+side*(x===-245?6:10),z=ground(a,t);
   b.tube([a,t,z],[a,t,z+5.4],.09,'#596567');
   b.box([a,t-side*.65,z+5.35],.21,1.5,.14,cream);
   b.box([a,t-side*1.38,z+5.27],.4,.8,.12,'#ffc258');
   for(let k=0;k<3;k++)b.box([a+k-1,t,z+.46],.13,.13,.85,'#d98a48');
  }
 }
 // A station sign and shelter, without inferring an underground platform layout.
 for(const [x,y] of [[-28,26],[154,28]]){
  const z=ground(x,y);
  b.box([x,y,z+3.2],13,4,.4,'#227368');
  for(const u of [-5,0,5])b.box([x+u,y,z+1.34],.2,.26,3.64,'#46615a');
  b.box([x,y+1.3,z+1.45],12.3,.22,2.85,'#a7cdc8');
  b.box([x,y+1,z+.52],11,.7,.25,'#955c37');
 }

 // Modelled furniture and wayfinding help identify the four sample areas.
 for(const [x,y,text] of [[189,23,'龍翔道   Lung Cheung Rd'],[-32,22,'黃大仙   Wong Tai Sin'],[-245,403,'竹園道   Chuk Yuen Rd'],[-310,-413,'摩士公園   Morse Park']]){
  const z=ground(x,y);
  for(const u of [-3,3])b.box([x+u,y,z+1.7],.17,.16,5.5,jade);
  b.box([x,y,z+3.6],7.8,.22,1.6,jade);sticker(root,text,x,y-.14,z+3.6,7.6,1.5,cream,jade);
 }
 for(const {x,y,col,ux,uy,row} of transects){
  if(col>3){
   // Illustrative inlet grate on the shoulder, aligned to the centreline.
   const u=x-uy*2.8,v=y+ux*2.8;
   for(let j=-3;j<=3;j++){
    const a=u+j*.14*ux,b0=v+j*.14*uy;
    b.line([a-.45*uy,b0+.45*ux,ground(a-.45*uy,b0+.45*ux)+.035],[a+.45*uy,b0-.45*ux,ground(a+.45*uy,b0-.45*ux)+.035],.09,.05,'#294248');
   }
   continue;
  }
  const a=x+4,z=ground(a,y);
  if(col!==3){
   for(let i=0;i<6;i++)b.box([a+i*.14,y,z+.03],.08,1.05,.05,'#324545');
   for(const h of [-3.5,3.5])b.box([x,y+h,ground(x,y+h)+.02],3,.12,.025,cream);
  }
 }
 for(const [x,y] of [[213,10],[-55,6],[-276,395]]){
  const z=ground(x,y);
  b.box([x,y,z+2],9,2.6,3.8,'#bb583c');b.box([x,y,z+4],9.1,2.7,.25,cream);
  for(const a of [1.4,3.1])for(let j=-3;j<=3;j++)b.box([x+j*1.21,y,z+a],1.12,2.65,.86,'#314e55');
  for(const a of [-3,3])b.tube([x+a,y-1.39,z+.42],[x+a,y+1.39,z+.42],.56,'#292f32',12);
 }
 root.add(b.mesh(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})));
 const ring=new T.Mesh(new T.RingGeometry(51,57,48),new T.MeshBasicMaterial({color:'#f9a73e',side:T.DoubleSide}));
 ring.position.set(...park,ground(...park)+4);root.add(ring);
 const positions=[],indices=[],heights=[];
 for(const {x,y,col,id,ux=1,uy=0} of transects){
  const w=halfWidth(col);
  for(let j=0;j<=4;j++)for(let i=0;i<=4;i++){
   const dx=i*3-6,dy=j*w/2-w,u=x+ux*dx-uy*dy,v=y+uy*dx+ux*dy,k=positions.length/3;
   positions.push(u,v,0);heights.push([ground(u,v),id,(j===0||j===4||i===0&&id%7===0||i===4&&id%7===6)]);
   if(i&&j)indices.push(k-6,k-5,k,k-6,k,k-1);
  }
 }
 const geo=new T.BufferGeometry();geo.setIndex(indices);geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 const water=new T.Mesh(geo,new T.MeshBasicMaterial({color:'#169bb2',transparent:true,opacity:.78,side:T.DoubleSide,depthWrite:false}));
 water.frustumCulled=false;root.add(water);
 function update(f){
  ring.userData.enabled=f.tank.enabled;ring.scale.setScalar(.48+.52*f.tank.stored/capacity);
  heights.forEach(([z,id,edge],i)=>geo.attributes.position.setZ(i,z+(f.depth[id]>.001?(edge?.015:f.depth[id]+.05):-4)));
  geo.attributes.position.needsUpdate=true;
 }
 function depth(x,y,f){
  const {id,x:a,y:b,col,ux=1,uy=0}=transects[closest(x,y)];
  return Math.abs((x-a)*ux+(y-b)*uy)<6&&Math.abs((y-b)*ux-(x-a)*uy)<halfWidth(col)?f.depth[id]:0;
 }
 return {map,update,actorFocus,depth,overview:z=>{ring.visible=z>3.85&&ring.userData.enabled}};
}
