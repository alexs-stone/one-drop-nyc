import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readRecord,registerRecord} from '../agent/record.js';
import {parseQuick} from '../agent/quick.mjs';
import {edit,comparison} from './scenario.mjs';
import {solve} from './hydro.mjs';
import {summarize} from './delta.mjs';
import {origins,sites,reader} from '../agent/origins.mjs';
const read=file=>JSON.parse(readFileSync(new URL(file,import.meta.url)));
const record=id=>read('../sites/'+id+'/record.json');
const mesh=read('mesh.json');
const base={rain:85,tide:25,drain:65,soak:15,shift:0,gate:true};
const old={minute:144,mode:'life',cell:mesh.sites[0],params:{...base}};
const change=args=>edit(args,old,base,mesh.sites);

test('Chinese and English local commands agree',()=>{
 const args={time:'10:54',shift:60,site:'86th',view:'slice'};
 for(const text of ['10:54 雨峰推迟60分钟 86街 剖面','10:54 shift +60 86th cutaway'])assert.deepEqual(parseQuick(text),{ok:true,args});
 assert.equal(parseQuick('10:54 雨峰提前30分钟').args.shift,-30);
 assert.deepEqual(parseQuick('11:00 tide -10 rain 0 district').args,{time:'11:00',tide:-10,rain:0,view:'district'});
 assert.equal(parseQuick('10:54 84街 生活 雨强85 排水65%').args.drain,65);
});
test('unknown text, mixed units, negation and conflicting choices do not act',()=>{
 for(const text of ['','不要 10:54','11:66','10:59 10:54','rain 4','rain 85%','排水-5','雨峰推迟61分钟','13:31','tide 100','86th 84th','10:00 and then publish','tide 5 minutes','12:00 street life'])assert.equal(parseQuick(text).ok,false,text);
});
test('writes validate every field before commit and keep omitted fields',()=>{
 const before=structuredClone(old);
 for(const args of [null,{},[],{site:0},{time:'8:35'},{time:'08:29'},{view:'slice',time:'13:31'},{view:'x'},{gate:1},{rain:NaN},{rain:125},{soak:95},{shift:11},{rain:'85'},{tide:Infinity},{drain:155},{time:'10:00',submit:true},JSON.parse('{"__proto__":3}')])assert.equal(change(args).ok,false);
 const x=change({time:'13:30',view:'stack',site:'85th',drain:0,gate:false}).next;
 assert.equal(x.minute,300);assert.equal(x.cell,mesh.sites[1]);assert.equal(x.params.rain,85);assert.equal(change({time:'08:30'}).next.minute,0);
 assert.equal(edit({reference:true},x,base,mesh.sites).next.params.gate,true);
 assert.deepEqual(old,before);
});
test('deltas are computed from displayed values, preserve ties and reject holes',()=>{
 const a=summarize([.313,.115],[.013,.415],['A','B']);
 assert.deepEqual(a.largest,['A','B']);assert.equal(a.rows[0].deltaCm,-30);
 assert.deepEqual(summarize([0],[0],['A']).largest,[]);
 for(const b of [[NaN],[-2],[],Array(1),['0.3'],[Infinity]])assert.throws(()=>summarize([.2],b,['A']));
});
test('10:54 matched-time calculation uses all four model cells',()=>{
 const at=p=>solve({...mesh,...base,...p});
 const c=comparison(mesh.sites,['84','85','86','Channel'],at(),at({shift:60}),144);
 assert.deepEqual(c.rows.map(r=>r.beforeCm),[33.6,35.4,37,12.7]);
 assert.deepEqual(c.rows.map(r=>r.afterCm),[4.8,17.3,1.3,1.2]);
 assert.deepEqual(c.largest,['86']);
});
test('point samples are never interpolated or called observations on other streets',()=>{
 const s=readRecord(record('street'),{time:'10:54'});
 assert.deepEqual(s.nearest,{at:'10:59:12',value:52.1});
 assert.equal(s.separationSeconds,312);assert(!s.exact);assert.equal(s.samples,52);
 assert.deepEqual(s.peak,{at:'10:28:44',value:56.01});
 const b=readRecord(record('bay'),{time:'10:30'});
 assert(b.exact);assert.equal(b.samples,51);assert.match(b.unit,/NAVD88/);assert.equal(b.peak.at,'10:30:00');
 for(const time of ['08:29','10:60',1234,'13:31'])assert.equal(readRecord(record('street'),{time}).ok,false);
});
test('non-time-series archives never acquire point observations',()=>{
 const rain=readRecord(record('rain'),{time:'10:54'}),drain=readRecord(record('drain'),{time:'10:54'});
 assert.equal(rain.flag,'T');assert.equal(drain.networkVerified,false);assert.equal(drain.ids.length,10);
 assert(!('nearest' in rain));assert(!('nearest' in drain));
});
test('only the investigation can change its scene, peers can only share records',()=>{
 assert.equal(new Set(Object.values(origins)).size,5);
 for(const id of Object.keys(origins)){
  const root='../sites/'+id+'/',m=read(root+'agent-manifest.json'),b=read(root+'bridge/agent-manifest.json');
  assert.equal(m.llm_router.mock,false);assert.equal(m.deployment.direct_byok,true);assert.equal(m.peer_policy.mode,'closed');
  if(id==='lab'){assert.equal(b.actions.module,undefined);assert.deepEqual(m.allowed_peers,Object.values(sites));continue}
  assert.deepEqual(m.actions.agentTools,['read_record']);assert.equal(b.actions.module,'./bridge-actions.js');
  assert.notEqual(new URL(origins[id]).hostname,new URL(reader).hostname);
  assert.deepEqual(m.allowed_peers,[]);
 }
});

