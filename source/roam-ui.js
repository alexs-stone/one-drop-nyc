import {D} from './model.js';
const {hypot,max}=Math;
const $=id=>document.getElementById(id);
export function walkControls({destination,steer,stop,follow}){
 const map=$('locator'),ctx=map.getContext('2d'),stick=$('stick'),puck=stick.firstElementChild;
 const [left,bottom,right,top]=D.bounds;
 const width=right-left,height=top-bottom,pad=9;
 const background=document.createElement('canvas');
 background.width=map.width=(width+2*pad)*2;
 background.height=map.height=(height+2*pad)*2;
 const c=background.getContext('2d');
 const pos=(x,y)=>[x-left+pad,top-y+pad];
 const path=(points,context=c)=>{
   for(const [i,p] of points.entries())context[i?'lineTo':'moveTo'](...pos(...p));
 };
 c.scale(2,2);
 c.fillStyle='#a5d6db';c.fillRect(0,0,map.width,map.height);
 for(const [geometry,color] of [[D.land.flat(),'#d5e0b9'],[D.roads.flat(),'#fffef2'],[D.lots.flatMap(l=>l.geo),'#a99d85']]){
   c.fillStyle=color;
   for(const poly of geometry){
     c.beginPath();
     for(const ring of poly){path(ring);c.closePath()}
     c.fill('evenodd');
   }
 }
 c.fillStyle='#648f69';
 for(const [x,y,r] of D.trees){
   c.beginPath();c.arc(...pos(x,y),r*.74,0,Math.PI*2);c.fill();
 }
 c.fillStyle='#144548';c.font='bold 18px system-ui';c.fillText('N',10,22);
 ctx.scale(2,2);
 map.addEventListener('click',e=>{
   if(!e.detail)return;
   const rect=map.getBoundingClientRect();
   destination(left-pad+(e.clientX-rect.left)*(width+2*pad)/rect.width,
               top+pad-(e.clientY-rect.top)*(height+2*pad)/rect.height);
 });
 let pointer=null;
 function drive(e){
   if(pointer!==e.pointerId)return;
   const b=stick.getBoundingClientRect(),dx=e.clientX-b.left-b.width/2,dy=e.clientY-b.top-b.height/2;
   const r=b.width*.32,dist=hypot(dx,dy),n=max(r,dist);
   puck.style.transform='translate('+r*dx/n+'px,'+r*dy/n+'px)';
   steer(dist<4?0:dx/n,dist<4?0:-dy/n);
 }
 stick.onpointerdown=e=>{
   if(pointer!=null)return;
   e.preventDefault();pointer=e.pointerId;stick.setPointerCapture(pointer);drive(e)
 };
 stick.onpointermove=drive;
 function up(e){
   if(pointer==null||e?.pointerId!=null&&e.pointerId!==pointer)return;
   pointer=null;puck.style.transform='';steer(0,0);
 }
 stick.onlostpointercapture=stick.onpointercancel=stick.onpointerup=up;
 window.addEventListener('blur',()=>up());
 document.addEventListener('visibilitychange',()=>up());
 $('stopWalk').onclick=stop;
 $('followHint').onclick=follow;
 function draw(player,angle,z,project,automatic){
   const hint=$('walkHint'),label=$('remaining'),pin=$('walkerPin');
   const show=z>=1.54;
   const routing=!!player?.steps.length;
   const distance=player?.steps.reduce((d,p,i,steps)=>{
     const prev=i?steps[i-1]:[player.x,player.y];return d+hypot(p[0]-prev[0],p[1]-prev[1]);
   },0)??0;
   $('stopWalk').hidden=!routing;label.hidden=!routing;
   $('walkKeys').hidden=routing;
   hint.classList.toggle('routing',routing);
   if(routing)label.textContent=(automatic?'Exploring · ':'')+Math.ceil(distance)+' m';
   map.hidden=!show||z>=4.45;
   stick.hidden=!show;
   pin.hidden=!player||z<3.52;
   if(!pin.hidden){
     const [x,y]=project([player.x,player.y,1.4]);
     pin.style.left=x+'px';pin.style.top=y+'px';
   }
   if(map.hidden||!player)return;
   ctx.drawImage(background,0,0,map.width/2,map.height/2);
   for(const point of Object.values(D.inlets)){ctx.beginPath();ctx.arc(...pos(...point),2.5,0,Math.PI*2);ctx.fillStyle="#ac5025";ctx.fill()}
   const [x,y]=pos(player.x,player.y);
   if(routing){
     ctx.beginPath();ctx.moveTo(x,y);path(player.steps,ctx);
     ctx.lineCap=ctx.lineJoin='round';ctx.lineWidth=7;ctx.strokeStyle='#fffef4';ctx.stroke();
     ctx.lineWidth=4;ctx.strokeStyle='#006e71';ctx.stroke();
     ctx.beginPath();ctx.arc(...pos(...player.steps.at(-1)),7,0,Math.PI*2);ctx.fillStyle='#006e71';ctx.fill();
     ctx.lineWidth=3;ctx.strokeStyle='white';ctx.stroke();
   }
   ctx.save();ctx.translate(x,y);ctx.rotate(-angle);
   ctx.beginPath();ctx.moveTo(-21,-38);ctx.lineTo(21,-38);ctx.lineTo(0,0);ctx.fillStyle='#004c5977';ctx.fill();
   ctx.beginPath();ctx.arc(0,0,9,0,Math.PI*2);ctx.fillStyle='#c75321';ctx.fill();
   ctx.lineWidth=4;ctx.strokeStyle='#fff';ctx.stroke();ctx.restore();
 }
 return {draw,up};
}
