import {finishSurface} from './grain.js';
import * as T from 'three';
import D from './district.json';
export {D};
// Local coordinates in metres: east, north, height. Scenery is interpretive.
const {sin,cos,PI,abs,hypot}=Math, tau=2*PI;
export const at=(x,y,a,u,v,z)=>[x+u*cos(a)-v*sin(a), y+u*sin(a)+v*cos(a),z];
export const loc=(x,y,a)=>(u,v,z)=>at(x,y,a,u,v,z);
function inside([x,y],ring){
  let ok=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    let [a,b]=ring[i],[c,d]=ring[j];
    if((b>y)!=(d>y)&&x<(c-a)*(y-b)/(d-b)+a)ok=!ok;
  }return ok;
}
const ground = ['#806049','#997254','#af8766','#c49d79','#e3c098','#c7a27b','#b98d68','#926b4e','#805f48','#6c5942','#a4ad69'];
const sea = ['#18566b','#1a7284','#208895','#42a2a9','#74c0bf'];
const colors=new Map();
function color(c){if(!colors.has(c))colors.set(c,new T.Color(c));return colors.get(c)}
const lamp='#28484a', enamel='#faf1da', dark='#263b40',rim='#c5bfae';
export function batch(){
 let pos=[],col=[],owners=[],id=null;
 function tri(p,q,r,c){
   pos.push(...p,...q,...r);
   const v=color(c); for(let i=0;i<3;i++)col.push(v.r,v.g,v.b);
   owners.push(id);
 }
 function quad(p,q,r,s,c){tri(p,q,r,c);tri(r,s,p,c)}
 function box([x,y,z],l,w,h,c,a=0){
   const u=l*cos(a)/2,v=l*sin(a)/2,m=-w*sin(a)/2,n=w*cos(a)/2;
   const points=t=>[[x-u-m,y-v-n,t],[x+u-m,y+v-n,t],[x+u+m,y+v+n,t],[x-u+m,y-v+n,t]];
   const top=points(z+h/2),base=points(z-h/2);
   quad(...top,c);quad(...base.reverse(),c);base.reverse();
   for(let i=0;i<4;i++){let j=(i+1)%4;quad(base[i],base[j],top[j],top[i],c)}
 }
 function line(p,q,w,h,c){
   box(p.map((k,i)=>(k+q[i])/2),hypot(p[0]-q[0],p[1]-q[1])+.01,w,h,c,Math.atan2(q[1]-p[1],q[0]-p[0]));
 }
 function cap(poly,z,c){
   let rings=poly.map(r=>r.map(([x,y])=>new T.Vector2(x,y)));
   const faces=T.ShapeUtils.triangulateShape(rings[0],rings.slice(1)),v=rings.flat().map(p=>[p.x,p.y,z]);
   for(const [i,j,k] of faces)tri(v[i],v[j],v[k],c);
 }
 function wall(poly,z0,z1,c){
   for(let ring of poly)ring.forEach(([x,y],i)=>{
     let [a,b]=ring[(i+1)%ring.length];
     quad([x,y,z0],[a,b,z0],[a,b,z1],[x,y,z1],c);
   });
 }
 function tube(p,q,r,c,sides=10,ends=true){
   const a=new T.Vector3(...p),b=new T.Vector3(...q),d=b.clone().sub(a).normalize();
   const x=d.clone().cross(new T.Vector3(...(abs(d.z)>.9?[0,1,0]:[0,0,1]))).normalize().multiplyScalar(r),y=d.clone().cross(x);
   const ring=v=>Array.from({length:sides},(_,i)=>v.clone().addScaledVector(x,cos(i*tau/sides)).addScaledVector(y,sin(i*tau/sides)).toArray());
   const f=ring(a),g=ring(b);
   for(let i=0;i<sides;i++){let j=(i+1)%sides;quad(f[i],f[j],g[j],g[i],c);
     if(ends){tri(p,f[j],f[i],c);tri(q,g[i],g[j],c)}
   }
 }
 function mesh(mat){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));
    g.computeVertexNormals();g.computeBoundingSphere();
    const obj=new T.Mesh(g,mat);obj.userData.ids=owners;
    obj.castShadow=true;obj.receiveShadow=true;pos=[];col=[];return obj;
 }
 return {tri,quad,box,line,cap,wall,tube,mesh,set key(k){id=k}};
}
const between=(v,a,b)=>v>=a&&v<=b;
function blocks(B){
 const {box,tri,quad,line,tube}=B;
 const paints=['#c96943','#ede2c9','#779e9e','#d9a353','#bb6852','#f6e9cc','#89a89c','#e1b581','#a8bdbe'];
 const roofs=['#485865','#667374','#984f38','#37525a','#6a7977','#a65636','#53646b'];
 for(let [index,{id,geo,h,center:[x,y],a,length:l,width:w,ratio}] of D.lots.entries()){
   B.key=id;
   const paint=paints[(index*5+3)%paints.length],roof=roofs[(index*5+2)%roofs.length];
   const rise=Math.min(h*.23,w*.33,2.35),e=h-rise, P=loc(x,y,a);
   const L=l/2,W=w/2, stories=Math.max(1,Math.round((e-.35)/3.1));
   const beam=(u,v,z,len,wid,h,c)=>box(P(u,v,z),len,wid,h,c,a);
   for(const poly of geo){
     B.wall(poly,0,.63,'#af9b80'); B.wall(poly,.63,e,paint);B.cap(poly,e,roof);
     for(let j=1;j<stories;j++)B.wall(poly,.45+j*(e-.45)/stories,.64+j*(e-.45)/stories,enamel);
   }
   // Keep nonrectangular bases true to the map, use inset volumes for complex roofs.
   let r=ratio<.85?.9:1;
   if(r<1)for(const p of geo){B.wall(p,e,e+.18,roof);B.cap(p,e+.18,roof)}
   let end=L*r,side=W*r;
   // Interior fascia keeps the eaves closed over small footprint setbacks.
   beam(0,0,e-.18,end*2,side*2,.36,paint);
   for(let sideSign of [-1,1])beam(0,sideSign*(side-.09),e-.38,2*end,.16,.5,paint);
   // Short paths from the illustrative porches of the continuous eastern row.
   if(between(x,-36,-23)&&between(y,-53,0)&&a>2.8){
     let start=-L-1.69;
     const gap=Math.min(9,Math.max(0,(.221*y-7.4-x)/.978-L-1.69));
     let doorY=(Math.max(1,Math.floor(w/2.16))-1)*w/(2*Math.max(1,Math.floor(w/2.16)));
     for(let j=0;j<gap-.28;j+=.83)beam(start-j,doorY,.033,.80,1.48,.065,'#ded1b4');
   }
   for(let s of [-1,1]){
     const A=P(-end-.21,s*(side+.21),e-.1),C=P(end+.21,s*(side+.21),e-.1);
     quad(A,C,P(end+.21,0,h),P(-end-.21,0,h),roof);
     line(A,C,.15,.24,enamel);
     tri(P(s*end,-side,e),P(s*end,side,e),P(s*end,0,h),paint);
     for(let f of [-1,1])tube(P(s*(end+.21),0,h+.025),P(s*(end+.21),f*(side+.23),e-.06),.11,enamel,4);
     if(w>4&&rise>1.3){
       tube(P(s*(end+.04),0,e+.62),P(s*(end+.15),0,e+.62),.39,enamel);
       tube(P(s*(end+.15),0,e+.62),P(s*(end+.17),0,e+.62),.29,dark);
     }
   }
   beam(0,0,h+.03,2*end+.5,.16,.14,roof);
   // Rolled gutters, eaves, brackets, corner flashing and runoff pipes.
   for(let sy of [-1,1]){
     const v=sy*(side+.23);
     beam(0,v,e-.033,2*end+.44,.175,.136,'#727570');
     beam(0,v,e+.044,2*end+.39,.179,.041,'#c2c9be');
     const u=(end-.23)*sy;
     tube(P(u,v,e-.06),P(u,sy*(side+.067),e-.58),.074,'#e2daca',6);
     tube(P(u,sy*(side+.067),e-.58),P(u,sy*(side+.067),.42),.069,'#ccc9b9',6);
     tube(P(u,sy*(side+.067),.42),P(u,sy*(side+.41),.225),.08,'#857869',6);
     for(let k of [-1,1])beam(end*k,v*.963,e*.5,.154,.141,e-.11,enamel);
   }
   if(l>7&&h>5){beam(l*.25,-w*.17,h-.34,.72,.77,1.98,'#af644b');beam(l*.25,-w*.17,h+.68,.88,.93,.2,'#e19b77')}
   function window(x,y,dir,w,z,door=false){
     const ht=door?2.03:1.38;
     const u=dir===1?1:0, v=1-u;
     const paintpane=(ofs,wd,hh,oo,c)=>beam(x+Math.sign(x)*u*ofs,y+Math.sign(y)*v*ofs,z+oo,u?.12:wd,v?.12:wd,hh,c);
     paintpane(.01,w+.25,ht+.25,0,enamel);paintpane(.085,w,ht,0,door?(index%2?'#863c24':'#265354'):'#395a62');
     if(door){
       paintpane(.164,w*.62,.64,.44,'#84a4a4');paintpane(.189,w*.76,.066,.08,enamel);
       paintpane(.183,w*.76,.065,.78,enamel);paintpane(.159,w*.68,.076,-.616,'#b09060');
     }else{
       paintpane(.125,w*.85,.31,.457,'#75959d');
       paintpane(.163,w+.26,.103,.78,enamel);
       if(index%3!==0)for(let j of [-1,1]){
         beam(x+(u?Math.sign(x)*.126:j*(w*.5+.217)),y+(v?Math.sign(y)*.126:j*(w*.5+.217)),z,u?.11:.284,v?.11:.284,1.55,index%2?'#365861':'#476559');
       }
     }
     if(!door){paintpane(.127,w,.06,.05,enamel);paintpane(.136,.058,ht,0,rim);paintpane(.17,w+.32,.14,-ht/2-.08,enamel)}
   }
   for(let s of [-1,1]){
     const count=Math.max(1,Math.floor(w/2.16)),n=Math.floor(l/3.25);
     for(let j=0;j<stories;j++){
       let z=.52+(e-.5)*(j+.51)/stories;
       for(let k=0;k<count;k++){
         let v=(k-(count-1)/2)*w/count,door=j===0&&k===0&&l>6;
         if(!inside(P(s*(L-.22),v),geo[0][0]))continue;
         window(s*L,v,1,door?1.04:1.19,door?1.72:z,door);
         if(door){
           beam(s*(L+.68),v,2.99,1.6,2.05,.17,roof);
           for(let t=0;t<3;t++)beam(s*(L+(t===0?.63:1.11+t*.26)),v,.11*(3-t),t===0?1.28:.38,1.52,.22*(3-t),'#cebea5');
           for(let f of [-1,1]){
             beam(s*(L+1.25),v+f*.81,1.47,.105,.105,2.94,enamel);
             beam(s*(L+.74),v+f*.81,1.48,1.02,.102,.123,enamel);
             for(let j=0;j<4;j++)beam(s*(L+.28+j*.235),v+f*.81,1.07,.052,.055,.78,enamel);
             beam(s*(L+1.25),v+f*.81,.78,.196,.19,.334,rim);
           }
         }
       }
       for(let k=0;k<n;k++){
         let u=(k-(n-1)/2)*l/n;
         if(inside(P(u,s*(W-.18)),geo[0][0]))window(u,s*W,0,1.18,z);
       }
     }
   }
 }
 B.key=null;
}
function layers(B,part,soil){
 for(let p of D.land[part]){
   B.cap(p,0,'#bbc18e');
   let depth=[-11,-9.6,-8.55,-6.8,-5.9,-5.6,-4.1,-2.9,-2.2,-1.1,-.48,0];
   ground.forEach((c,i)=>(i<9?soil:B).wall(p,depth[i],depth[i+1],c));
   soil.cap(p,-1.1,'#b69465');
 }
 B.key='road';
 for(let p of D.kerb[part]){B.cap(p,.09,rim);B.wall(p,0,.09,rim)}
 for(let p of D.paths[part]){B.cap(p,.13,'#e6d8bf');B.wall(p,0,.13,rim)}
 for(let p of D.roads[part]){B.cap(p,.153,'#858988');B.wall(p,0,.153,'#5c615e')}
 B.key=null;
}
function ocean(B,random,soil){
 B.key='bay';
 for(let p of D.water){
   B.cap(p,-.84,'#509ead');soil.cap(p,-1.1,'#428495');sea.forEach((c,i)=>soil.wall(p,-11+i*1.98,-11+(i+1)*1.98,c));
   sea.forEach((c,i)=>B.wall(p,-3.34+i*.5,-3.34+(i+1)*.5,c));
 }
 for(let j=0;j<1800;j++){
   let x=-154+random()*168,y=25+random()*84,l=.35+random()*2.65;
   if(!D.water.some(p=>inside([x,y],p[0])&&inside([x+l,y],p[0])))continue;
   B.line([x,y,-.79],[x+l,y+.16,-.79],.065+random()*.14,.022,['#addece','#418e9d','#91cccb'][j%3]);
 }
 for(let [x,y,a] of [[-96,72,.32],[-59,92,-.27],[-143,67,-.6]]){
   let P=loc(x,y,a);
   B.box(P(0,0,-.26),6.5,2.27,.86,enamel,a);
   B.box(P(0,0,.2),5.94,1.85,.15,'#ae7144',a);
   B.tube(P(0,0,0),P(0,0,9),.07,lamp);
   B.tri(P(0,0,8.84),P(-3.3,-.4,.96),P(0,0,1.1),enamel);
   B.tri(P(.33,0,7.97),P(.33,0,.8),P(2.98,.3,.6),'#ffeac0');
   B.tri(P(0,0,9),P(0,0,8.32),P(-1.5,0,8.9),'#d8572b');
 }
 B.key=null;
}
function decoration(B,C,random,obstacles){
 const {box,tube}=B;
 const sphere=new T.IcosahedronGeometry(1,0).attributes.position;
 let seed=1457;const vary=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 function crown(X,Y,Z,R,c){
    const pt=i=>[X+sphere.getX(i)*R,Y+sphere.getY(i)*R,Z+sphere.getZ(i)*R*.92];
    for(let i=0;i<sphere.count;i+=3)B.tri(pt(i),pt(i+1),pt(i+2),c);
 }
 for(let [x,y,r] of D.trees){
   let h=r>1.3?r*(1.7+random()*.5):r;
   if(r>1.3) tube([x,y,0],[x,y,h],r*.095,'#715439',6);
   const shade=['#658662','#8fa459','#a8b760','#56876a','#529279','#87a467','#b6bd77'][Math.floor(random()*7)];
   if(r>1.32)for(let i=0;i<10;i++){
     let a=2.399*i,s=.46+vary()*.45,X=x+r*s*cos(a),Y=y+r*s*sin(a),Z=h+(i%3-1)*r*.56;
     if(i%3===0)tube([x,y,h*.54],[X,Y,Z],r*.036,'#866341',5);
     crown(X,Y,Z,r*(.33+.25*vary()),['#526e49','#779548','#94a652','#6a884e','#78965d','#b1bb6b'][i%3*2+(i%2)]);
   }
   for(let j=0;j<(r>1.3?3:1);j++){
     let X=x+(j===0?0:j===1?-.48:.5)*r,Y=y+(j===0?0:j===1?.26:-.18)*r,R=r*(j?.73:1);
     const v=i=>[X+sphere.getX(i)*R,Y+sphere.getY(i)*R,h+sphere.getZ(i)*R*1.17-(j?.3*r:0)];
     for(let i=0;i<sphere.count;i+=3)B.tri(v(i),v(i+1),v(i+2),shade);
   }
 }
 function car(x,y,a,c,b=B){
   // Keep the starting crossing clear of decorative parked vehicles.
   if(hypot(x+3.88,y-2.31)<6){x-=9*cos(a);y-=9*sin(a)}
   obstacles.push([x,y,4.65,2.13,a]);
   let P=loc(x,y,a);
   const glass='#314c58';
   // Separate bevelled fenders and sloping front and rear windscreens.
   const sections=[[-2.18,.77,.98],[-2.04,.906,1.11],[-1.48,.92,1.19],[1.28,.92,1.18],[1.99,.89,1.067],[2.17,.812,.97]];
   function ring([u,v,z]){return [[-.94*v,.43],[-v,.55],[-v,z-.1],[-.91*v,z],[.91*v,z],[v,z-.1],[v,.55],[.94*v,.43]].map(([y,h])=>P(u,y,h))}
   let rs=sections.map(ring);
   for(let i=1;i<rs.length;i++)for(let j=0;j<7;j++)b.quad(rs[i-1][j],rs[i-1][j+1],rs[i][j+1],rs[i][j],j===0||j===6?'#37484b':c);
   for(const face of [rs[0],rs.at(-1)])for(let j=0;j<3;j++)b.quad(face[j],face[j+1],face[6-j],face[7-j],c);
   const roof=c==='#e6a438'?1.814:1.695;
   for(let s of [-1,1]){
     const q=(u,y,z)=>P(u,y*s,z);
     b.quad(q(-1.69,.807,1.12),q(-1.093,.694,roof),q(.48,.696,roof),q(1.273,.826,1.125),glass);
     b.quad(q(-1.50,.813,1.18),q(-1.07,.704,roof-.066),q(.454,.705,roof-.066),q(1.131,.822,1.181),'#496771');
     for(let [u,v] of [[-1.69,-1.083],[-.323,-.347],[1.28,.48]])b.tube(q(u,.817,1.109),q(v,.691,roof),.048,c,6);
     b.box(P(-.18,s*.816,1.158),2.56,.057,.046,rim,a);
     b.box(P(.375,s*.925,.712),.016,.026,.65,'#494944',a);
     b.box(P(.007,s*.937,.566),1.86,.043,.068,'#d3cec0',a);
     b.box(P(2.202*s,0,.713),.09,.42,.151,'#f5d6a4',a);
   }
   b.quad(P(.47,-.696,roof),P(.47,.696,roof),P(1.284,.821,1.113),P(1.284,-.821,1.113),'#51717c');
   b.quad(P(-1.09,-.693,roof),P(-1.09,.693,roof),P(-1.689,.815,1.11),P(-1.689,-.815,1.11),glass);
   b.box(P(-.309,0,roof),1.66,1.401,.067,c,a);
   b.box(P(-.46,0,roof+.036),.66,.978,.019,glass,a);
   for(let j=0;j<4;j++)b.box(P(2.267,0,.79+j*.046),.03,.639,.021,'#40565b',a);
   for(let side of [-1,1]){
     b.box(P(2.2*side,0,.63),.12,1.86,.17,'#acb7b5',a);
     b.box(P(2.22*side,0,.89),.1,.55,.21,'#ecad49',a);
     b.box(P(.63,side*.96,1.26),.28,.34,.15,c,a);
     b.box(P(.32,side*.918,.88),.38,.055,.06,enamel,a);
     b.box(P(-1.05,side*.918,.88),.38,.055,.06,enamel,a);
   }
   for(let u of [-1,1])for(let v of [-1,1]){
     b.tube(P(1.37*u,.80*v,.56),P(1.37*u,v,.56),.393,'#212e35',18);
     b.tube(P(1.37*u,v,.56),P(1.37*u,1.017*v,.56),.246,'#c0c5be',16);
     b.tube(P(1.37*u,v*1.017,.56),P(1.37*u,1.034*v,.56),.213,'#485763',16);
     for(let j=0;j<5;j++)b.tube(P(1.37*u,v*1.045,.56),P(1.37*u+.226*sin(j*1.257),v*1.045,.56+.226*cos(j*1.257)),.026,enamel,4);
     b.tube(P(1.37*u,v*1.036,.56),P(1.37*u,v*1.079,.56),.067,rim,8);
     b.box(P(2.195*u,.57*v,.94),.09,.42,.21,u>0?enamel:'#bf4929',a);
   }
 }
 let ci=0;
 for(let [name,w,points] of D.lines){
   for(let j=0;j<points.length-1;j++){
     let [x,y]=points[j],[xx,yy]=points[j+1],a=Math.atan2(yy-y,xx-x),l=hypot(xx-x,yy-y),P=loc(x,y,a);
     const pick=u=>{let [x,y]=P(u,0,0);return x>-53&&x<-15&&y<-92?C:B};
     if(w>12)for(let u=1;u<l-.5;u+=2){
       for(let s of [-1,1]){
         pick(u).box(P(u,s*.161,.17),2,.109,.025,'#e6bd66',a);
         if(u%6===1)pick(u).box(P(u,s*3.92,.171),2.75,.145,.026,enamel,a);
       }
     }
     if(l>24&&w<8){
       for(let side of [-1,1]){
         for(let u=1.52;u<l-2;u+=1.51){
           const [X,Y]=P(u,side*(w/2+.16),0);
           if(Y<-88||Y>85)continue;
           B.box([X,Y,.148],1.48,.27,.255,'#d6ceba',a);
           B.box(P(u,side*(w/2+.89),.105),1.48,1.14,.17,'#e5d9c3',a);
         }
         for(let u=17;u<l-8;u+=38){
           const [X,Y]=P(u,side*(w/2+.49),0);
           if(Y<-86||Y>70||side===-1)continue;
           obstacles.push([X,Y,.56,.54,0]);
           // Hydrants and curb reflectors serve as eye-level depth cues.
           B.tube([X,Y,.14],[X,Y,1.04],.19,'#b73e22',10);
           for(const z of [.26,.86,1.08])B.tube([X,Y,z],[X,Y,z+.08],.23,'#e4743c',10);
           B.tube([X,Y,1.13],[X,Y,1.26],.16,enamel,8);
           B.tube([X-.31,Y,.8],[X+.31,Y,.8],.113,'#bf4424',8);
           for(let k of [-1,1])B.tube([X+k*.27,Y,.8],[X+k*.33,Y,.8],.136,'#564941',7);
         }
       }
     }
     if(l>30)for(let u=11;u<l-3;u+=22.3){
       let [X,Y]=P(u,w/2+.55,0);
       if(Y<-85)continue;
       obstacles.push([X,Y,.42,.42,0]);
       tube([X,Y,0],[X,Y,5.73],.105,lamp,6);tube([X,Y,0],[X,Y,1.32],.215,lamp,6);
       B.line([X,Y,5.7],P(u,w/2-.98,5.7),.13,.14,lamp);box(P(u,w/2-.94,5.6),.44,.91,.25,lamp,a);
     }
     if(l>29)for(let u=15;u<l-7;u+=26+random()*19){
       let s=ci%2?1:-1;
       car(...P(u,s*(w>12?5.5:1.41),a+(s>0?PI:0)),['#bd472a',enamel,'#e6a438','#376769','#f2dabe','#71939b'][ci++%6],pick(u));
     }
   }
 }
 for(let [x,y,a] of [[-23.3,-86,1.354],[-93.38,-89,1.644],[-140.33,-86,1.63]]){
   let P=loc(x,y,a);
   for(let i=-3;i<=3;i++)box(P(0,i*.81,.17),2.92,.47,.033,enamel,a);
   box(P(2.42,0,.17),.31,5.68,.025,enamel,a);
 }
 // Picket fences and paths in the foreground, kept separate from road data.
 for(let [x,y,u,v] of [[-15,-1,-27,-56],[-86,-82,-48,-80],[-46,-81,-33,-84],[-134,22,-129,-63]]){
   const a=Math.atan2(v-y,u-x),L=hypot(v-y,u-x),P=loc(x,y,a);
   obstacles.push([(x+u)/2,(y+v)/2,L,.16,a]);
   for(let i=0;i<L;i+=.56)box(P(i,0,.62),.28,.1,1.24,enamel,a);
   for(let z of [.42,.93])box(P(L/2,0,z),L,.14,.13,enamel,a);
 }
 for(let [k,[x,y]] of Object.entries(D.inlets)){
   const g=y<-92&&x>-53&&x<-15?C:B;
   g.key=k;let a=abs(x+98)<6&&y>-42?1.64:.048,P=loc(x,y,a);
   g.box(P(0,0,.214),1.39,.87,.093,'#495a56',a);
   for(let j=-4;j<=4;j++)g.box(P(.135*j,0,.27),.079,.68,.041,'#1a3134',a);
   g.key=null;
 }
 B.key='sensor';tube([0,0,0],[0,0,3.76],.122,dark);
 tube([0,0,.14],[0,0,.67],.21,lamp);
 for(let q=0;q<6;q++)tube([0,0,.8+q*.25],[0,0,.92+q*.25],.13,q%2?enamel:'#de6733');
 tube([-1.4,.27,.17],[-1.4,.27,.205],.86,'#086b70',28);
 tube([-1.4,.27,.205],[-1.4,.27,.23],.77,enamel,28);
 box([0,0,3.47],.52,.5,.7,enamel,.1);box([0,0,3.94],.86,.83,.09,'#155861',.1);
 tube([0,0,2.68],[-1.43,.27,2.68],.075,dark);
 box([-1.4,.27,2.58],.36,.37,.41,'#e66c39');
 B.key=null;
}
// Feathered contact shadows for the feet of the miniature buildings and trees.
function contact(scene){
 const pts=[],colors=[];
 function dot([x,y,z],alpha){pts.push(x,y,z);colors.push(.09,.105,.058,alpha)}
 function fade(p,q,r,s,a){dot(p,a);dot(q,a);dot(r,0);dot(r,0);dot(s,0);dot(p,a)}
 for(const b of D.lots){
  let [x,y]=b.center,P=loc(x,y,b.a);
  const rect=d=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>P(u*(b.length/2+d),v*(b.width/2+d),.025));
  let inner=rect(-.13),outer=rect(1.66);
  for(let i=0;i<4;i++){let j=(i+1)%4;fade(inner[i],inner[j],outer[j],outer[i],.245)}
 }
 for(const [x,y,r] of D.trees){
   for(let i=0;i<9;i++){
     dot([x,y,.017],.245);
     for(let j of [i,i+1])dot([x+r*1.33*cos(j*tau/9),y+r*1.33*sin(j*tau/9),.017],0)
   }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,4));
 scene.add(new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})));
}

