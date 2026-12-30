import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {solve} from './hydro.mjs';
const m=JSON.parse(readFileSync(new URL('./mesh.json',import.meta.url)));
const example={...m,rain:85,tide:25,drain:65,soak:15,shift:0,gate:true};
const mix=(t,x={})=>solve({...example,...x})[t];
const near=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<t,[a,b].join(' vs '));
test('District has 94 linked cells and exactly four street comparisons',()=>{
 assert.equal(m.nodes.length,94);assert.equal(m.sites.length,4);assert.equal(m.forcing.length,301);
 const reached=new Set([0]);for(let k=0;k<m.nodes.length;k++)for(let [a,b] of m.edges){
 if(reached.has(a)||reached.has(b)){reached.add(a);reached.add(b)}}
 assert.equal(reached.size,m.nodes.length);
 assert.equal(m.nodes.filter(n=>n.coast).length,4);
});
test('Joint extremes and ordinary runs conserve water in every minute and never produce negative depth',()=>{
 for(const rain of [0,120])for(const tide of [-80,80])for(const drain of [0,150])for(const gate of [true,false]){
 const frames=solve({...example,rain,tide,drain,gate});
 for(const f of frames){
 assert.ok(f.depth.every(v=>Number.isFinite(v)&&v>=0));
 near(f.volume,f.rainIn+f.seaIn-f.drained,1e-6);
 }
 }
});
test('No direct coastal inflow into disconnected cells. High tailwater only reduces gravity discharge',()=>{
 const opts={nodes:[{z:1,area:100,catchment:500,k:1,coast:false}],edges:[],forcing:[...Array(301)].map(()=>2)};
 near(solve(opts).at(-1).volume,0);
 const high=solve({...opts,rain:60}).at(-1),low=solve({...opts,rain:60,forcing:Array(301).fill(0)}).at(-1);
 near(high.drained,0);assert.ok(low.volume<high.volume);
 near(mix(300,{rain:0,gate:false}).volume,0);
});
test('Shifting the complete storm changes the peak time without adding rainfall',()=>{
 const expected=example.nodes.reduce((a,n)=>a+n.catchment*.085*.85,0);
 for(let shift of [-60,0,60]){const r=solve({...example,shift});near(r[120+shift].intensity,85);near(r[300].rainIn,expected)}
});
test('Effects of all controls, including the rainfall timing and tidal boundary, are observable',()=>{
 const base=mix(144);
 assert.equal(new Set(m.sites.map(i=>base.depth[i].toFixed(3))).size,4);
 for(const x of [{rain:0},{shift:60},{tide:-40},{drain:0},{gate:false},{soak:90}]){
 const other=mix(144,x);assert.ok(m.sites.some(i=>Math.abs(base.depth[i]-other.depth[i])>.005),JSON.stringify(x));
 }
});
test('Vertical datum translation changes no computed depth',()=>{
 const after=mix(235,{nodes:m.nodes.map(n=>({...n,z:n.z+16})),forcing:m.forcing.map(n=>n+16)});
 const before=mix(235);before.depth.forEach((h,i)=>near(h,after.depth[i]));
});
test('Representative readings match across repeated runs and default controls',()=>{
 const prior=JSON.stringify(m);assert.deepEqual(mix(144),mix(144));assert.equal(JSON.stringify(m),prior);
 for(const [minute,params] of [[0,{}],[144,{}],[144,{rain:0}],[144,{shift:60}],[144,{drain:0}],[144,{tide:-40}],[220,{tide:70,rain:120}]]){
 let f=mix(minute,params);console.log('minute',minute,params,'cm',m.sites.map(i=>(100*f.depth[i]).toFixed(1)))
 }
});
