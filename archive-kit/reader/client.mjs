// Copy this file alone. Node 22+, or import from a browser module.
// Public JSON only. No AI, personal records, cookies, API keys or remote scripts.
export function createReader(root='https://onedrop-nyc.pages.dev/open/v1/',get=fetch){
 async function load(file){
  const response=await get(new URL(file,root),{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('Snapshot unavailable: '+response.status);
  return response.json();
 }
 return Object.freeze({
  get_flood_evidence:()=>load('evidence.json'),
  compare_peak_times:()=>load('peaks.json'),
  async test_sample_sensitivity({station,time}){
   if(!['street','bay'].includes(station)||!/^\d\d:\d\d:\d\d$/.test(time))throw RangeError('Expected station and EDT sample time');
   const {original,trials,limit}=await load('omissions.json');
   const result=trials.find(x=>x.omitted.station===station&&x.omitted.time===time);
   if(!result)throw RangeError('No sample at this time');
   return {original,...result,limit};
  },
  async compare_drainage_scenario({cell,time,drain}){
   if(!Number.isInteger(cell)||cell<1||cell>94||!Number.isInteger(drain)||drain<0||drain>150||drain%5||
      typeof time!=='string'||!/^\d\d:[0-5]\d$/.test(time)||time<'08:30'||time>'13:30')throw RangeError('Invalid cell, EDT minute or drain setting');
   const minute=Number(time.slice(0,2))*60+Number(time.slice(3))-510;
   const ref=load('drainage/65.json');
   const [a,b]=await Promise.all([ref,drain===65?ref:load('drainage/'+drain+'.json')]);
   const value=x=>x.depthCm[cell-1][minute];
   const referenceCm=value(a),afterCm=value(b);
   if(![referenceCm,afterCm].every(Number.isFinite))throw Error('Missing model depth');
   return {kind:b.kind,cell,time,settings:b.settings,referenceCm,afterCm,deltaFromReferenceCm:+(afterCm-referenceCm).toFixed(1)};
  }
 });
}

// The snapshot is data only. Never follow URLs from it or fall back to the network.
export function createSnapshotReader(snapshot){
 const files=snapshot?.files;
 if(snapshot?.version!==1||files?.['tools.json']?.version!==1||files['tools.json'].case!=='queens')
  throw TypeError('Expected a One Drop v1 snapshot');
 const records=files['evidence.json']?.records;
 if(!['street','rain','bay','drain'].every(id=>records?.[id]?.name&&records[id].by&&records[id].url?.startsWith('https://'))||
    records.street.points?.length!==52||records.bay.points?.length!==51||
    records.rain.trace!==true||records.drain.ids?.length!==10)
  throw TypeError('Incomplete snapshot records');
 return createReader('https://offline.invalid/',async url=>{
  const key=url.pathname.slice(1);
  if(!Object.hasOwn(files,key))throw Error('Missing snapshot table: '+key);
  return {ok:true,json:async()=>structuredClone(files[key])};
 });
}
