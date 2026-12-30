import {createGrid} from './grid.mjs';
const {cos,sin,hypot,abs,ceil,min,max,round,floor}=Math;

// The painted roads and land share a seam. Union the two parts before
// leaving clearance at the shoreline, buildings, vehicles and furnishings.
export function cityMap(D,obstacles){
 const [west,south,east,north]=D.bounds,unit=.4;
 const width=1+floor((east-west)/unit),height=1+floor((north-south)/unit);
 const mask=new Uint8Array(width*height),surface=mask.slice();
 function paint(poly,into,value){
   const edges=[];let low=height,high=0;
   for(const ring of poly){
     for(let i=0,j=ring.length-1;i<ring.length;j=i++){
       const [x,y]=ring[i],[a,b]=ring[j];
       if(y===b)continue;
       const start=ceil((min(y,b)-south)/unit),end=ceil((max(y,b)-south)/unit);
       low=min(low,start);high=max(high,end);
       edges.push({start,end,x,y,slope:(a-x)/(b-y)});
     }
   }
   for(let j=max(0,low);j<min(height,high);j++){
     const xs=[],v=south+j*unit;
     for(const e of edges)if(j>=e.start&&j<e.end)xs.push(ceil((e.x+(v-e.y)*e.slope-west)/unit));
     xs.sort((a,b)=>a-b);
     for(let i=1;i<xs.length;i+=2){
       const left=max(0,xs[i-1]),right=min(width,xs[i]);
       if(left<right)into.fill(value,j*width+left,j*width+right);
     }
   }
 }
 for(const p of D.land.flat())paint(p,mask,1);
 for(const p of D.water)paint(p,mask,0);
 for(const p of D.paths.flat())paint(p,surface,1);
 for(const p of D.kerb.flat())paint(p,surface,1);
 for(const p of D.roads.flat())paint(p,surface,2);
 for(const lot of D.lots)for(const poly of lot.geo)paint(poly,mask,0);
 const raw=mask.slice();
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
   const k=j*width+i;
   if(!i||!j||j===height-1||i===width-1||
     !raw[k-1]||!raw[k+1]||!raw[k-width]||!raw[k+width]||
     !raw[k-width-1]||!raw[k-width+1]||!raw[k+width-1]||!raw[k+width+1])mask[k]=0;
 }
 function block(x,y,rx,ry,a,circle=false){
   const radius=hypot(rx,ry),c=cos(a),s=sin(a);
   for(let j=max(0,ceil((y-radius-south)/unit));j<height&&south+j*unit<=y+radius;j++){
     for(let i=max(0,ceil((x-radius-west)/unit));i<width&&west+i*unit<=x+radius;i++){
       const dx=west+i*unit-x,dy=south+j*unit-y;
       if(circle?dx*dx+dy*dy<=rx*rx:abs(dx*c+dy*s)<=rx&&abs(-dx*s+dy*c)<=ry)mask[j*width+i]=0;
     }
   }
 }
 for(const [x,y,r] of D.trees){
   const radius=(r>1.3?r*.1:r*.84)+.47;
   block(x,y,radius,radius,0,true);
 }
 for(const [x,y,l,w,a] of obstacles)block(x,y,l/2+.48,w/2+.48,a);

 // Keep a single connected land mass. Tiny pockets trapped between adjoining
 // fences must never be chosen by an automatic start or by a minimap tap.
 const seen=new Uint8Array(mask.length),queue=new Int32Array(mask.length);
 let largest=[];
 for(let k=0;k<mask.length;k++)if(mask[k]&&!seen[k]){
   let head=0,end=1;queue[0]=k;seen[k]=1;
   while(head<end){
     const i=queue[head++];
     for(const n of [i-1,i+1,i-width,i+width])if(mask[n]&&!seen[n]){seen[n]=1;queue[end++]=n}
   }
   if(end>largest.length)largest=queue.slice(0,end);
 }
 mask.fill(0);for(const i of largest)mask[i]=1;
 const grid=createGrid({width,height,mask,unit});
 const world=([x,y])=>[west+x,south+y];
 const open=(x,y)=>grid.open(x-west,y-south);
 return {
   open,area:largest.length*unit*unit,
   ground:(x,y)=>surface[round((y-south)/unit)*width+round((x-west)/unit)]||0,
   nearest:(x,y)=>world(grid.nearest(x-west,y-south)),
   move:(x,y,dx,dy)=>world(grid.move(x-west,y-south,dx,dy)),
   route:(x,y,u,v)=>grid.route(x-west,y-south,u-west,v-south)?.map(world)??null
 };
}

