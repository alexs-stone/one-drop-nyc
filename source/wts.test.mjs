import test from 'node:test';
import assert from 'node:assert/strict';
import {simulate} from './basin.mjs';
import {transects,capacity,anchors,closest,ground,districtSurvey,roads,lots,siteCoordinates} from './wts.mjs';
import {walkingDistrict} from './wts.mjs';

const equal=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' vs '+b);

test('Hong Kong source geometry and independent station coordinates',()=>{
 assert.deepEqual(siteCoordinates,[[838190,822515],[837968,822512],[837755,822898],[837690,822080]]);
 assert.equal(districtSurvey.grid.flat().length,52800);
 assert.equal(lots.length,619);assert.equal(roads.length,248);
 assert(lots.every(([l,h])=>Number.isFinite(h)&&Number.isFinite(l)&&l<h));
 for(const c of transects){
  assert.equal(closest(c.x,c.y),c.id);
  assert.equal(ground(c.x,c.y),c.elevation);
 }
 assert(ground(-245,398)>ground(190,15)+20);
});
test('all sections are mutually reachable, focus stays on the sampled terrain',()=>{
 const map=walkingDistrict();
 const a=transects[3];
 for(const p of transects)assert(map.open(p.x,p.y),'blocked '+p.id);
 for(let i=10;i<transects.length;i+=7){
  const t=transects[i];
  const route=map.route(a.x,a.y,t.x,t.y);
  assert(route?.length);
  assert(route.every(([x,y])=>map.open(x,y)));
 }
});
test('matched rain and minute. Basin and local probes close their separate water balances',()=>{
 for(const settings of [{},{soak:0,diversion:100,area:90},{useGauges:false,shift:40,area:10},{rain:0},{diversion:0}]){
  const off=simulate('hk',settings),on=simulate('hk',{...settings,storage:true});
  let stored=0,overflow=0;
  for(const [m,f] of on.entries()){
   const t=f.tank,base=off[m];
   assert.equal(f.rain,base.rain);assert.equal(base.tank.stored,0);
   equal(t.inflow,t.stored-stored+t.outflow);equal(t.totalIn,t.stored+t.totalPassed);
   equal(t.totalIn,base.tank.totalIn);
   equal(t.totalIn,f.accumulation*(settings.area??50)*10*(1-(settings.soak??15)/100));
   equal(t.totalSpill,overflow+t.overflow);
   equal(f.rainIn,f.drained+70*f.depth.reduce((a,v)=>a+v,0));
   if(stored===capacity)equal(t.inflow,t.outflow);
   assert(t.stored>=stored&&t.stored<=capacity);
   assert.deepEqual(f.depth.slice(14),base.depth.slice(14));
   assert(f.depth.every((v,i)=>v<=base.depth[i]+1e-8));
   if(!t.totalIn||settings.diversion===0)assert.deepEqual(f.depth,base.depth);
   overflow=t.totalSpill;stored=t.stored;
  }
 }
 const f=simulate('hk',{storage:true});
 equal(f.at(-1).tank.stored,47000);equal(f.at(-1).tank.totalSpill,4255);
 assert(f[52].depth[3]<simulate('hk')[52].depth[3]);
 assert.throws(()=>simulate('york',{storage:true}),RangeError);
 assert.throws(()=>simulate('hk',{storage:'false'}),RangeError);
 assert.throws(()=>simulate('hk',{area:13}),RangeError);
 assert.throws(()=>simulate('hk',{diversion:101}),RangeError);
});
