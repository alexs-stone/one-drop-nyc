import test from 'node:test';
import assert from 'node:assert/strict';
import {cells,configs,localTime,nearestCell,reference,simulate} from './basin.mjs';

test('two independent 28-cell basins with four distinct transects and local dates',()=>{
 for(const p of cells)assert.equal(nearestCell(p.x,p.y),p.id);
 for(const city of ['hk','york']){
  const c=configs[city],samples=simulate(city),p=Object.freeze(reference(city));
  assert.deepEqual(samples,simulate(city,p));
  assert.equal(new Set(c.sites.map(i=>cells[i].col)).size,4);
  assert.equal(samples.length,121);
  assert(new Set(c.sites.map(i=>samples[c.focus].depth[i])).size>=3);
  for(const side of [2,3])for(const open of [false,true]){
   const params=Object.fromEntries(c.controls.map(v=>[v[0],v[side]]));
   if(city==='york')params.open=open;
   for(const f of simulate(city,params)){
    assert.equal(f.depth.length,28);
    assert(f.depth.every(h=>Number.isFinite(h)&&h>=0));
    assert(Number.isFinite(f.flow));
   }
  }
 }
 assert.deepEqual([0,59,60,120].map(t=>localTime('hk',t)),['23:00','23:59','00:00','01:00']);
 assert.equal(localTime('york',45),'18:45');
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
test('York changes only after switching, obeys reservoir balance, and permits exchange in either direction',()=>{
 const open=simulate('york'),shut=simulate('york',{open:false});
 assert.deepEqual(open.slice(0,45),shut.slice(0,45));
 assert.equal(open[0].foss,8.859);assert.equal(open[0].ouse,8.897);
 assert.equal(open[44].pumps,8);assert.equal(open[45].pumps,0);
 assert.equal(open[45].foss,shut[45].foss);assert.equal(shut[45].gate,false);
 assert.equal(open[45].gate,true);assert.equal(shut[45].flow,0);
 assert(open.at(-1).foss<shut.at(-1).foss);
 assert(simulate('york',{ouse:60})[45].exchange<0);
 assert(simulate('york',{pumps:0})[44].foss>open[44].foss);
 for(let m=0;m<120;m++)assert(Math.abs((open[m+1].foss-open[m].foss)*240000-(42-open[m].flow)*60)<1e-7);
});
test('foreign parameters, nonfinite inputs, coercion and off-step values cannot reach a city',()=>{
 for(const p of [{rain:251},{tide:5},{pumps:1},{drain:23},{soak:NaN},{shift:-10}])
  assert.throws(()=>simulate('hk',p),RangeError);
 for(const p of [{inflow:Infinity},{pumps:9},{open:1},{open:'false'},{rain:0},{stop:46}])
  assert.throws(()=>simulate('york',p),RangeError);
});
