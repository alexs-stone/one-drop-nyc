// Stateless A2A 0.3 JSON-RPC subset. There is no LLM, outbound call or chat log.
const headers={'access-control-allow-origin':'*','access-control-allow-headers':'Content-Type',
 'access-control-allow-methods':'GET, POST, OPTIONS','cache-control':'no-store'};
const json=(v,status=200)=>Response.json(v,{status,headers});
const skill='floodnet_peak',sensor='Q-beach-84-st-0me680';
const times=/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;
const keys=(v,list)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===list;
export function selectPeak(rows){
 if(!Array.isArray(rows)||!rows.length)throw Error('No readings');
 const seen=new Set();
 let best;
 for(const p of rows){
  if(!keys(p,'at|cm')||typeof p.at!=='string'||!times.test(p.at)||seen.has(p.at)||
     !Number.isFinite(p.cm)||p.cm<0||p.cm>1000)throw Error('Invalid sample');
  seen.add(p.at);
  if(!best||p.cm>best.cm||p.cm===best.cm&&p.at<best.at)best=p;
 }
 return {peak:best.cm,at:best.at};
}
export async function handle(request,series,{station,synthetic=true}={}){
 const siteSkill='street_depth_peak_utc',skills=[],extensions=[];
 if(series){
  skills.push({id:skill,name:'Sampled maximum',description:'Maximum of the supplied EDT readings for Beach 84th.',tags:['water']});
 }
 if(station){
  skills.push({id:siteSkill,name:'Station maximum',description:'Maximum street depth for one UTC day.',tags:['water']});
  extensions.push({uri:'urn:one-drop:street-depth:1',required:false,params:{sensor:station.sensor,date:station.date}});
 }
 if(skills.length)extensions.push({uri:'urn:one-drop:sample-window:1',required:false});
 const {origin,pathname}=new URL(request.url);
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(pathname==='/.well-known/agent-card.json'&&request.method==='GET')return json({
  protocolVersion:'0.3.0',preferredTransport:'JSONRPC',name:synthetic?'One Drop · Synthetic gauge':'Street gauge',
  description:synthetic?'Teaching example. All readings are synthetic.':'Independent sampled street depths in cm.',version:'1.0.0',url:origin+'/a2a',
  capabilities:{streaming:false,pushNotifications:false,extensions},defaultInputModes:['application/json'],defaultOutputModes:['application/json'],
  skills
 });
 if(pathname!=='/a2a'||request.method!=='POST')return json({error:'Unknown route'},404);
 let id=null;
 const fail=(code,message)=>json({jsonrpc:'2.0',id,error:{code,message}});
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return fail(-32600,'Expected JSON');
 let packet;
 try{
  const stream=request.body.pipeThrough(new TransformStream({transform(chunk,c){
   if((total+=chunk.byteLength)>4096)throw Error('Oversize');
   c.enqueue(chunk);
  }}));
  let total=0;packet=await new Response(stream).json();
 }catch{return fail(-32700,'Invalid JSON');}
 if(packet?.jsonrpc!=='2.0'||!(Number.isSafeInteger(packet.id)||typeof packet.id==='string'&&packet.id.length<=96))return fail(-32600,'Invalid request');
 id=packet.id;
 if(packet.method!=='message/send')return fail(-32601,'Only synchronous message/send is supported');
 const m=packet.params?.message,part=m?.parts?.[0],q=part?.data;
 if(!keys(packet.params,'message')||!keys(m,'kind|messageId|parts|role')||
  m.role!=='user'||m.kind!=='message'||typeof m.messageId!=='string'||!m.messageId||
  !Array.isArray(m.parts)||m.parts.length!==1||!keys(part,'data|kind')||part.kind!=='data'||
  !(keys(q,'date|sensor|skill|unit')||keys(q,'date|sensor|skill|unit|window')&&q.window===true)||q.unit!=='cm')return fail(-32602,'Unsupported query');
 const local=series&&q.skill===skill&&q.sensor===sensor&&['2023-09-29','2024-09-20'].includes(q.date);
 const other=station&&q.skill===siteSkill&&q.sensor===station.sensor&&q.date===station.date;
 if(!local&&!other)return fail(-32602,'Unsupported query');
 let sample;
 try{sample=selectPeak(other?station.rows:series[q.date])}catch{return fail(-32001,'No verified sample set')}
 const data={sensor:q.sensor,unit:q.unit,date:q.date,...sample,synthetic:synthetic!==false};
 if(q.window===true){
  const rows=other?station.rows:series[q.date];
  data.window={start:rows.reduce((a,p)=>p.at<a?p.at:a,rows[0].at),end:rows.reduce((a,p)=>p.at>a?p.at:a,rows[0].at),count:rows.length,zone:other?'UTC':'EDT'};
 }
 return json({jsonrpc:'2.0',id,result:{kind:'message',messageId:crypto.randomUUID(),role:'agent',
  parts:[{kind:'data',data}]}});
}
