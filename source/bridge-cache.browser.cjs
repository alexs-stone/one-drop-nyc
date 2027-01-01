// Playwright routing disables HTTP caching. Exercise the runtime with two actual
// loopback origins instead. No model, production traffic, credentials or consent.
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(process.env.BRIDGE_ROOT||path.join(__dirname,'../dist'));
const {lab}=require('../deploy/prod-origins.json');
const delay=100;
const hits=[];
const servers=[];
function listen(handle){
 return new Promise(resolve=>{
  const server=http.createServer(handle);servers.push(server);
  server.listen(0,'127.0.0.1',()=>resolve('http://127.0.0.1:'+server.address().port));
 });
}
function asset(id,file){return fs.readFileSync(path.join(root,id,file),'utf8')}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--disable-background-networking']});
 try{
  const parent=await listen((req,res)=>{
   if(/^\/runtime\/[\w.-]+\.js$/.test(req.url)){
    res.setHeader('Content-Type','text/javascript');res.end(asset('lab',req.url));
   }else{res.setHeader('Content-Type','text/html');res.end('<!doctype html><body></body>')}
  });
  const bay=await listen((req,res)=>{
   const file=req.url.split('?')[0];
   if(!/^\/(?:bridge\/|runtime\/)?[\w-]+\.(?:html|js|json)$/.test(file)){
    res.writeHead(404);return res.end();
   }
   hits.push(file);
   const content=asset('bay',file).replaceAll(lab,parent);
   const digest=html=>require('node:crypto').createHash('sha256').update(html.match(/<script type="module">([\s\S]*?)<\/script>/)[1]).digest('base64');
   for(const block of asset('bay','_headers').replaceAll(lab,parent).trim().split('\n\n')){
    const [rule,...lines]=block.split('\n');
    if(rule===file||rule==='/*')for(const line of lines){
     const i=line.indexOf(':');
     let value=line.slice(i+1).trim();
     if(file.endsWith('.html')&&value.includes('sha256-')){
      // Verify the shipped hash before replacing the allowlisted host in this fixture.
      const original=digest(asset('bay',file));
      assert(value.includes('sha256-'+original));
      value=value.replace(original,digest(content));
     }
     res.setHeader(line.slice(0,i).trim(),value);
    }
   }
   res.setHeader('Content-Type',file.endsWith('html')?'text/html':file.endsWith('json')?'application/json':'text/javascript');
   setTimeout(()=>res.end(content),delay);
  });
  const results=[];
  for(let i=0;i<3;i++){
   hits.length=0;
   const p=await browser.newPage();
   await p.goto(parent);
   const spans=await p.evaluate(async origin=>{
    const {ActionBridgeClient}=await import('/runtime/action-transport.js');
    let client,receipts=0;
    addEventListener('message',e=>{
     if(e.origin===origin&&e.source===client.frame.contentWindow&&e.data?.type==='drop:archive'&&e.data.key==='bay'){
      receipts++;e.ports[0].postMessage(true);
     }
    });
    const spans=[];
    for(const type of ['catalog','execute','execute']){
     client=new ActionBridgeClient(origin+'/bridge/action-bridge.html','Test');
     const t=performance.now();
     try{
      await client.connect();
      const value=await client.request(type,type==='catalog'?{}:{name:'read_record',args:{},requestId:crypto.randomUUID(),slyData:{}});
      if(type==='catalog'?!value.some(d=>d.name==='read_record'):!value.ok)throw Error('Invalid '+type+' response');
      spans.push(Math.round(performance.now()-t));
     }finally{client.dispose()}
    }
    if(receipts!==2)throw Error('Expected two independent receipts');
    return spans;
   },bay);
   await p.close();
   assert.equal(hits.filter(f=>f==='/record.json').length,2);
   if(!process.env.BRIDGE_ROOT)for(const f of ['/bridge/action-bridge.html','/bridge/agent-manifest.json','/bridge/bridge-actions.js']){
    assert.equal(hits.filter(x=>x===f).length,f.endsWith('.html')?1:0,f+' unexpected bridge request count');
   }
   results.push({spans,hits:[...hits]});
  }
  console.log(JSON.stringify({delay,results},null,2));
 }finally{for(const server of servers)server.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
