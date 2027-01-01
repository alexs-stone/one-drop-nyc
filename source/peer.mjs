export function originOf(input){
 const u=new URL(input);
 if(u.protocol!=='https:'||u.port||u.username||u.password||u.href!==u.origin+'/'||!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(u.hostname)||/\.(local|internal|localhost|lan|home|arpa)$/.test(u.hostname))throw Error();
 return u.origin
}
export function validate(v){
 if(v?.date!=='2023-09-29'||v.sensor!=='Q-beach-84-st-0me680'||v.unit!=='cm'||!Number.isFinite(v.peak)||v.peak<0||v.peak>1000)throw Error();
 return v.peak
}
async function read(url,signal,request){
 const r=await fetch(url,{...(request?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)}:{}),signal:AbortSignal.any([signal,AbortSignal.timeout(8000)]),credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
 if(!r.ok||!/^application\/json\b/i.test(r.headers.get('content-type')))throw Error();
 let n=0;
 const stream=r.body.pipeThrough(new TransformStream({transform(chunk,c){
  if((n+=chunk.length)>4096)throw Error();
  c.enqueue(chunk)
 }}));
 return new Response(stream).json()
}
const sensor='Q-beach-84-st-0me680';
const reference={'2023-09-29':42.29,'2024-09-20':56.01};
const skill='floodnet_peak';
const otherSkill='street_depth_peak_utc',extension='urn:one-drop:street-depth:1';
function validSite(site){
 const day=site?.date;
 return typeof site?.sensor==='string'&&/^[A-Z]{5}-[0-9]{1,6}$/.test(site.sensor)&&
  typeof day==='string'&&/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(day)&&
  Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day;
}
export function validateCard(card,origin,other=false){
 if(card?.protocolVersion!=='0.3.0'||(card.preferredTransport||'JSONRPC')!=='JSONRPC'||
    card.url!==origin+'/a2a'||!Array.isArray(card.skills)||!card.skills.some(s=>s?.id===(other?otherSkill:skill))||
    (card.security?.length??0)!==0)throw Error('Incompatible card');
 if(other){
  const rows=card.capabilities?.extensions?.filter(e=>e.uri===extension);
  if(rows?.length!==1||!validSite(rows[0].params))throw Error('Missing station');
  const {sensor,date}=rows[0].params;
  return {sensor,date};
 }
}
export function peakQuery(date,site){
 if(site?(!validSite(site)||site.date!==date):!Object.hasOwn(reference,date))throw Error('Unknown date');
 return {jsonrpc:'2.0',method:'message/send',id:crypto.randomUUID(),params:{
  message:{kind:'message',role:'user',messageId:crypto.randomUUID(),
   parts:[{kind:'data',data:{skill:site?otherSkill:skill,sensor:site?site.sensor:sensor,date,unit:'cm'}}]}
 }};
}
export function parseReply(v,request){
 const expected=request.params.message.parts[0].data;
 const msg=v?.result,part=msg?.parts?.[0],d=part?.data;
 if(v?.jsonrpc!=='2.0'||v.id!==request.id||v.error!==undefined||
    msg?.role!=='agent'||msg.kind!=='message'||!msg.messageId||typeof msg.messageId!=='string'||
    !Array.isArray(msg.parts)||msg.parts.length!==1||part?.kind!=='data'||
    Object.keys(part).sort().join(',')!=='data,kind'||!d||
    Object.keys(d).sort().join(',')!=='at,date,peak,sensor,synthetic,unit'||
    d.date!==expected.date||d.sensor!==expected.sensor||d.unit!=='cm'||
    !Number.isFinite(d.peak)||d.peak<0||d.peak>1000||typeof d.synthetic!=='boolean'||
    typeof d.at!=='string'||!/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(d.at))throw Error('Mismatched reply');
 return {date:d.date,peak:d.peak,at:d.at,synthetic:d.synthetic,...(expected.skill===otherSkill?{station:expected.sensor}:{})};
}
function describeReading(item){
 return (item.synthetic?'Synthetic example':'Unverified supplement')+' · '+
  (item.station?item.station+' · '+item.date+' UTC':item.date)+' · '+item.peak+' cm';
}
export function compareSupplement(item,accepted){
 const prefix=describeReading(item)+'.';
 if(item.station)return prefix+' Different station and sampling window. Keep it separate from Beach 84th. It cannot validate or contradict the Queens readings. No change to the simulation.';
 if(Number.isFinite(accepted)&&accepted!==reference[item.date])
  return prefix+' Source conflict · City Records returned '+accepted+' cm this turn, while the saved reference is '+reference[item.date]+' cm. Do not combine the three readings. Verify the original files and sampling windows. The simulation is unchanged.';
 const verdict=Number.isFinite(accepted)?(item.peak===accepted?'Agrees with City Records. Agreement does not verify the source.':
  'Conflict · City Records gives '+accepted+' cm. Keep both readings separate. Check sensor, date and sampling window before drawing a conclusion.'):
  'City Records did not return a matching record this turn. No verified comparison is possible.';
 return prefix+' '+verdict+' The original case and simulation are unchanged.';
}