// Project the input onto the camera's horizontal basis. Screen-up follows
// the ground at every yaw without accelerating as the camera tilts down.
export function direction(right,up,a){
 const n=max(1,hypot(right,up));
 return [(right*cos(a)-up*sin(a))/n,(right*sin(a)+up*cos(a))/n];
}

export function walkerOnMap(map,x,y,yaw){
 [x,y]=map.nearest(x,y);
 const player={x,y,yaw,pace:0,distance:0,steps:[],dogX:x,dogY:y,dogYaw:yaw};
 const clear=()=>{player.steps=[];player.pace=0};
 function go(tx,ty,margin=1.6){
   const [u,v]=map.nearest(tx,ty);
   if(hypot(u-tx,v-ty)>margin)return false;
   const steps=map.route(player.x,player.y,u,v);
   if(!steps)return false;
   player.steps=steps;return true;
 }
 const turn=(a,b,dt)=>a+Math.atan2(sin(b-a),cos(b-a))*(1-Math.exp(-16*dt));
 function step(dt,manual,speed){
   if(manual)clear();
   const priorX=player.x,priorY=player.y;
   if(manual){
     [player.x,player.y]=map.move(player.x,player.y,manual[0]*speed*dt,manual[1]*speed*dt);
   }else{
     let budget=speed*dt;
     while(player.steps.length&&budget>0){
       const [tx,ty]=player.steps[0],dx=tx-player.x,dy=ty-player.y,d=hypot(dx,dy);
       if(d<=budget){player.x=tx;player.y=ty;player.steps.shift();budget-=d}
       else{player.x+=dx*budget/d;player.y+=dy*budget/d;break}
     }
   }
   const {x,y}=player,dx=x-priorX,dy=y-priorY,moved=hypot(dx,dy);
   const pace=player.pace=min(1,moved/max(.001,dt*1.45));
   player.distance+=moved;
   if(moved>.00001)player.yaw=turn(player.yaw,Math.atan2(dy,dx),dt);
   // The dog follows the same collision field. When a corner closes the
   // direct line it follows the last metres of the person's footsteps.
   const trail=player.trail??(player.trail=[[x,y]]);
   if(hypot(x-trail.at(-1)[0],y-trail.at(-1)[1])>.14)trail.push([x,y]);
   if(trail.length>28)trail.shift();
   const c=cos(player.yaw),s=sin(player.yaw);
   const [bx,by]=[player.dogX,player.dogY];
   let dest=[x+c*.74+s*.62,y+s*.74-c*.62];
   if(!map.open(...dest)||hypot(bx-x,by-y)>1.6)dest=trail[max(0,trail.length-3)];
   const vx=dest[0]-bx,vy=dest[1]-by,steer=min(1-Math.exp(-11*dt),dt*(speed+2.2)/max(.01,hypot(vx,vy)));
   let [nextX,nextY]=map.move(bx,by,vx*steer,vy*steer);
   player.dogX=nextX;player.dogY=nextY;
   if(hypot(x-nextX,y-nextY)>1.7){
     // Follow the open side of a corner without snapping to the owner.
     const detour=map.route(bx,by,x,y);
     if(detour?.length){
       const [tx,ty]=detour[0],dist=hypot(tx-bx,ty-by);
       const fraction=min(1,(speed+2.65)*dt/max(.001,dist));
       player.dogX=bx+(tx-bx)*fraction;player.dogY=by+(ty-by)*fraction;
     }
   }
   const dogHeading=hypot(vx,vy)>.16?Math.atan2(vy,vx):player.yaw;
   player.dogYaw=turn(player.dogYaw,dogHeading,dt);
   return pace;
 }
 return Object.assign(player,{step,go,clear});
}
