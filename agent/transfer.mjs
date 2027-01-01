// A guide approval covers exactly one public GET, not an action or a receipt.
// Keep the bytes outside the chat, scene and model until the site's own
// read_record action verifies them against its independently built release.
export const transferKey='dropRecordV1';
export function recordTransfers(send){
 const jobs=new Map();
 function clear(id){
  for(const [key,job] of jobs){
   if(id!=null&&key!==id)continue;
   jobs.delete(key);
   job.controller.abort();
  }
 }
 async function download(site,signal){
  const url=site.origin+'/record.json';
  const response=await send(url,{
   signal,credentials:'omit',mode:'cors',cache:'no-store',redirect:'error',
   referrerPolicy:'no-referrer',priority:'high',integrity:site.integrity
  });
  if(response.status!==200||response.url!==url||response.redirected||
     Number(response.headers.get('content-length'))>16384)throw Error('Archive transfer unavailable.');
  const bytes=await response.arrayBuffer();
  signal.throwIfAborted();
  if(!bytes.byteLength||bytes.byteLength>16384)throw Error('Unexpected record size.');
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 }
 function begin(site,turn){
  if(!turn||jobs.has(site.id)||!site.integrity)throw Error('Unexpected archive transfer.');
  const controller=new AbortController();
  const job={site,turn,controller};
  jobs.set(site.id,job);
  const timer=setTimeout(()=>controller.abort(),20000);
  job.ready=download(site,controller.signal).finally(()=>clearTimeout(timer));
  // Discovery may fail before the execution frame ever asks for bytes.
  job.ready.catch(()=>{});
 }
 async function take(site,turn,signal){
  const job=jobs.get(site.id);
  if(!job)return;
  if(job.site!==site||job.turn!==turn||job.used)throw Error('Archive transfer expired.');
  job.used=true;
  const stop=()=>job.controller.abort();
  signal.addEventListener('abort',stop,{once:true});
  try{
   signal.throwIfAborted();
   const value=await job.ready;
   signal.throwIfAborted();
   job.controller.signal.throwIfAborted();
   return value;
  }finally{
   signal.removeEventListener('abort',stop);
   job.ready=null;
  }
 }
 return {begin,take,clear};
}
