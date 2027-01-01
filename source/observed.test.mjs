import test from 'node:test';
import assert from 'node:assert/strict';
import {observationAt,intervalTotal,measured,rainfall,downstream,surveys} from './observed.mjs';
import {simulate} from './basin.mjs';

test('sample time or no observation, never an interpolated measurement',()=>{
 const rows=[[0,0],[15,2],[45,1]];
 assert.equal(observationAt(rows,0),0);
 assert.equal(observationAt(rows,45),1);
 for(const t of [-1,1,30,46,NaN,'15'])assert.equal(observationAt(rows,t),null);
 for(const series of [[],{},null,[[0,2],[0,3]],[[0,0],[1,NaN]],[[0,0],[Infinity,4]],[[3,1],[0,0]],[null]])
  assert.equal(observationAt(series,0),null);
});
test('interval totals have open start, closed end, no extrapolation and no double counting',()=>{
 const rows=[[0,60,0],[60,120,2],[130,180,4]];
 assert.deepEqual([0,1,60,61,120,123,130,180,181].map(t=>intervalTotal(rows,t)),[null,0,0,2,2,null,null,4,null]);
 for(const series of [[[0,10,-1]],[[0,10,1],[8,11,2]],[[0,10,NaN]],[[0,10]],[[10,0,1]],[[1,1,8]]])
  assert.equal(intervalTotal(series,5),null);
});
test('Hong Kong input integrates two nested windows and leaves edited totals independent',()=>{
 const run=simulate('hk'),dry=simulate('hk',{rain:0}),later=simulate('hk',{shift:60});
 assert.equal(rainfall[1][2],42.9);
 assert.equal(measured('hk',52).accumulationMm,null);
 for(const [t,mm] of [[60,158.1],[120,201]]){
  assert.equal(measured('hk',t).accumulationMm,mm);
  assert(Math.abs(run[t].accumulation-mm)<1e-7);
  assert.equal(dry[t].accumulation,0);
 }
 assert.equal(later[60].rainIn,0);
 assert(Math.abs(later[120].accumulation-158.1)<1e-7);
 for(const f of run)assert(Math.abs(f.depth.reduce((s,v)=>s+70*v,0)+f.drained-f.rainIn)<1e-7);
});
test('York gauge forcing is one-way and later Foss values remain independent for validation',()=>{
 const run=simulate('york'),raised=simulate('york',{ouse:60});
 const ideal=simulate('york',{useGauges:false});
 assert.equal(ideal[0].foss,8.7);assert.equal(ideal[0].ouse,8.8);
 assert.equal(run[0].foss,8.859);assert.equal(run[0].ouse,8.897);
 assert.equal(measured('york',60).fossMAOD,9.257);
 assert.notEqual(run[60].foss,9.257);
 assert.equal(measured('york',61).ouseMAOD,null);
 for(const [t,v] of surveys.york.ouse.values){
  assert.equal(downstream(t),v);assert.equal(run[t].ouse,v);
  assert(Math.abs(raised[t].ouse-v-.6)<1e-8);
 }
 assert.equal(downstream(5),8.897+(8.914-8.897)/3);
 assert.throws(()=>downstream(121));assert.throws(()=>simulate('hk',{useGauges:1}));
});
test('terrain is local to the survey site and distinct from the illustrative streets',()=>{
 for(const site of [surveys.hk,surveys.york]){
  assert.equal(site.grid.length,48);
  assert(site.grid.every(row=>row.length===64&&row.every(Number.isFinite)));
  for(const {east,north} of site===surveys.hk?[{east:835989,north:818111}]:[site.foss,site.ouse]){
   assert(east>=site.west&&east<site.west+64*site.step);
   assert(north<=site.north&&north>site.north-48*site.step);
  }
 }
});
