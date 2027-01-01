import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import agent from './pages.mjs';
export function serveAgent(){
 const base='http://127.0.0.1:49736';
 return createServer(async(req,res)=>{
  try{
   if(req.headers.host!==new URL(base).host||!req.url.startsWith('/')||req.url.startsWith('//'))throw Error();
   const request=new Request(base+req.url,{method:req.method,headers:req.headers,
    ...(req.method==='POST'?{body:req,duplex:'half'}:{})});
   const r=await agent.fetch(request);
   res.writeHead(r.status,Object.fromEntries(r.headers));
   res.end(Buffer.from(await r.arrayBuffer()));
  }catch{res.writeHead(400);res.end()}
 }).listen(49736,'127.0.0.1');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
 serveAgent().on('listening',()=>console.log('Example agent · http://127.0.0.1:49736'));
