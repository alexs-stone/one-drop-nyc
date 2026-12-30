import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import D from './district.json' with {type:'json'};
import M from './mesh.json' with {type:'json'};
import {cityMap,direction,walkerOnMap} from './city.mjs';

const obstacles=process.env.OD_OBSTACLES?JSON.parse(readFileSync(process.env.OD_OBSTACLES)): [];
const map=cityMap(D,obstacles);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
test('reachable from the initial street to all 94 model cells within 1.5 m, including endpoints',()=>{
 const n=M.nodes[M.sites[0]], start=map.nearest(n.x,n.y);
 assert.equal(M.nodes.length,94);
 for(const [id,p] of M.nodes.entries()){
   const goal=map.nearest(p.x,p.y);
   assert(Math.hypot(goal[0]-p.x,goal[1]-p.y)<1.5,'cell '+id);
   let [x,y]=start;
   const path=map.route(x,y,...goal);assert(path,'cell '+id);
   for(const [u,v] of path){
     const n=Math.ceil(Math.hypot(u-x,v-y)/.1);
     for(let j=1;j<=n;j++)assert(map.open(x+(u-x)*j/n,y+(v-y)*j/n),'blocked segment for cell '+id);
     x=u;y=v;
   }
   assert(Math.hypot(x-goal[0],y-goal[1])<1e-6);
 }
 console.log('Navigation',Math.round(map.area),'square metres,',obstacles.length,'additional props, 94 cells');
});
test('water, map boundary, tree trunks, buildings and extra props are blocked',()=>{
 assert(!map.open(-90,93));assert(!map.open(36,-77));
 for(const [x,y] of D.trees)assert(!map.open(x,y));
 for(const lot of D.lots)assert(!map.open(...lot.center),lot.id);
 for(const [x,y] of obstacles)assert(!map.open(x,y));
});
test('four streets, then override the destination, stop and stay put',()=>{
 const player=walkerOnMap(map,-3,2,0);
 for(const id of [47,64,14,80]){
   const n=M.nodes[id];assert(player.go(n.x,n.y));
   let steps=0;
   while(player.steps.length){
     const last={...player};
     player.step(.065,null,4.4);
     assert(map.open(player.x,player.y)&&map.open(player.dogX,player.dogY));
     assert(distance(player,last)<.29);
     assert(Math.hypot(last.dogX-player.dogX,last.dogY-player.dogY)<.46);
     assert(Math.hypot(player.x-player.dogX,player.y-player.dogY)<2.5);
     assert(++steps<1500);
   }
   assert(distance(player,n)<1.5);
 }
 assert(player.distance>290);
 assert(player.go(-89,-99));
 player.step(.06,[0,1],2);
 const hold={...player};assert.equal(player.steps.length,0);
 for(let i=0;i<100;i++)player.step(.04,null,4);
 assert.equal(distance(player,hold),0);
});
test('movement basis rotates with the camera, diagonal speed is capped',()=>{
 for(const theta of [0,Math.PI/2,-.8,5.12]){
   const [x,y]=direction(0,1,theta);
   assert(Math.abs(x*Math.cos(theta)+y*Math.sin(theta))<1e-8);
   assert(Math.abs(y*Math.cos(theta)-x*Math.sin(theta)-1)<1e-8);
   assert(Math.abs(Math.hypot(...direction(1,-1,theta))-1)<1e-8);
 }
});
