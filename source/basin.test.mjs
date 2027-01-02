import test from 'node:test';
import assert from 'node:assert/strict';
import {transects as cells,closest as nearestCell} from './wts.mjs';
import {configs,localTime,reference,simulate} from './basin.mjs';

test('112 street probes across 16 sections and a midnight boundary',()=>{
 for(const p of cells)assert.equal(nearestCell(p.x,p.y),p.id);
 {
  const city='hk';
  const c=configs[city],samples=simulate(city),p=Object.freeze(reference(city));
  assert.deepEqual(samples,simulate(city,p));
  assert.equal(new Set(c.sites.map(i=>cells[i].col)).size,4);
  assert.equal(samples.length,121);
  assert(new Set(c.sites.map(i=>samples[c.focus].depth[i])).size>=3);
  for(const side of [2,3])for(const storage of [false,true]){
   const params=Object.fromEntries(c.controls.map(v=>[v[0],v[side]]));
   params.storage=storage;
   for(const f of simulate(city,params)){
    assert.equal(f.depth.length,112);
    assert(f.depth.every(h=>Number.isFinite(h)&&h>=0));
    assert(Number.isFinite(f.flow));
   }
  }
 }
 assert.deepEqual([0,59,60,120].map(t=>localTime('hk',t)),['23:00','23:59','00:00','01:00']);
});
test('Hong Kong shifts the hour without losing rainfall and balances each storage step',()=>{
 for(const shift of [0,30,60]){
  const frames=simulate('hk',{shift,useGauges:false});
  assert(Math.abs(frames.reduce((sum,f)=>sum+f.rain/60,0)-158.1)<1e-8);
  for(const f of frames){
   const held=f.depth.reduce((sum,h)=>sum+70*h,0);
   assert(Math.abs(held+f.drained-f.rainIn)<1e-7);
   assert(f.rates.every(q=>q>=0));
  }
  assert.equal(frames[shift].rainIn,0);
  assert.equal(frames[shift+61]?.rain??0,0);
 }
 assert(simulate('hk',{rain:0}).every(f=>!f.depth.some(Boolean)));
 const wet=simulate('hk',{drain:0}),clear=simulate('hk',{drain:150});
 assert(wet.at(-1).depth.every((v,i)=>v>clear.at(-1).depth[i]));
 assert(simulate('hk',{soak:50})[52].depth[8]<simulate('hk')[52].depth[8]);
});
test('foreign parameters, nonfinite inputs, coercion and off-step values cannot reach a city',()=>{
 for(const p of [{rain:251},{tide:5},{pumps:1},{drain:23},{soak:NaN},{shift:-10}])
  assert.throws(()=>simulate('hk',p),RangeError);
 assert.throws(()=>simulate('unknown'),RangeError);
});
