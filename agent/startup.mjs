import {prepareDraft} from './early-draft.mjs';
import {experimentFormat} from '../source/experiment-format.mjs';
import {webScene} from './web-scene.mjs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {readFileSync,realpathSync,writeFileSync} from 'node:fs';
const {build}=createRequire(new URL('../source/package.json',import.meta.url))('esbuild');

// The runtime imports the action module by its public manifest URL. The UI
// must bind cell reports to that exact instance, never a bundled second copy.
async function client(out){
 // Match esbuild's canonical importer paths even in a symlinked staging directory.
 out=realpathSync(out);
 const paths=new Map([
  [resolve(out,'client.js'),new Map([['./site-actions.js','/site-actions.js'],['./record.js','/record.js']])],
  [resolve(out,'runtime/index.js'),new Map([
   ['./generated/agent-runner.bundle.js','/runtime/generated/agent-runner.bundle.js'],
   ['./langchain-runner.mjs','/runtime/langchain-runner.mjs']
  ])]
 ]);
 const {outputFiles}=await build({
  // A failed scene must never make the host take the archive-only path.
  // The module's load event can precede completion of top-level await.
  stdin:{contents:`
   const script=document.getElementById('chatScript');
   if(window.dropScene){
    try{await import('./client.js')}
    catch(error){script.dispatchEvent(new Event('error'));throw error}
    script.dispatchEvent(new Event('client-ready'));
   }else script.dispatchEvent(new Event('error'));
  `,resolveDir:out},
  format:'esm',target:'es2022',bundle:true,minify:true,
  write:false,legalComments:'inline',
  plugins:[{name:'public-module-urls',setup(builder){
   builder.onResolve({filter:/^\.\//},({importer,path})=>{
    const url=paths.get(importer)?.get(path);
    if(url)return {path:url,external:true};
   });
  }}]
 });
 if(outputFiles.length!==1)throw Error('Expected a single client module');
 return outputFiles[0].contents;
}

function loading(){
 const hint=document.getElementById('loadingScene'),chat=document.getElementById('chatScript');
 const retry=document.getElementById('retryChat'),note=document.getElementById('draftState');
 let attempt=0;
 function unavailable(){
  note.textContent='The assistant could not load. Your draft is still here.';
  retry.hidden=false;
 }
 chat.onerror=unavailable;
 retry.onclick=()=>{
  retry.hidden=true;
  note.textContent='Reconnecting… Your draft stays on this page.';
  import(chat.src+'?retry='+(++attempt)).catch(unavailable);
 };
 function checkScene(){
  if(window.dropScene){hint.hidden=true;return}
  hint.textContent='The map could not load. Copy any draft before reloading. ';
  const reload=document.createElement('button');
  reload.textContent='Reload';
  reload.onclick=()=>location.reload();
  hint.append(reload);
  retry.hidden=true;
 }
 document.addEventListener('DOMContentLoaded',checkScene,{once:true});
}

export async function startup(index,out){
 const asset=(bytes,ext='js')=>{
  const name='assets/'+createHash('sha256').update(bytes).digest('hex').slice(0,20)+'.'+ext;
  writeFileSync(out+name,bytes);
  return '/'+name;
 };
 // Move the five embedded faces out of the HTML as one low-priority
 // stylesheet. Its load never gates parsing, classic defer or module startup.
 const faces=[];
 index=index.replace(/@font-face\{[^}]*data:font\/woff2;base64,[^}]*\}/g,rule=>{faces.push(rule);return ''});
 if(faces.length!==5)throw Error('Expected five local font faces');
 const fonts=asset(faces.join('\n'),'css');
 const chat=asset(await client(out));
 const {inline,graphics,hk}=await webScene(asset);
 const scene='<script id="sceneScript" type="module" data-hk="'+hk+'" data-graphics="'+graphics+'">'+inline+
  '\n;document.getElementById("loadingScene").hidden=true;</script>';
 index=index.replace(/(<script>window\.PLATES=\[.*?\];)\s*([\s\S]+?)<\/script>/,(_,prefix)=>prefix+'</script>');
 if(!index.includes('window.PLATES=')||!index.includes('<script type="module" src="/client.js"></script>'))throw Error('Missing startup script');
 const links='<link rel="modulepreload" href="'+chat+'" fetchpriority="high"><link rel="modulepreload" href="/site-actions.js">';
 const composer='<section id="earlyComposer" aria-label="Local draft">'+
  '<label for="earlyDraft">Your question <span id="draftCity"></span></label>'+
  '<div><input type="text" id="earlyDraft" placeholder="Ask a question…" autocomplete="off" spellcheck="false" aria-describedby="draftState"><button type="button" disabled>Send</button></div>'+
  '<p id="draftState" role="status">Connecting… You can write now. Nothing is sent automatically.</p>'+
  '<button type="button" id="retryChat" hidden>Retry AI</button></section>';
 // Only an explicit experiment link needs the second city's data at startup.
 const replay='<script>('+function preloadExperiment(url,format){
  if(!format.test(location.hash))return;
  const link=document.createElement('link');
  link.rel='modulepreload';link.href=url;link.fetchPriority='high';
  document.head.append(link);
 }.toString()+')('+JSON.stringify(hk)+','+experimentFormat+')</script>';
 const style='<link rel="stylesheet" href="'+fonts+'" media="print" fetchpriority="low" onload="this.onload=null;this.media=\'all\'">';
 return index.replace('<meta charset="utf-8">',tag=>tag+links+replay)
  .replace('</head>',()=>'<link rel="modulepreload" href="'+graphics+'" fetchpriority="low">'+style+'<style>'+readFileSync('agent/map-startup.css','utf8')+'</style></head>')
  .replace('<section id="view">',tag=>tag+'<div id="loadingScene" role="status">Loading the street map…</div>')
  .replace('</head>','<style>#loadingScene{position:absolute;inset:48% 0 auto;text-align:center;color:var(--sea);z-index:5;font:16px Georgia,serif}#loadingScene button{text-decoration:underline}</style></head>')
  .replace('<div id="sceneTools">',tag=>composer+tag)
  .replace('<script type="module" src="/client.js"></script>',()=>
   '<script>('+prepareDraft.toString()+')()</script>'+scene+
   '<script id="chatScript" type="module" src="'+chat+'"></script><script>('+loading.toString()+')()</script>');
}
