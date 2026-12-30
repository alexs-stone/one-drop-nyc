import {walker as routeWalker} from './walk.mjs';
import * as T from 'three';
import {part,v,ball,brick,rod,tube,hoop,batchPart,shape,mat,rng} from './forms.js';
const {sin,cos,PI,min,max,sqrt}=Math;
const milk='#fff5de',ink='#182837',sienna='#a44920',gold='#e68a35',fur='#f9af51',blush='#f97c61';
const yellow='#ffae10',skin='#bf714c',hair='#39251d',dark='#194356',green='#206162';
const smooth=(x,a,b)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
function dog(g){
 const actor=part(g),body=part(actor),coat=part(body),head=part(body,.255,0,.122);
 ball(coat,gold,-.02,0,.01,.372,.183,.19,22);
 ball(coat,milk,.092,0,-.04,.234,.177,.164);
 ball(coat,fur,-.21,0,.048,.166,.17,.164);
 for(let side of [-1,1]){
   ball(coat,gold,-.197,side*.11,-.012,.134,.092,.134);
   ball(coat,milk,.23,side*.09,.016,.108,.094,.116);
 }
 ball(coat,milk,.197,0,.122,.165,.182,.185);
 rod(coat,'#008488',[.204,0,.073],[.232,0,.145],.199,.19,24);
 ball(coat,'#e74b2d',.23,-.189,.098,.048,.018,.04);
 hoop(coat,'#f7b443',.234,-.204,.065,.041,.009).rotation.x=PI/2;
 const rand=rng(505);
 // Tapered clumps of two-tone fur sample the ellipsoid instead of a flat fur texture.
 function tuft(parent,center,radius,amount,tones){
   const vs=[],colors=[];
   for(let i=0;i<amount;i++){
     const z=rand()*1.48-.48,a=2*PI*rand(),q=sqrt(1-z*z),n=v(q*cos(a),q*sin(a),z);
     const root=v(...center).add(v(...radius).multiply(n));
     const side=v(-n.y,n.x,0).normalize().multiplyScalar(.003+rand()*.006);
     const crown=root.clone().addScaledVector(n,.009+rand()*.009);
     crown.x-=.016+rand()*.022;crown.z-=rand()*.012;
     let c=new T.Color(tones[i%tones.length]);
     for(const pt of [root.clone().add(side),root.clone().sub(side),crown]){
       vs.push(...pt.toArray());colors.push(c.r,c.g,c.b)
     }
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(vs,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
   g.computeVertexNormals();
   const fur=shape(parent,g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.94}),0,0,0);
   fur.castShadow=false;
 }
 batchPart(coat);
 tuft(body,[-.04,0,.01],[.361,.181,.188],1040,['#e99436','#e99831','#f0ad45','#e49233']);
 const face=part(head),eyes=part(head);
 ball(face,fur,.08,0,.113,.219,.209,.207,24);
 ball(face,milk,.153,0,.042,.197,.195,.136,20);
 ball(face,milk,.252,0,.137,.057,.056,.14);
 for(let s of [-1,1]){
   let e=part(face,.015,s*.131,.232);e.rotation.x=-s*.32;e.rotation.y=-.16;
   ball(e,gold,0,0,.083,.085,.088,.156,16);
   ball(e,'#dc7551',.047,0,.099,.047,.064,.122);
   ball(face,sienna,.203,s*.134,.158,.059,.055,.064);
   ball(eyes,ink,.228,s*.136,.155,.049,.045,.055,18);
   ball(eyes,'#ffffff',.251,s*.165,.177,.014);
   ball(face,milk,.205,s*.11,.233,.04,.027,.017);
   ball(face,milk,.288,s*.047,.063,.094,.079,.067);
 }
 for(let side of [-1,1])for(let i=0;i<3;i++){
    ball(face,'#a77e55',.341,side*(.086+i*.013),.08-.012*i,.005);
    tube(face,'#ffe3b7',[[.32,side*.103,.08-i*.011],[.335,side*.139,.07-i*.012],[.311,side*.199,.076-i*.021]],.0016,5)
 }
 batchPart(eyes);
 ball(face,ink,.359,0,.109,.047,.057,.038,18);
 ball(face,'#889092',.392,-.012,.131,.011,.014,.006);
 ball(face,'#5b392e',.311,0,.005,.064,.074,.037);
 ball(face,'#ef7866',.35,0,-.012,.052,.042,.026);
 batchPart(face);
 let tail=part(body,-.29,0,.079);
 tube(tail,gold,[[0,0,0],[-.122,0,.055],[-.156,0,.185],[-.084,0,.232]],.056);
 ball(tail,milk,-.1,0,.218,.074,.062,.063);batchPart(tail);
 const legs=[];
 for(let x of [-1,1])for(let y of [-1,1]){
   let hip=part(actor,x*.198,y*.111,0);
   rod(hip,x>0?milk:gold,[0,0,.02],[.012,0,-.164],.074,.044);
   ball(hip,milk,.027,0,-.163,.086,.057,.049);batchPart(hip);legs.push({hip,x,y});
 }
 // Brass ring on the back of the harness, behind the ears.
 tube(body,'#008488',[[.192,.15,.116],[.066,.093,.172],[-.035,0,.194],[.066,-.093,.172],[.192,-.15,.116]],.021);
 hoop(body,'#eaac48',-.035,0,.21,.036,.01).rotation.x=PI/2;
 const attach=part(body,-.035,0,.231);
 function pose(t,depth,pace,dir){
   const swim=smooth(depth,.185,.285),run=t*10,stroke=t*12;
   const base=.274+max(0,depth-.239)*swim;
   body.position.z=base+.013*sin(run*2)*pace+.019*sin(t*5)*swim;
   body.rotation.y=.023*sin(run)*pace-.079*swim;
   head.rotation.y=-.076+.053*sin(t*4.2)+.24*(1-swim)*Math.pow(max(0,sin(t*1.69)),5);
   head.rotation.z=-dir*(.29+.21*sin(t*1.61));
   eyes.scale.z=1-.93*Math.pow(max(0,cos(t*1.86+2.1)),120);
   eyes.position.z=.156*(1-eyes.scale.z);
   tail.rotation.z=.73*sin(t*12);tail.rotation.y=.19*sin(t*8)-swim*.5;
   for(let {hip,x,y} of legs){
     const phase=x*y*PI*.5,a=(1-swim)*.62*sin(run+phase)*pace+swim*(.76*sin(stroke+y*PI*.5+x)-.39*x);
     hip.position.z=.211+max(0,depth-.239)*swim+.04*max(0,cos(run+phase))*pace*(1-swim);
     hip.rotation.y=a;hip.rotation.x=y*(.09+swim*.33);
   }
 }
 return {actor,attach,pose}
}
function walker(g){
 const actor=part(g),hips=part(actor),torso=part(hips),coat=part(torso),head=part(torso,.026,0,.723);
 // Waders, stitched raincoat, detachable hood and small day pack.
 ball(coat,dark,0,0,.04,.154,.171,.157);
 rod(coat,yellow,[0,0,.006],[.02,0,.481],.219,.188,24);
 rod(coat,'#e39315',[0,0,-.014],[0,0,.023],.224,.222,24);
 ball(coat,yellow,.019,0,.456,.197,.196,.145);
 ball(coat,'#ee8c11',-.117,0,.51,.138,.228,.127);
 rod(coat,'#eb8017',[.021,0,.52],[.021,0,.602],.159,.138);
 ball(coat,green,.065,0,.565,.157,.139,.078);
 for(let n=0;n<4;n++)ball(coat,'#aa4a13',.213,0,.096+n*.103,.014);
 for(let y of [-1,1]){
   const pocket=brick(coat,'#f79a10',.102,y*.151,.151,.152,.075,.113,.025);pocket.rotation.z=-y*.27;
   const stripe=brick(coat,'#ffdf73',.108,y*.151,.211,.158,.079,.025,.009);stripe.rotation.z=-y*.27;
   tube(coat,'#475e50',[[-.25,y*.121,.32],[-.037,y*.146,.566],[.123,y*.131,.478],[.118,y*.163,.287]],.022);
 }
 brick(coat,'#356959',-.218,0,.305,.203,.337,.411,.067);
 brick(coat,'#508877',-.297,0,.396,.102,.334,.168,.043);
 brick(coat,'#c77938',-.316,0,.19,.036,.276,.102,.011);
 for(let j=0;j<27;j++){
   const a=j*2*PI/27;
   ball(coat,'#ffd584',.222*cos(a),.222*sin(a),.015,.005,.005,.004,5)
 }
 for(let sign of [-1,1]){
   tube(coat,'#ffd255',[[.195,sign*.082,.03],[.218,sign*.052,.215],[.205,sign*.049,.42]],.005);
   tube(coat,'#294e4b',[[.127,sign*.102,.522],[.169,sign*.07,.401],[.185,sign*.073,.303]],.009);
   ball(coat,'#ccb778',.185,sign*.073,.30,.015);
 }
 batchPart(coat);
 const face=part(head);
 ball(face,skin,.022,0,.029,.193,.176,.201,24);
 ball(face,hair,-.067,0,.063,.173,.193,.223,20);
 ball(face,hair,-.221,0,.162,.117,.124,.123);
 ball(face,skin,.202,0,.025,.043,.044,.033);
 for(let sign of [-1,1]){
   ball(face,skin,.006,sign*.169,.021,.05,.037,.06);
   ball(face,hair,.016,sign*.162,.091,.032,.028,.072);
   ball(face,ink,.179,sign*.082,.057,.018,.018,.025);
   ball(face,'#ffedc5',.187,sign*.088,.069,.006);
   ball(face,'#c85d45',.157,sign*.108,.01,.029,.023,.014);
   tube(face,hair,[[.145,sign*.106,.094],[.167,sign*.074,.107],[.176,sign*.054,.103]],.007);
 }
 tube(face,'#763724',[[.185,-.042,-.039],[.193,0,-.048],[.185,.042,-.039]],.006);
 ball(face,'#c23d26',-.019,0,.179,.216,.206,.138,24);
 rod(face,'#df4829',[-.01,0,.124],[-.018,0,.184],.222,.221,30);
 for(let i=0;i<36;i++)rod(face,'#d03b20',[.211*cos(i*.1745)-.01,.211*sin(i*.1745),.124],[.217*cos(i*.1745)-.02,.217*sin(i*.1745),.18],.008);
 for(let j=0;j<26;j++){
   const a=j*2*PI/26;
   tube(face,j%2?'#d64525':'#ca3922',[[.21*cos(a)-.02,.208*sin(a),.176],[.192*cos(a)-.019,.191*sin(a),.24],[.124*cos(a)-.025,.127*sin(a),.289],[-.033,0,.315]],.008,10)
 }
 ball(face,'#e85432',-.051,0,.318,.054);
 batchPart(face);
 const legs=[],arms=[];
 for(let sign of [-1,1]){
   const thigh=part(hips,0,.097*sign,0),upper=part(thigh);
   rod(upper,dark,[0,0,.02],[0,0,-.356],.092,.080);
   ball(upper,dark,0,0,-.356,.081);batchPart(upper);
   const shin=part(thigh,0,0,-.356),lower=part(shin);
   rod(lower,'#295466',[0,0,.0],[0,0,-.365],.081,.063);
   rod(lower,'#a7371d',[0,0,-.106],[0,0,-.373],.086,.078);
   rod(lower,'#c74b29',[0,0,-.087],[0,0,-.126],.093,.093);
   batchPart(lower);
   const foot=part(shin,0,0,-.353);
   brick(foot,'#b84025',.048,0,-.018,.256,.163,.135,.054);
   brick(foot,'#452c26',.054,0,-.081,.264,.169,.042,.015);batchPart(foot);
   legs.push({thigh,shin,foot,sign});
   const arm=part(torso,.013,sign*.185,.445),sleeve=part(arm);
   ball(sleeve,yellow,0,0,0,.083);
   rod(sleeve,yellow,[0,0,0],[0,0,-.274],.087,.078);
   ball(sleeve,yellow,0,0,-.268,.078);batchPart(sleeve);
   const hand=part(arm,0,0,-.274),fore=part(hand);
   rod(fore,yellow,[0,0,0],[0,0,-.227],.079,.071);
   rod(fore,green,[0,0,-.218],[0,0,-.254],.069,.064);
   ball(fore,skin,.008,0,-.288,.07,.05,.069);
   ball(fore,skin,.058,.003,-.273,.029,.037,.036);
   batchPart(fore);arms.push({arm,hand,sign,fist:part(hand,0,0,-.29)});
 }
 const umbrella=part(actor);
 rod(umbrella,'#4e4637',[0,0,0],[0,0,1.05],.015);
 tube(umbrella,'#754022',[[0,0,.1],[0,0,-.095],[-.055,0,-.132],[-.099,0,-.069]],.018);
 for(let i=0;i<10;i++){
   let a=i*PI/5,pts=[],idx=[];
   for(let j=0;j<=6;j++)for(let k=0;k<=5;k++){
     let f=j/6,angle=a+PI/5*(k/5),r=.705*f;
     pts.push(r*cos(angle),r*sin(angle),1.09-.29*f*f+.026*sin(k*PI/5)*f);
     if(j&&k){let q=j*6+k;idx.push(q-7,q-1,q,q-7,q,q-6)}
   }
   let geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(pts,3));geom.setIndex(idx);geom.computeVertexNormals();
   shape(umbrella,geom,i%2?'#088493':'#126675',0,0,0);
   tube(umbrella,'#97d4b2',[[0,0,1.09],[.345*cos(a),.345*sin(a),1.02],[.71*cos(a),.71*sin(a),.796]],.007);
 }
 ball(umbrella,'#70412b',0,0,1.102,.033);
 batchPart(umbrella).material.side=T.DoubleSide;
 function pose(t,h,pace,direction,rain,distance){
    const stride=distance*6.4;
    const deck=.12+max(0,h-1.07);
    hips.position.z=.765+deck+.026*pace*cos(2*stride)-.02*(1-pace);
    torso.rotation.y=.05+.015*sin(t*3.7);torso.rotation.z=.041*sin(stride)*pace;
    head.rotation.z=-direction*(.38+.17*cos(t*1.3));head.rotation.y=.097+.075*cos(t*1.7);
    for(let {thigh,shin,foot,sign} of legs){
     const phase=stride+(sign>0?0:PI),x=.247*pace*sin(phase);
     const drop=hips.position.z-deck-.102-.107*max(0,cos(phase))*pace;
     const bend=2*Math.acos(min(1,Math.hypot(x,drop)/.709));
     thigh.rotation.y=-Math.atan2(x,drop)-bend/2;shin.rotation.y=bend;foot.rotation.y=-thigh.rotation.y-bend;
    }
    for(let {arm,hand,sign} of arms){
      let holds=sign===1&&rain;
      arm.rotation.y=holds?-.31:sign===-1?-.37+.11*sin(stride)*pace:.5*sin(stride)*pace;
      arm.rotation.x=sign*(holds?.03:.136);
      hand.rotation.y=holds?-1.86:sign===-1?-.92:-.394;
    }
    umbrella.visible=rain;
    if(rain){
      arms[1].fist.getWorldPosition(umbrella.position);actor.worldToLocal(umbrella.position);
      umbrella.rotation.y=-.212+.025*sin(t);umbrella.rotation.x=.142;
    }
 }
 return {actor,pose,fist:arms[0].fist}
}
function fish(g,k){
 const actor=part(g),body=part(actor);
 const c=k?'#f39424':'#ef5b29',fin=k?'#ffce68':'#ff9e60';
 ball(body,k?'#ed8721':milk,.02,0,0,.224,.082,.084,18);
 ball(body,c,.151,0,.012,.089,.069,.07);
 ball(body,c,-.06,0,.05,.079,.067,.046);
 ball(body,fin,-.036,0,.073,.082,.014,.044).rotation.y=.33;
 for(let i of [-1,1]){
   ball(body,ink,.178,i*.054,.03,.014);
   ball(body,milk,.182,i*.059,.036,.005);
   ball(body,fin,.033,i*.09,-.006,.064,.024,.012).rotation.z=-i*.73;
 }
 batchPart(body);const tail=part(actor,-.147,0,0);
 for(let sign of [-1,1])ball(tail,fin,-.082,sign*.018,sign*.039,.118,.024,.028).rotation.y=sign*.51;
 batchPart(tail);return {actor,tail}
}
export function cast(scene){
 const group=part(scene),person=walker(group),pet=dog(group),fishes=[fish(group,0),fish(group,1)];
 const curve=new T.QuadraticBezierCurve3(v(0,0,0),v(.4,0,.1),v(.9,0,0));
 const lead=shape(group,new T.TubeGeometry(curve,20,.014,6,false),'#c2361c',0,0,0);
 const from=v(0,0,0),to=v(0,0,0),paw=v(0,0,0);
 // Reuse the tube. Its center and tangent change as both ends move.
 lead.frustumCulled=false;
 const mid=v(),tangent=v(),normal=v(),side=v(),up=v(0,0,1),radial=v();
 function bend(){
   const {position,normal:ns}=lead.geometry.attributes;
   for(let i=0;i<=20;i++){
     curve.getPoint(i/20,mid);curve.getTangent(i/20,tangent);
     normal.crossVectors(tangent,up).normalize();side.crossVectors(tangent,normal);
     for(let j=0;j<=6;j++){
       const a=j*PI/3,k=i*7+j;
       radial.copy(normal).multiplyScalar(-cos(a)).addScaledVector(side,sin(a));
       ns.setXYZ(k,radial.x,radial.y,radial.z);
       position.setXYZ(k,mid.x+.014*radial.x,mid.y+.014*radial.y,mid.z+.014*radial.z)
     }
   }
   position.needsUpdate=ns.needsUpdate=true;
 }
 const route=routeWalker();
 let path=route.step(0,0,null);
 function advance(dt,depth,axis){path=route.step(dt,depth,axis)}
 function reset(){route.reset();advance(0,0,null)}
 function update(t,depth,rain,narrow,city=null){
   const swim=smooth(depth,.185,.285),{x:travel,y,yaw,sign:direction,pace,distance}=(city||path);
   const walkX=travel-.605*direction;
   const near=(x,r)=>1-smooth(Math.abs(walkX-x),.12,r);
   // Keep a lane behind the hydrant and the trunks on the curb, then bend
   // gently around the post box. The leash follows the moving hand and collar.
   const lane=.79+y+.56*(near(-8.14,1.2)+near(-3.54,1.1)+near(8.25,1.25))
     +.29*(near(-2.48,.86)+near(2.14,1.05))-.27*(near(-1.34,.89)+near(4.16,1.17));
   if(city)person.actor.position.set(0,0,-.12);
   else person.actor.position.set(walkX,lane,0);
   person.actor.rotation.z=yaw;
   if(city)pet.actor.position.set(city.dogX-city.x,city.dogY-city.y,city.dogBase-city.base);
   else pet.actor.position.set(travel+.617*direction,-.398+y+.113*sin(distance*1.54),0);
   pet.actor.rotation.z=city?city.dogYaw:yaw-.115*direction;
   pet.pose(t,depth,pace,city?1:direction);person.pose(t,city?city.personDepth:depth,pace,city?1:direction,rain>.1,distance);
   pet.attach.getWorldPosition(to);person.fist.getWorldPosition(from);
   group.worldToLocal(from);group.worldToLocal(to);
   curve.v0.copy(from);curve.v1.copy(from).lerp(to,.5);curve.v1.z-=.235+.045*cos(distance*4);curve.v2.copy(to);
   bend();
   fishes.forEach(({actor,tail},i)=>{
     const theta=t*(.699+i*.18)+i*3.71;
     const jump=Math.pow(max(0,sin(t*1.99+i*2.46)),8);
     actor.position.set((city?0:travel)+(narrow?1.06:1.79)*cos(theta),(city?-.42:-1.55)+.44*sin(theta)-.39*i,depth-.04+.013*sin(6*t)+jump*.195);
     if(city){
       const water=city.waterAt(city.x+actor.position.x,city.y+actor.position.y);
       actor.position.z=water-city.base-.04+jump*.195;
       actor.visible=depth>=.42&&water>.35;
     }
     else actor.visible=depth>=.42;
     actor.rotation.z=Math.atan2(.44*cos(theta),-(narrow?1.06:1.79)*sin(theta));
     actor.rotation.y=-.38*cos(t*1.99+i*2.46)*jump;tail.rotation.z=.68*sin(t*11+i);actor.scale.setScalar(1.29);
   });
   paw.copy(pet.actor.position);
   return {paw,person:person.actor.position,fish:fishes.map(f=>f.actor.position),swim}
 }
 return {update,group,advance,reset,get path(){return path}};
}