export function mountPeer(){
 const $=id=>document.getElementById(id),status=$('peerStatus'),input=$('peerUrl'),allow=$('peerRead');
 const kind=$('peerKind'),date=$('peerDate'),review=$('peerReview'),forget=$('forget');
 const example=document.querySelector('meta[name="local-gauge"]')?.content;
 const local=location.protocol==='http:'&&location.hostname==='127.0.0.1'&&Boolean(example);
 let task,origin,item,shared,site,pending=false;
 const sync=()=>window.dispatchEvent(new Event('drop:network-sync'));
 window.dropExtraActive=()=>Boolean(task||origin||status.textContent);
 function reset(){
  task?.abort();task=origin=item=site=null;allow.hidden=forget.hidden=review.hidden=true;
  status.textContent='';delete status.dataset.result;
  if(shared){const detail={pending};shared=null;pending=false;window.dispatchEvent(new CustomEvent('drop:supplement-removed',{detail}))}
  sync();
 }
 const notify=()=>window.dispatchEvent(new Event('drop:attachment'));
 window.dropPeer={
  label(){return pending?shared:''},
  cancelDraft(){pending=false;notify()},
  take(getView){
   if(!pending||!shared||!item||window.atlas?.city!=='ny')return null;
   const current=item,label=shared;
   pending=false;notify();
   return {label,report(){
    if(item!==current||window.atlas?.city!=='ny')return '';
    const actual=getView().streetPeaks?.[current.date];
    if(!current.station&&Number.isFinite(actual)&&actual!==reference[current.date]){
     status.dataset.result='conflict';
     status.textContent=describeReading(current)+'. A returned archive differed from the saved reference. Check original files before comparing. No records were overwritten.';
    }
    return compareSupplement(current,actual);
   }};
  }
 };
 function describe(){
  reset();
  const agent=kind.value!=='file';$('peerDateLabel').hidden=kind.value!=='agent';
  input.placeholder=agent?(local?example:'https://onedrop-gauge.pages.dev'):'https://onedrop-street.pages.dev';
  $('peerScope').textContent=agent?'Blank address uses the One Drop synthetic demo. Discover reads the public Agent Card only. Allow read sends the sensor, date and unit. No chat or credentials.':
    'Discover checks the public manifest. Approve separately to read data. No chat or credentials.';
 }
 async function run(discover){
  const host=origin,station=site,agent=kind.value!=='file',other=kind.value==='city';
  const day=station?.date||(agent?date.value:'2023-09-29');
  reset();
  const ctrl=task=new AbortController();
  forget.hidden=false;status.textContent='Checking…';sync();
  try{
   const raw=input.value.trim()||input.placeholder;
   // Only the displayed example is offered when the address is blank.
   const url=discover?(local&&agent&&raw===example?example:originOf(raw)):host;
   if(!url||ctrl.signal.aborted||agent&&(Object.values(window.localStations||{}).includes(url)||url===location.origin))throw Error();
   if(other&&!discover&&!station)throw Error();
   const request=agent&&!discover?peakQuery(day,station):undefined;
   const path=agent?(discover?'/.well-known/agent-card.json':'/a2a'):(discover?'/.well-known/one-drop.json':'/comparison.json');
   const v=await read(url+path,ctrl.signal,request);
   if(ctrl.signal.aborted)return;
   if(discover){
    if(agent)site=validateCard(v,url,other);
    else if(v?.format!=='one-drop/1'||v.path!=='/comparison.json')throw Error();
    origin=url;allow.hidden=false;status.textContent='Read '+(site?site.sensor+' · '+site.date+' UTC':sensor+' · '+day+' EDT')+' · cm from '+url+'?';
   }else{
    item=agent?parseReply(v,request):{date:day,peak:validate(v),synthetic:false};
    if(item.station){
     status.dataset.result='context';
     status.textContent=url+' · '+describeReading(item)+' at '+item.at+' UTC. Different station. Context only, no direct comparison.';
    }else{
    const ref=reference[day],delta=+(item.peak-ref).toFixed(4);
    status.dataset.result=item.peak===ref?'match':'conflict';
    status.textContent=url+' · '+(item.synthetic?'Synthetic example':'Unverified supplement')+' · '+day+(item.at?' at '+item.at+' EDT':'')+' · '+item.peak+' cm · '+
     (item.peak===ref?'Matches':'Conflicts with')+' the saved '+ref+' cm. '+(item.peak===ref?'Agreement alone cannot verify a source.':
     'Difference '+(delta>0?'+':'')+delta+' cm. Check the sensor and sampling window. Neither record was overwritten.');
    }
    review.hidden=!agent||!window.localStations;
    if(!$('network').hidden)(review.hidden?status:review).scrollIntoView({block:'nearest'});
   }
  }catch{if(!ctrl.signal.aborted)status.textContent='Cannot verify this source. Check the origin, permissions and selected format.'}
  finally{if(task===ctrl)task=null;sync()}
 }
 $('sharePeer').onclick=()=>{
  if(!item||review.hidden||window.atlas?.city!=='ny')return;
  if(!$('ns-input')||$('ns-newchat').disabled||$('ns-input').value.trim()){
   status.textContent='Finish the current turn and clear your draft before preparing a comparison.';return;
  }
  shared=describeReading(item);pending=true;notify();
  window.pendingDraft=item.station?'Ask City Records for the 20 Sep 2024 Beach 84th reading. Keep the two sites separate. Do not infer a local cause or compare the depths directly.':'Ask City Records for the Beach 84th daily peak for '+(item.date==='2023-09-29'?'29 Sep 2023 (use the comparison event)':'20 Sep 2024')+'. Compare the two numbers. Treat the supplement as unverified. Keep the original record unchanged.';
  window.dispatchEvent(new Event('drop:draft'));
 };
 input.oninput=reset;kind.onchange=describe;date.onchange=reset;
 $('discover').onclick=()=>run(true);allow.onclick=()=>run(false);
 forget.onclick=()=>{reset();input.value=''};$('removeAll').addEventListener('click',forget.onclick);
 window.addEventListener('drop:city',forget.onclick);
 if(new URLSearchParams(location.search).get('example')==='gauge'){
  queueMicrotask(()=>{
   if(window.atlas?.city!=='ny')return;
   kind.value='agent';describe();input.value=input.placeholder;
   if($('network').hidden)$('links').click();
   $('extra').open=true;$('extra').scrollIntoView({block:'start'});
   $('discover').focus({preventScroll:true});
  });
 }
}