export function build(scene){
 const surface=new T.Group();scene.add(surface);contact(surface);
 let seed=674,rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const material=()=>new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.94});
 const main=batch(),cover=batch(),earth=batch(),seaBatch=batch(),houses=batch();
 layers(main,0,earth);layers(cover,1,earth);ocean(seaBatch,rand,earth);blocks(houses);const obstacles=[[0,0,.45,.45,0]];decoration(main,cover,rand,obstacles);
 const bay=seaBatch.mesh(material()),soil=earth.mesh(material()),buildings=houses.mesh(material());
 const items=[main.mesh(material()),cover.mesh(material()),buildings,bay];surface.add(...items);scene.add(soil);
 const textureWeather=[finishSurface(buildings,'building'),...items.slice(0,2).map(m=>finishSurface(m,'street'))];
 const light=new T.DirectionalLight(0xfff2dd,2.5);
 light.position.set(-238,-116,242);light.target.position.set(-61,0,0);
 light.castShadow=true;light.shadow.mapSize.set(2048,2048);
 Object.assign(light.shadow.camera,{left:-168,right:168,top:165,bottom:-165,near:5,far:580});
 light.shadow.normalBias=.016;light.shadow.bias=-.00093;
 const ambient=new T.HemisphereLight(0xfffbed,0xd8dfea,2.1);
 ambient.position.set(0,0,1);scene.add(light,light.target,ambient);
 const floor=new T.Mesh(new T.PlaneGeometry(2400,2400),new T.ShadowMaterial({opacity:.116}));
 floor.position.z=-11.1;floor.receiveShadow=true;scene.add(floor);
 return {obstacles,textureWeather,items,surface,soil,buildings,bay,light,ambient,floor};
}
