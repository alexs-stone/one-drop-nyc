import test from 'node:test';
import assert from 'node:assert/strict';
import {walker} from './walk.mjs';

test('walk crosses multiple doorways, takes both directions and stays in the street',()=>{
 const w=walker(),start=w.step(0,0,null);
 let min=0,max=0,last=start;
 for(let i=0;i<1800;i++){
   const p=w.step(.04,.15,null);
   min=Math.min(min,p.x);max=Math.max(max,p.x);
   assert(Math.abs(p.x-last.x)<=.0401&&Math.abs(p.y)<=.111);
   assert(Math.abs(p.yaw-last.yaw)<.2);
   assert(p.distance>=last.distance);
   last=p;
 }
 assert(min< -9&&max>9&&last.distance>49);
 w.reset();assert.deepEqual(w.step(0,0,null),start);
});
test('manual reversal, hold and bounded steps even after a suspended frame',()=>{
 const w=walker();
 for(let i=0;i<230;i++)w.step(.05,0,1);
 assert(Math.abs(w.step(.05,0,1).x-9.3)<1e-9);
 for(let i=0;i<18;i++)w.step(.05,0,-1);
 const p=w.step(0,0,0);
 assert(p.x<9&&p.sign===-1);
 assert.deepEqual(w.step(180,0,0),p);
 assert(w.step(180,0,-1).x>=p.x-.101);
 w.reset();
 assert(w.step(.1,.8,1).x<w.step(.1,0,1).x/2);
});
