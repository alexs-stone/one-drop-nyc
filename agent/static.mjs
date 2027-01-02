import {publishReader} from '../archive-kit/reader/build.mjs';
import {readFileSync,writeFileSync,cpSync,mkdirSync,readdirSync,existsSync,renameSync,rmSync,mkdtempSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const {buildSync}=createRequire(new URL('../source/package.json',import.meta.url))('esbuild');
import {environment} from './origins.mjs';
import {pages} from './pages.mjs';
import {startup} from './startup.mjs';
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const env=await environment(true),{origins,reader,sites}=env;
const stage=mkdtempSync('build/release-');
const read=p=>readFileSync(p,'utf8');
const code=['assistant.css','client.js','quick.mjs','progress.mjs','linkify.mjs','journal.mjs'];
// The two independent, short-lived frames need the same public executable
// files. Only their static shell, manifest and adapter may be reused briefly.
// The generated sources and the vendor tree stay unchanged.
const frameCache='private, max-age=60, must-revalidate';
function recordIntegrity(path){
 return 'sha256-'+createHash('sha256').update(readFileSync(path)).digest('base64');
}
// An archive exposes one public city file alongside discovery. The publisher
// pins the exact bytes in its own action code, never in the investigator.
function cityFile(out){
 const {key,name,cases}=JSON.parse(read(out+'record.json'));
 if(Object.keys(cases).length!==1)throw Error('Expected one historical case per archive.');
 return Buffer.from(JSON.stringify({key,name,cases})).toString('base64');
}
function packArchive(out,write){
 const page=read(out+'bridge/action-bridge.html');
 const tag='<script type="module" src="../runtime/action-bridge.js"></script>';
 const manifest=JSON.parse(read(out+'bridge/agent-manifest.json'));
 if(manifest.actions?.module!=='./bridge-actions.js'||manifest.actions.version!==1||
    manifest.actions.modules||manifest.actions.catalog)throw Error('Unexpected bridge module');
 const adapter=buildSync({define:{
  ONE_DROP_CASE_INTEGRITY:JSON.stringify('sha256-'+createHash('sha256').update(cityFile(out)).digest('base64')),
  ONE_DROP_RECORD_INTEGRITY:JSON.stringify(recordIntegrity(out+'record.json'))},entryPoints:[out+'bridge/bridge-actions.js'],bundle:true,format:'esm',
  target:'es2022',write:false,minify:true}).outputFiles[0].text;
 write('bridge/bridge-actions.js',adapter);
 // Resolve just the archive's own static manifest and adapter at build time.
 // Fail closed on SDK drift. Keep the official registry, caller check, scoped
 // URL validation and message protocol. No record or grant goes in this file.
 const dir='agent/vendor/runtime/';
 const source=read(dir+'action-transport.js');
 const load='await import(sameOriginAsset(scope.base, path))';
 const config='await fetch(`${base}/agent-manifest.json`)';
 if(source.split(load).length!==2||source.split(config).length!==2)throw Error('Unexpected SDK loader');
 const packed=source.replace(load,'embedded(sameOriginAsset(scope.base, path))')
  .replace(config,()=> 'Response.json('+JSON.stringify(manifest)+')');
 const contents=`import * as adapter from '${process.cwd()}/${out}bridge/bridge-actions.js';
 function embedded(url){
  if(url!==new URL('./bridge-actions.js',location.href).href)throw Error('Unexpected bridge path');
  return adapter;
 }
 ${packed}
 ${read(dir+'action-bridge.js').replace('import { serveActionBridge } from "./action-transport.js";','')}`;
 const runtime=buildSync({stdin:{contents,resolveDir:process.cwd()+'/'+dir},bundle:true,
  format:'esm',target:'es2022',write:false,minify:true}).outputFiles[0].text;
 if(page.split(tag).length!==2||/<\/script/i.test(runtime))throw Error('Unexpected bridge entry');
 write('bridge/action-bridge.html',page.replace(tag,()=>'<script type="module">'+runtime+'</script>'));
 return createHash('sha256').update(runtime).digest('base64');
}
// The archive publishes one public sample on its existing manifest response.
// Match both sides to their own build. A different release gets no preview.
function bulletin(id){
 if(!['street','bay'].includes(id))return;
 const {key,payload}=JSON.parse(read('build/https/'+id+'/record.json'));
 if(key!==id)throw Error('Mismatched public record');
 const [time,value]=payload.points.reduce((a,b)=>a[1]>=b[1]?a:b);
 return '20 Sep 2024 | '+(id==='street'?'Beach 84th':'Inwood')+' | '+time+' EDT | '+value+(id==='street'?' cm':' m NAVD88');
}
function headers(home,network,frameHash,preview,city,index){
 // Let browsers discover the active map and chat while the HTML is in flight.
 // Keep graphics low priority and district downloads conditional in the HTML.
 const hints=home?[...index.matchAll(/<link rel="modulepreload" href="(\/assets\/[\w-]+\.js)"( fetchpriority="high")?>/g)]
  .map(([,url,high])=>'<'+url+'>; rel=modulepreload'+(high?'; fetchpriority=high':'')).join(', '):'';
 const exposed=['X-One-Drop-Case',...(preview?['X-One-Drop-Sample']:[])];
 const cityHeaders=city?'\n  Access-Control-Expose-Headers: '+exposed.join(', ')+
  '\n  X-One-Drop-Case: '+city+(preview?'\n  X-One-Drop-Sample: '+preview:''):'';
 const discover=['cases.json','comparison.json','agent-manifest.json',network+'.network.json','links.json','agent-mcp.json','.well-known/*','bridge/agent-manifest.json','bridge/bridge-actions.js'];
 const rules=['/*\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff',
  ...discover.map(p=>'/'+p+'\n  Access-Control-Allow-Origin: *\n  Cache-Control: '+(!home&&p.startsWith('bridge/')?frameCache:'no-cache')+
   (p==='agent-manifest.json'?cityHeaders:'')),
  '/record.json\n  Cache-Control: no-store'+(home?'':'\n  Access-Control-Allow-Origin: '+reader),
  '/assets/*\n  Cache-Control: public, max-age=31536000, immutable',
  '/runtime/sandbox-worker.js\n  Content-Security-Policy: default-src \'none\'; script-src blob:; connect-src \'none\'; worker-src \'none\''];
 if(home)rules.push('/open/v1/*\n  Access-Control-Allow-Origin: *\n  Cache-Control: no-cache');
 const root="frame-ancestors 'none'; base-uri 'none'; object-src 'none'; frame-src "+(home?Object.values(sites).join(' '):"'none'");
 for(const p of ['/','/index','/index.html',...(home?['/Field-Atlas','/Field-Atlas.html','/trial','/trial.html']:[])])rules.push(p+'\n  Content-Security-Policy: '+root+
  (hints&&['/','/index','/index.html'].includes(p)?'\n  Link: '+hints:''));
 if(!home)for(const p of ['/embed','/embed.html'])rules.push(p+"\n  Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; frame-ancestors "+reader+"; base-uri 'none'; form-action 'none'");
 const scripts=home?"'self'":"'self' 'sha256-"+frameHash+"'";
 for(const p of ['/bridge/action-bridge','/bridge/action-bridge.html']){
  rules.push(p+"\n  Content-Security-Policy: default-src 'none'; script-src "+scripts+"; connect-src 'self'; frame-ancestors "+(home?"'none'":reader)+"; base-uri 'none'; form-action 'none'"+
   (home?'\n  Link: </runtime/action-bridge.js>; rel=modulepreload, </bridge/agent-manifest.json>; rel=preload; as=fetch; crossorigin=anonymous':
    '\n  Cache-Control: '+frameCache));
 }
 const all=rules.join('\n\n')+'\n';
 if(all.split('\n').some(l=>l.length>2000))throw Error('Header line too long');
 return all;
}
for(const [id,origin] of Object.entries(origins)){
 const home=id==='lab',root='build/https/'+id+'/',out=stage+'/'+id+'/';
 const write=(name,bytes)=>writeFileSync(out+name,bytes);
 mkdirSync(out+'assets',{recursive:true});
 const manifest=JSON.parse(read(root+'agent-manifest.json')),network=manifest.networks[0].name;
 if(Boolean(manifest.llm_router.publisher_funded)!==!process.argv.includes('--byok'))throw Error('Incorrect guest mode');
 for(const f of ['agent-manifest.json','agent-mcp.json','links.json',network+'.network.json','.well-known','bridge'])cpSync(root+f,out+f,{recursive:true});
 cpSync('agent/vendor/runtime',out+'runtime',{recursive:true});
 for(const f of code)if(home||f!=='quick.mjs')cpSync('agent/'+f,out+f);
 cpSync('source/claim-guard.mjs',out+'claim-guard.mjs');
 if(!home){
  buildSync({entryPoints:['agent/journal.mjs'],bundle:true,format:'esm',target:'es2022',outfile:out+'journal.mjs'});
  const client=read('agent/client.js');
  if(!client.includes('// Begin scene-only controls'))throw Error('Missing scene boundary');
  write('client.js',client.slice(0,client.indexOf('// Begin scene-only controls'))+
    client.slice(client.indexOf('async function mount()'),client.indexOf('  if(!scene)return;'))+
    client.slice(client.indexOf(' }catch(error){')));
 }
 // Preserve official source modules for inspection and alternate runners.
 for(const entry of ['index','action-bridge']){
  const discovery=home&&entry==='index';
  const config=discovery?{
   stdin:{contents:"export * from './agent/vendor/runtime/index.js';export {wireDiscovery} from './agent/discovery-entry.mjs';",resolveDir:process.cwd()},
   inject:['agent/discovery-entry.mjs'],
   define:{ONE_DROP_DISCOVERY_SITES:JSON.stringify(JSON.stringify(Object.entries(sites).map(([id,origin])=>{
    const network=JSON.parse(read('build/https/'+id+'/agent-manifest.json')).networks[0];
    if(network.hocon!=='./'+network.name+'.network.json'||!/^\w+$/.test(network.name))throw Error('Unexpected archive configuration');
    return {id,origin,name:network.name,preview:bulletin(id),integrity:recordIntegrity('build/https/'+id+'/record.json')};
   })))}
  }:{entryPoints:['agent/vendor/runtime/'+entry+'.js']};
  buildSync({...config,outfile:out+'runtime/'+entry+'.js',
   bundle:true,format:'esm',target:'es2022',minify:true,external:['./generated/agent-runner.bundle.js','./langchain-runner.mjs']});
 }
 if(home){
  for(const f of ['scenario.mjs','delta.mjs'])cpSync('source/'+f,out+f);
  cpSync('Field-Atlas.html',out+'Field-Atlas.html');
  publishReader(out);
  cpSync('trial/index.html',out+'trial.html');
 }else{
  for(const f of ['record.json','site-actions.js'])cpSync(root+f,out+f);
  write('cases.json',JSON.stringify(JSON.parse(read(root+'record.json')).cases));
  if(id==='street')for(const f of ['.well-known/one-drop.json','comparison.json'])cpSync('archive-kit/'+f,out+f);
  cpSync('agent/record.js',out+'record.js');
 }
 let {index,embed}=await pages(id,env,'build/https');
 if(embed){
  write('embed.html',embed);
  // Serve the official .html addresses without a second round trip for clean URLs.
  write('_redirects','/bridge/action-bridge.html /bridge/action-bridge 200\n/embed.html /embed 200\n');
  // Standalone archives show the real chat next to the evidence. No click is
  // needed while the runtime is still loading, and no message is sent on load.
  const layout=`<style>
    body{display:grid;grid-template-columns:minmax(0,740px) minmax(330px,408px);gap:clamp(24px,4vw,60px);align-items:start;max-width:1260px;margin:auto;padding:42px 3vw}
    main{width:100%;min-width:0;margin:0}
    #investigator{position:sticky;top:24px;right:auto;max-height:calc(100dvh - 48px);width:100%;box-shadow:0 8px 28px #1633290a}
    #askDrop[aria-expanded="true"]{display:none}
    @media(max-width:880px){body{display:block;padding:24px 5vw}#investigator{position:relative;top:0;max-height:none;margin-top:24px}#askDrop[aria-expanded="true"]{display:inline-block}#investigator .ask-title{position:relative}}
  </style>`;
  index=index.replace('</head>',layout+'</head>')
    .replace('aria-expanded="false">Ask AI</button>','aria-expanded="true">AI chat</button>')
    .replace('aria-label="One Drop assistant" hidden','aria-label="One Drop assistant"')
    .replace('</body>',`<script>
     document.getElementById('askDrop').addEventListener('click',e=>{
      if(!matchMedia('(max-width:880px)').matches)return;
      e.stopImmediatePropagation();
      const panel=document.getElementById('investigator');
      panel.hidden=false;
      e.currentTarget.setAttribute('aria-expanded','true');
      panel.scrollIntoView({block:'start'});
      document.getElementById('ns-input')?.focus({preventScroll:true});
     },true);
    </script></body>`);
 }
 if(!home){
  const initial=['client.js','journal.mjs','runtime/index.js','site-actions.js','record.js','claim-guard.mjs'];
  const links=initial.map(p=>'<link rel="modulepreload" href="/'+p+'">').join('');
  index=index.replace(/<meta charset=["']?utf-8["']?\s*\/?>/i,tag=>tag+links);
  if(!index.includes(links))throw Error('Missing archive preloads');
 }
 if(home){
  index=index.replace('</head>','<link rel="alternate" type="application/json" title="One Drop public tools" href="/open/v1/tools.json"></head>');
  // Start only the investigator's own public configuration during HTML parsing.
  // The runtime consumes each unmodified Response once, in its original order.
  const kickoff='<script>('+function earlyConfig(origin,files){
   if(location.origin!==origin)return;
   const jobs=new Map();
   for(const file of files){
    const url=origin+'/'+file;
    const task=fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
     ...(file==='links.json'?{cache:'no-store'}:{})});
    task.catch(()=>{});
    jobs.set(url,task);
   }
   window.dropBootFiles=jobs;
  }.toString()+')('+JSON.stringify(reader)+','+JSON.stringify(['agent-manifest.json',network+'.network.json','links.json'])+')</script>';
  index=index.replace('<meta charset="utf-8">',tag=>tag+kickoff);
  buildSync({stdin:{contents:read('agent/site-actions.js'),resolveDir:process.cwd()+'/source'},bundle:true,format:'esm',target:'es2022',outfile:out+'site-actions.js'});
  // These modules are used together. Keep the public source modules as well.
  buildSync({entryPoints:['agent/journal.mjs'],bundle:true,format:'esm',target:'es2022',outfile:out+'journal.mjs'});
  index=index.replace(/data:(image\/webp);base64,([a-zA-Z0-9+/=]+)/g,(_,kind,data)=>{
   const bytes=Buffer.from(data,'base64'),name='assets/'+createHash('sha256').update(bytes).digest('hex').slice(0,20)+'.'+kind.split('/')[1];
   write(name,bytes);return '/'+name;
  });
  index=await startup(index,out);
  if(readdirSync(out+'assets').length<7)throw Error('Missing startup assets');
 }
 write('index.html',index);
 write('404.html','<!doctype html><title>Not found</title><a href="/">One Drop</a>');
 write('_headers',headers(home,network,home?null:packArchive(out,write),bulletin(id),home?null:cityFile(out),index));
 if(home&&manifest.llm_router.publisher_funded)write('_routes.json',JSON.stringify({version:1,include:['/v1/chat/completions'],exclude:[]}));
 for(const name of readdirSync(out,{recursive:true,withFileTypes:true})){
  if(name.isSymbolicLink())throw Error('Symlink in release tree');
  if(!name.isFile()||/\.(webp|woff2)$/.test(name.name))continue;
  const body=read(name.parentPath+'/'+name.name);
  if(/AIza[\w-]{24,}|AQ\.[\w-]{24,}|\/Users\/|@reader@|:4973[1-5]\b/.test(body))throw Error('Unexpected content in '+name.name);
 }
 console.log(id,origin,Buffer.byteLength(index),'bytes');
}
if(existsSync('dist')){
 if(!existsSync('dist/.onedrop-generated'))throw Error('Refusing to replace unmanaged dist');
 rmSync('dist',{recursive:true});
}
writeFileSync(stage+'/.onedrop-generated','One Drop static output\n');
renameSync(stage,'dist');
