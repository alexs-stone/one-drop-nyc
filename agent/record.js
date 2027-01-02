// Standalone chats receive only their own turn's successful, local tool result.
let localTurn;
export function beginLocalRead(){
 localTurn={};
 return localTurn;
}
const slot=t=>t.split(':').reduce((a,n)=>60*a+Number(n),0);
export function readRecord(record,args={}){
 if(Object.hasOwn(args,'caseId')){
  const c=args.caseId;
  if(Object.keys(args).length!==1||c!=='hk'||!record.cases?.[c])
   return {ok:false,reason:'No matching city record. Request only caseId.'};
  // Keep the compact coordinate table in the verified UI receipt only.
  const {maxima,...description}=record.cases[c];
  return {ok:true,caseId:c,archive:record.name,...description};
 }
 const {time}=args;
 if(Object.keys(args).some(k=>k!=='time'&&k!=='compare')||('compare' in args&&typeof args.compare!=='boolean')||(time!==undefined&&(typeof time!=='string'||!/^\d{2}:[0-5]\d$/.test(time)||time<'08:30'||time>'13:30')))
  return {ok:false,reason:'Use HH:MM in the case window from 08:30 through 13:30 EDT.'};
 const {key,name,by,place,unit,detail,url,payload}=record;
 const result={ok:true,archive:name,source:by,place,unit,limits:detail,url,period:key==='drain'?'Inventory snapshot, not a historical measurement':'2024-09-20 EDT'};
 if(args.compare){
  if(!payload.comparison)return {ok:false,reason:'No event-specific archive for the comparison date.'};
  result.comparison={date:'2023-09-29 EDT',...payload.comparison,url:record.comparisonURL,
   scope:key==='rain'?'Daily precipitation in mm at JFK only':key==='bay'?'Morning sampled high, 05:36–11:30 EDT, m NAVD88':'Beach 84th event peak in cm'};
 }
 if(key==='rain')return {...result,trace:payload.trace,flag:payload.trace?'T':null,resolution:'daily only'};
 if(key==='drain')return {...result,inletCount:payload.ids.length,ids:payload.ids,networkVerified:payload.verified};
 const points=payload.points,reading=([at,value])=>({at,value});
 const peak=points.reduce((a,b)=>a[1]>=b[1]?a:b);
 const stats={...result,kind:key==='bay'?'Observed elevation, not tide prediction':'Observed depth at one sensor',samples:points.length,peak:reading(peak),first:points[0][0],last:points.at(-1)[0]};
 if(time){
  const dist=p=>Math.abs(slot(p[0])-60*slot(time));
  const near=points.reduce((a,b)=>dist(a)<=dist(b)?a:b);
  Object.assign(stats,{requestedTime:time,nearest:reading(near),separationSeconds:dist(near),exact:!dist(near)});
 }
 return stats;
}
// Only the packed publisher bridge opts into receiving a public record
// over the SDK's private action channel. The caller cannot supply the pin.
const releasePin=typeof ONE_DROP_RECORD_INTEGRITY==='string'?ONE_DROP_RECORD_INTEGRITY:null;
const casePin=typeof ONE_DROP_CASE_INTEGRITY==='string'?ONE_DROP_CASE_INTEGRITY:null;
async function verifiedRecord(text,integrity,encoded=false){
 if(typeof text!=='string'||!text||text.length>16384)throw Error();
 const bytes=new TextEncoder().encode(text);
 if(bytes.length>16384)throw Error();
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 if('sha256-'+btoa(String.fromCharCode(...new Uint8Array(hash)))!==integrity)throw Error();
 if(encoded)text=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(text),c=>c.charCodeAt(0)));
 return JSON.parse(text);
}
export function registerRecord(registry,reader,integrity=releasePin,caseIntegrity=casePin){
 registry.register({name:'read_record',description:'Look up this public archive, units, provenance, sampled peak and limits. Optionally ask for the nearest sample to a local HH:MM. Daily flags and inventories have no subdaily data.',
  effect:'read',...(reader?{availability:'bridge',callerOrigins:[reader]}:{}),
  ...(reader&&integrity?{slyData:{reads:caseIntegrity?['dropRecordV1','dropCaseV1']:['dropRecordV1']}}:{}),
  inputSchema:{type:'object',properties:{caseId:{type:'string',enum:['hk'],description:'Use alone for Hong Kong (hk).'},compare:{type:'boolean',description:'Include 29 Sep 2023 comparison when requested.'},time:{type:'string',description:'Optional HH:MM local time, 08:30 to 13:30.'}},additionalProperties:false},
  async execute(args,context={}){
   // One read per grant. Allow slow mobile links to finish without issuing
   // a second request or substituting a bundled value for missing evidence.
   const turn=localTurn;
   let record;
   const supplied=context.slyData||{};
   const city=Object.hasOwn(supplied,'dropCaseV1'),full=Object.hasOwn(supplied,'dropRecordV1');
   if(city||full){
    try{
     if(!reader||context.callerOrigin!==reader||city===full)throw Error();
     if(city){
      if(!caseIntegrity||Object.keys(args).length!==1||!Object.hasOwn(args,'caseId')||!['hk'].includes(args.caseId))throw Error();
      record=await verifiedRecord(supplied.dropCaseV1,caseIntegrity,true);
      if(!record.cases?.[args.caseId])throw Error();
     }else{
      if(!integrity||Object.keys(args).length)throw Error();
      record=await verifiedRecord(supplied.dropRecordV1,integrity);
     }
    }catch{return {ok:false,reason:'Archive release mismatch.'}}
   }else{
    let r;
    try{r=await fetch(new URL('/record.json',import.meta.url),{credentials:'omit',cache:'no-store',redirect:'error',priority:'high',signal:AbortSignal.timeout(20000)})}
    catch{return {ok:false,reason:'Record timed out or disconnected.'}}
    if(!r.ok)return {ok:false,reason:'Record unavailable.'};
    try{record=await r.json()}catch{return {ok:false,reason:'Record unreadable.'}}
   }
   const result=readRecord(record,args);
   const payload=args.caseId?{caseId:args.caseId,record:record.cases[args.caseId]}:args.compare?record.payload:{...record.payload,comparison:undefined};
   if(!reader&&result.ok&&turn&&turn===localTurn)Object.assign(turn,{key:record.key,payload});
   if(result.ok&&reader&&parent!==window){
    // The runtime disposes its one-use bridge immediately after execute resolves.
    // Keep the frame alive until its parent validates both the frame and the record.
    const accepted=await new Promise(resolve=>{
     const channel=new MessageChannel();
     const done=ok=>{clearTimeout(limit);channel.port1.close();resolve(ok)};
     const limit=setTimeout(()=>done(false),2500);
     channel.port1.onmessage=e=>done(e.data===true);
     parent.postMessage({type:'drop:archive',key:record.key,payload},reader,[channel.port2]);
    });
    if(!accepted)return {ok:false,reason:'The investigation did not accept this record.'};
   }
   return result
  }});
}
