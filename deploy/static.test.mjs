import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {HOURLY_LIMIT,DAILY_LIMIT} from './gateway/budget.mjs';
import {environment} from '../agent/origins.mjs';
const {reader,sites,origins}=await environment(true);
const read=(id,file)=>readFileSync(new URL('../dist/'+id+'/'+file,import.meta.url),'utf8');
for(const id of Object.keys(origins))test('HTTPS tree · '+id,()=>{
 const home=id==='lab',json=f=>JSON.parse(read(id,f)),manifest=json('agent-manifest.json');
 const head=read(id,'_headers'),entry=read(id,'index.html'),network=manifest.networks[0].name;
 assert(entry.includes('id="askDrop"')&&entry.includes(home?'id="chatScript"':'/client.js'));
 assert(!entry.includes('localhost:497'));assert(!entry.includes('file:///'));
 assert.equal(manifest.llm_router.publisher_funded,true);
 assert(read(id,'client.js').includes('Trial caps lifted for judging'));
 assert.equal(manifest.llm_router.base_url,reader+'/v1');
 assert.equal(manifest.llm_router.byok_router,'https://generativelanguage.googleapis.com/v1beta/openai');
 assert.equal(manifest.peer_policy.mode,'closed');
 assert.deepEqual(manifest.allowed_peers,home?Object.values(sites):[]);
 assert.equal(json(network+'.network.json').llm_config.model_name,'models/gemini-3.8-flash');
 for(const file of ['links.json','agent-mcp.json','agent-manifest.json','.well-known/*',network+'.network.json'])assert(head.includes('/'+file+'\n  Access-Control-Allow-Origin: *'));
 assert(!head.includes('/record.json\n  Access-Control-Allow-Origin: *'));
 assert(head.includes("worker-src 'none'"));assert(head.includes('Referrer-Policy: no-referrer'));
 for(const path of ['/bridge/action-bridge','/bridge/action-bridge.html']){
  const rule=head.split('\n\n').find(s=>s.startsWith(path+'\n'));
  if(home)assert(rule.includes('</bridge/agent-manifest.json>; rel=preload; as=fetch; crossorigin=anonymous'));
  if(!home){
   const html=read(id,'bridge/action-bridge.html');
   const scripts=[...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)];
   assert.equal(scripts.length,1);
   const runtime=scripts[0][1];
   assert(!rule.includes('rel=preload')&&!rule.includes('rel=modulepreload'));
   assert(runtime.includes('nsdeploy-actions-v1')&&runtime.includes(JSON.stringify(reader)));
   assert(runtime.includes('/record.json')&&runtime.includes('no-store'));
   assert(!runtime.includes(JSON.stringify(json('record.json').payload)));
   assert(!/CB\d{6}|10:28:44|1\.57886|204\.5/.test(runtime));
   assert(rule.includes("'sha256-"+createHash('sha256').update(runtime).digest('base64')+"'"));
   assert(!rule.includes('unsafe-inline'));
   assert(rule.includes('private, max-age=60, must-revalidate'));
   assert(head.includes('/record.json\n  Cache-Control: no-store'));
   assert(!read(id,'bridge/bridge-actions.js').includes('../record.js'));
   assert(read(id,'bridge/bridge-actions.js').includes('/record.json'));
  }
  assert(rule.includes('frame-ancestors '+(home?"'none'":reader)+';'));
  for(const [,asset] of rule.matchAll(/<\/(.*?)>; rel=modulepreload/g))assert(read(id,asset).length);
 }
 if(home){
  assert(!/data:(font\/woff2|image\/webp);base64/.test(entry));
  // The old city stills were replaced by live scene geometry.
  const media=[...entry.matchAll(/assets\/[a-z0-9]{20}\.(woff2|webp)/g)];
  assert.deepEqual(media.map(m=>m[1]).sort(),['webp','webp']);
  const [,fonts]=entry.match(/<link rel="stylesheet" href="\/(assets\/[a-f0-9]{20}\.css)" media="print" fetchpriority="low" onload="this.onload=null;this.media='all'">/);
  const sheet=read(id,fonts);
  const faces=[...sheet.matchAll(/data:font\/woff2;base64,([\w+/=]+)/g)];
  assert.equal(faces.length,5);
  for(const [,face] of faces)assert.equal(Buffer.from(face,'base64').subarray(0,4).toString(),'wOF2');
  for(const [asset] of media)assert(read(id,asset).length,asset);
  assert.deepEqual(json('_routes.json').include,['/v1/chat/completions']);
 }else{
  const compact=head.match(/\n  X-One-Drop-Case: (\S+)\n/)[1];
  const {key,name,cases}=json('record.json');
  assert.deepEqual(JSON.parse(Buffer.from(compact,'base64').toString('utf8')),{key,name,cases});
  assert(compact.length<=1800);
  assert(read(id,'bridge/action-bridge.html').includes('sha256-'+createHash('sha256').update(compact).digest('base64')));
  const embed=read(id,'embed.html');
  assert.match(entry,/<section id="investigator" aria-label="One Drop assistant">/);
  assert.match(entry,/id="askDrop"[^>]*>AI chat<\/button>/);
  assert.equal(read(id,'_redirects'),'/bridge/action-bridge.html /bridge/action-bridge 200\n/embed.html /embed 200\n');
  assert( embed.includes("e.origin!=='"+reader+"'")&&!embed.includes('/client.js'));
  assert(read(id,'bridge/bridge-actions.js').includes(JSON.stringify(reader)));
  assert(head.includes('/embed\n')&&head.includes('/embed.html\n'));
 }
 for(const p of readdirSync(new URL('../dist/'+id,import.meta.url),{recursive:true})){
  assert(!/\.env|\.hocon|conformance|deploy\/|\.wrangler|node_modules|source\/|\.zip$/.test(p),p);
 }
});
for(const id of Object.keys(origins))test('First load · same-origin module preloads · '+id,()=>{
 const entry=read(id,'index.html'),links=[...entry.matchAll(/<link rel="modulepreload" href="([^"]+)"(?: fetchpriority="(?:high|low)")?>/g)].map(m=>m[1]);
 assert.equal(links.length,new Set(links).size);
 assert(links.length<=6);
 assert(!/booking codes|what it costs/i.test(read(id,JSON.parse(read(id,'agent-manifest.json')).networks[0].name+'.network.json')));
 if(id!=='lab')assert(!read(id,'client.js').includes('jointQuestion'));
 if(id==='lab'){
  const [,hk,graphics,scene]=entry.match(/<script id="sceneScript" type="module" fetchpriority="high" data-hk="(\/assets\/[0-9a-f]{20}\.js)" data-graphics="(\/assets\/part-[A-Z0-9]{8}\.js)" src="(\/assets\/model-[A-Z0-9]{8}\.js)">/);
  const [,chat]=entry.match(/<script id="chatScript" type="module" src="(\/assets\/[0-9a-f]{20}\.js)">/);
  assert(entry.indexOf('id="sceneScript"')<entry.indexOf('id="chatScript"'));
  assert.equal(links[0],scene);
  assert.equal(links.length,5);
  assert(!links.includes(hk));
  assert(read(id,scene.slice(1)).includes('import("'+hk+'")'));
  assert(read(id,hk.slice(1)).length>200000);
  for(const page of ['/','/index','/index.html']){
   const rule=read(id,'_headers').split('\n\n').find(r=>r.startsWith(page+'\n'));
   assert.deepEqual([...rule.matchAll(/<([^>]+)>; rel=modulepreload/g)].map(m=>m[1]),links.slice(0,3));
  }
  assert.deepEqual(links.slice(-3),[chat,'/site-actions.js',graphics]);
  assert(entry.includes('<link rel="modulepreload" href="'+graphics+'" fetchpriority="low">'));
  assert(read(id,scene.slice(1)).includes('import(".'+graphics.slice('/assets'.length)+'")'));
  let size=0;
  for(const path of links.slice(0,-3)){
   assert.match(path,/^\/assets\/(model|part)-[A-Z0-9]{8}\.js$/);
   size+=Buffer.byteLength(read(id,path.slice(1)));
  }
  assert(size<180000 && size<Buffer.byteLength(read(id,graphics.slice(1))));
  const module=read(id,chat.slice(1));
  assert(module.includes('import("/site-actions.js")')&&module.includes('import("/runtime/generated/agent-runner.bundle.js")'));
  assert.doesNotMatch(module,/import\.meta|import\("\.\//);
  for(const file of readdirSync(new URL('../dist/lab/assets/',import.meta.url))){
   const bytes=readFileSync(new URL('../dist/lab/assets/'+file,import.meta.url));
   if(/^(model|part)-[A-Z0-9]{8}\.js$/.test(file))continue;
   assert.equal(file.split('.')[0],createHash('sha256').update(bytes).digest('hex').slice(0,20));
  }
  assert(read(id,'_headers').includes('/assets/*\n  Cache-Control: public, max-age=31536000, immutable'));
  return;
 }
 for(const p of ['/client.js','/runtime/index.js','/journal.mjs'])assert(links.includes(p),p);
 for(const p of links){
  assert.match(p,/^\/(?:runtime\/(?:generated\/)?)?[a-z0-9-]+(?:\.gen)?\.m?js$/);
  assert(!p.includes('sandbox-worker')&&!p.includes('agent-runner.bundle'));
  assert(read(id,p.slice(1)).length);
 }
 if(id!=='lab')assert.doesNotMatch(read(id,'embed.html'),/modulepreload|\/client\.js/);
});

test('The first clue can paint without a chat stylesheet request',()=>{
 const entry=read('lab','index.html'),css=read('lab','assistant.css');
 assert(css.trim().length>0);
 assert(entry.includes('<style>'+css+'</style>'));
 assert(!entry.includes('href="/assistant.css"'));
 for(const id of Object.keys(sites))assert(read(id,'index.html').includes('href="/assistant.css"'));
});
