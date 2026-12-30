// Uses Wrangler's compiled outputs with an ephemeral local SQLite object. Outbound fetches are intercepted.
const {Miniflare}=require('miniflare'),assert=require('node:assert/strict'),fs=require('node:fs');
const origins=require('./prod-origins.json');
const [pages,worker]=process.argv.slice(2);
if(!worker)throw Error('Pass compiled Pages and Worker modules.');
let sent=0;
const common={modules:true,compatibilityDate:'2026-06-01'};
const mf=new Miniflare({host:'127.0.0.1',workers:[
 {...common,name:'lab',script:fs.readFileSync(pages,'utf8'),serviceBindings:{GUEST:'guest'},outboundService:()=>new Response('offline',{status:403})},
 {...common,name:'guest',script:fs.readFileSync(worker,'utf8'),bindings:{GUEST_QUOTA:'limited',GEMINI_API_KEY:'local-fixture'},
  durableObjects:{BUDGET:{className:'GuestBudget',useSQLite:true}},outboundService:async request=>{
   assert.equal(request.url,'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
   assert.equal(request.headers.get('authorization'),'Bearer local-fixture');
   const body=await request.json();
   assert.equal(body.reasoning_effort,'low');assert.equal(body.max_tokens,4096);
   sent++;
   return new Response('data: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
  }}
]});
const payload=JSON.stringify({model:'models/gemini-3.8-flash',stream:true,messages:[
 {role:'system',content:'You guide One Drop’s New York flood investigation.'},{role:'user',content:'Check this case.'}]});
async function attempt(origin,headers={},method='POST'){
 const r=await mf.dispatchFetch(origins.lab+'/v1/chat/completions',{method,headers:{'CF-Connecting-IP':'192.0.2.12','content-type':'application/json',origin,...headers},body:method==='POST'?payload:undefined});
 const text=await r.text();
 assert(!text.includes('local-fixture'));
 if(r.status===200){assert.equal(r.headers.get('access-control-allow-origin'),origin);assert.equal(text,'data: [DONE]\n\n')}
 return r.status;
}
(async()=>{try{
 assert.equal(await attempt('https://unrelated.example'),403);
 assert.equal(await attempt(origins.lab,{authorization:'Bearer local-test'}),400);
 assert.equal(await attempt(origins.rain,{},'OPTIONS'),204);
 assert.equal(sent,0);
 const results=[];
 for(let i=0;i<11;i++)results.push(...await Promise.all(Array.from({length:4},(_,k)=>attempt(Object.values(origins)[(i*4+k)%5]))));
 assert.equal(results.filter(status=>status===200).length,40);
 assert.equal(results.filter(status=>status===429).length,4);
 assert.equal(results[40],429);
 assert.equal(sent,40);
 console.log('PASS local Pages → private Worker → SQLite quota → isolated mock. Five origins, 40 allowed, 4 throttled, foreign origin and visitor credential rejected.');
}finally{await mf.dispose()}})().catch(e=>{console.error(e);process.exitCode=1});
