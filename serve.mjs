import {pages} from './agent/pages.mjs';
// Each archive is independently addressable. Serve only these published resources.
import http from 'node:http';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {reader,sites,origins} from './agent/origins.mjs';
const read=path=>readFile(new URL(path,import.meta.url),'utf8');
// Packaged offline copies ship the release tables without build caches.
const tables=existsSync(new URL('build/local-reader/open/v1/tools.json',import.meta.url))?'build/local-reader/':'dist/lab/';
const mime={html:'text/html',css:'text/css',json:'application/json',js:'text/javascript',mjs:'text/javascript',txt:'text/plain'};
const publicBundle=/^(?:agent-manifest|links|agent-mcp|[a-z_]+\.network|\.well-known\/nsdeploy(?:-agent)?)\.json$/;
const runtimePath=/^runtime\/(?:generated\/)?[a-zA-Z0-9_-]+(?:\.[a-z]+)*\.(?:m?js|txt)$/;
function asset(id,path){
 const root='sites/'+id+'/';
 if(publicBundle.test(path)||/^bridge\/(?:action-bridge\.html|agent-manifest\.json|bridge-actions\.js)$/.test(path))return root+path;
 if(runtimePath.test(path))return 'agent/vendor/'+path;
 if(['assistant.css','client.js','quick.mjs','progress.mjs','linkify.mjs','journal.mjs','guided.mjs','evidence.mjs','facts.mjs','intent.mjs','sensitivity.mjs','peak-pairs.mjs'].includes(path))return 'agent/'+path;
 if(path==='claim-guard.mjs'||path==='source/claim-guard.mjs')return 'source/claim-guard.mjs';
 if(id==='lab'){
  if(/^open\/v1\/(?:(?:tools|evidence|peaks|omissions|snapshot)|drainage\/\d{1,3})\.json$/.test(path))return tables+path;
  if(path==='site-actions.js')return 'agent/'+path;
  if(['scenario.mjs','delta.mjs','cell-report.mjs'].includes(path))return 'source/'+path;
  if(path==='Field-Atlas.html')return path;
  if(path==='trial'||path==='trial.html')return 'trial/index.html';
 }else{
  if(path==='site-actions.js'||path==='record.json')return root+path;
  if(path==='record.js')return 'agent/record.js';
 }
}
export async function serve(){
 const servers=[];
 function close(){for(const s of servers){s.close();s.closeAllConnections?.()}}
 async function listen(id){
  const origin=origins[id],addr=new URL(origin),home=id==='lab';
  const {index,embed}=await pages(id,{reader,sites});
  const full=home?index.replace('</head>','<meta name="local-gauge" content="http://127.0.0.1:49736"></head>'):index;
  const server=http.createServer(async(req,res)=>{
   const end=code=>{res.writeHead(code);res.end()};
   // Keep local permissions tied to one canonical loopback origin.
   if(home&&req.headers.host==='localhost:'+addr.port&&['GET','HEAD'].includes(req.method)&&['/','/index.html'].includes(req.url.split('?')[0])){
    res.writeHead(302,{Location:reader+'/', 'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
    return res.end();
   }
   if(req.headers.host!==addr.host||!['GET','HEAD','OPTIONS'].includes(req.method))return end(403);
   const path=req.url.split('?')[0].slice(1);
   const isEmbed=!home&&path==='embed.html';
   const isPage=path===''||path==='index.html'||isEmbed;
   const file=asset(id,path);
   if(!home&&path==='cases.json'){
    res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});
    return res.end(JSON.stringify(JSON.parse(await read('sites/'+id+'/record.json')).cases))
   }
   if(!isPage&&!file)return end(404);
   const cors=publicBundle.test(path)||path==='cases.json'||home&&path.startsWith('open/v1/');
   if(cors){
    res.setHeader('Access-Control-Allow-Origin','*');
    res.setHeader('Access-Control-Allow-Methods','GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers','Content-Type');
   }
   if(req.method==='OPTIONS')return end(cors?204:403);
   try{
    const data=isPage?(isEmbed?embed:full):await read(file);
    // Keys and cookies are never logged, stored, forwarded or used by this server.
    const policy=home&&path==="bridge/action-bridge.html"?"frame-ancestors *":home?"frame-ancestors 'none'; frame-src "+Object.values(sites).join(' '):'frame-ancestors '+reader;
    res.writeHead(200,{'content-type':(isPage||path==='trial'?mime.html:mime[path.split('.').at(-1)])+'; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','content-security-policy':policy+"; base-uri 'self'; object-src 'none'"});
    res.end(req.method==='HEAD'?undefined:data);
   }catch(err){end(err.code==='ENOENT'?404:503)}
  });
  await new Promise((ok,no)=>{server.once('error',no);server.listen(Number(addr.port),'127.0.0.1',ok)});
  servers.push(server);
 }
 try{
  for(const key of [...Object.keys(sites),'lab'])await listen(key);
  return {reader,sites,servers,close}
 }catch(err){close();throw err}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 let instance;
 try{instance=await serve()}catch(error){
  if(error.code!=='EADDRINUSE')throw error;
  const ready=await Promise.all(Object.entries(origins).map(async([id,origin])=>{
   try{
    const r=await fetch(origin+'/agent-manifest.json',{redirect:'error',signal:AbortSignal.timeout(800)});
    return r.ok&&JSON.stringify(await r.json())===JSON.stringify(JSON.parse(await read('sites/'+id+'/agent-manifest.json')))
   }catch{return false}
  }));
  if(ready.every(Boolean)){console.log('五站已在本机运行。打开 '+reader+'/');process.exit(0)}
  console.error('本机端口 '+error.port+' 正在使用，未启动新的五站服务。');process.exit(1);
 }
 console.log('One Drop  ·  双城五站调查\n\n在浏览器打开  '+reader+'/\n');
 for(const [key,origin] of Object.entries(sites))console.log(key.padEnd(12),origin+'/');
 console.log('\nAsk AI → Run 可本地试算。自由问答需自备模型。Network → Connect all 可直接比较档案。按 Ctrl+C 停止全部五站。');
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>instance.close());
}