test('the five default routes use Google and publish no credential',()=>{
 for(const id of Object.keys(origins)){
  const root='../sites/'+id+'/',m=read(root+'agent-manifest.json');
  const google='https://generativelanguage.googleapis.com/v1beta/openai';
  assert.deepEqual(m.llm_router,{base_url:google,byok_router:google,mock:false});
  const spec=read(root+m.networks[0].hocon.slice(2));
  assert.equal(spec.llm_config.model_name,'models/gemini-3.8-flash');
  assert(!/AIza|Bearer |api_key|AQ\./.test(JSON.stringify([m,spec])));
 }
});

test('the comparison uses the same street sensor, the gauge morning window and a separate daily total',()=>{
 const storm=read('map-input/storm-20230929.json');
 for(const id of ['street','bay','rain']){
  const archive=record(id),single=readRecord(archive),both=readRecord(archive,{compare:true});
  assert.equal(single.comparison,undefined);
  assert.equal(both.comparison.date,'2023-09-29 EDT');assert.equal(both.comparison.url,storm[id].url);
  if(id==='rain'){assert.equal(both.comparison.mm,204.5);assert.equal(both.flag,'T');continue}
  const points=storm[id].points;
  assert.equal(points.length,id==='street'?170:60);
  const high=points.reduce((a,b)=>a[1]>=b[1]?a:b);
  assert.deepEqual(high,id==='street'?['08:55:25',42.29]:['08:42:00',1.5027]);
  assert.deepEqual([both.comparison.at,both.comparison.value],high);
 }
 assert.equal(readRecord(record('drain'),{compare:true}).ok,false);
 assert.equal(readRecord(record('bay'),{compare:'true'}).ok,false);
});
test('an archive-only investigation has all four citation roots without needing the scene',()=>{
 const n=read('../sites/lab/investigation.network.json');
 const prompt=JSON.stringify(n);
 // The guest gateway recognizes the investigator by this role sentence.
 assert.match(prompt,/You guide three historical flood investigations\./);
 assert.match(prompt,/Never combine partners and website actions/);
 assert(!prompt.includes('link from website_read_scene'));
 for(const url of Object.values(sites))assert(prompt.includes(']('+url+'/)'));
});

test('registerRecord returns a structured error instead of throwing on malformed archive JSON',async()=>{
 const prior=globalThis.fetch;
 let registered;
 registerRecord({register(def){registered=def}});
 globalThis.fetch=async()=>new Response('{not-json',{status:200,headers:{'content-type':'application/json'}});
 try{
  const res=await registered.execute({});
  assert.deepEqual(res,{ok:false,reason:'Record unreadable.'});
 }finally{globalThis.fetch=prior}
});
