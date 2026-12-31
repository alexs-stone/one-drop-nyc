export function originOf(input){
 const u=new URL(input);
 if(u.protocol!=='https:'||u.port||u.username||u.password||u.href!==u.origin+'/'||!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(u.hostname)||/\.(local|internal|localhost|lan|home|arpa)$/.test(u.hostname))throw Error();
 return u.origin
}
export function validate(v){
 if(v?.date!=='2023-09-29'||v.sensor!=='Q-beach-84-st-0me680'||v.unit!=='cm'||!Number.isFinite(v.peak)||v.peak<0||v.peak>1000)throw Error();
 return v.peak
}
async function read(url,signal){
 const r=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(8000)]),credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
 if(!r.ok||!/^application\/json\b/i.test(r.headers.get('content-type')))throw Error();
 let n=0;
 const stream=r.body.pipeThrough(new TransformStream({transform(chunk,c){
  if((n+=chunk.length)>4096)throw Error();
  c.enqueue(chunk)
 }}));
 return new Response(stream).json()
}
export function mountPeer(){
 const $=id=>document.getElementById(id),status=$('peerStatus'),input=$('peerUrl'),allow=$('peerRead');
 let task,origin;
 const sync=()=>window.dispatchEvent(new Event('drop:network-sync'));
 window.dropExtraActive=()=>Boolean(task||origin||status.textContent);
 function reset(){
  task?.abort();task=origin=null;allow.hidden=$('forget').hidden=true;status.textContent='';sync();
 }
 async function run(discover){
  const host=origin;reset();
  const ctrl=task=new AbortController();
  $('forget').hidden=false;status.textContent='Checking…';sync();
  try{
   const url=discover?originOf(input.value||input.placeholder):host;
   const v=await read(url+(discover?'/.well-known/one-drop.json':'/comparison.json'),ctrl.signal);
   if(ctrl.signal.aborted)return;
   if(discover){
    if(v?.format!=='one-drop/1'||v.path!=='/comparison.json')throw Error();
    origin=url;allow.hidden=false;status.textContent='Read the 2023 peak from '+url+'?';
   }else{
    const peak=validate(v);
    status.textContent=url+' · '+peak+' cm · '+(peak===42.29?'Matches':'Conflicts with')+' the saved 42.29 cm. Unverified supplement only.';
   }
  }catch{if(!ctrl.signal.aborted)status.textContent='Cannot verify this archive. Check the HTTPS origin, permissions and data format.'}
  finally{if(task===ctrl)task=null;sync()}
 }
 input.oninput=reset;$('discover').onclick=()=>run(true);allow.onclick=()=>run(false);
 $('forget').onclick=()=>{reset();input.value=''};$('removeAll').addEventListener('click',$('forget').onclick)
}
