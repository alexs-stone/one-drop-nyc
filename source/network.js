import {mountChallenge} from './challenge.mjs';
import {peakPairs} from '../agent/peak-pairs.mjs';
import {renderFinding} from './findings.mjs';
import {summary} from './summary.mjs';
const spec={
 street:['City Records','84th St · 52 street depths','Street'],
 bay:['Water','Inwood · 51 elevations','Bay'],
 rain:['Atmosphere','JFK · daily rain flag','Rain'],
 drain:['Infrastructure','Study area · inlet IDs','Inlets']
};
const keys=Object.keys(spec),scope='queens-20240920';
const seconds=t=>t.split(':').reduce((a,v)=>a*60+Number(v),0)-8.5*3600;
const el=id=>document.getElementById(id);
function validate(key,p){
 const result=validateMain(key,p);
 if(!result||!p?.comparison)return result;
 const c=p.comparison;
 if(key==='rain'&&Number.isFinite(c.mm)&&c.mm>=0)return {...result,comparison:{mm:c.mm}};
 if(('first' in Object(c)||'last' in Object(c))&&
   (![c.first,c.last].every(t=>typeof t==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(t))||
   c.first>c.at||c.at>c.last||c.n<new Set([c.first,c.at,c.last]).size||c.n>seconds(c.last)-seconds(c.first)+1))return null;
 if(['street','bay'].includes(key)&&Number.isFinite(c.value)&&c.value>=0&&Number.isInteger(c.n)&&c.n>0&&/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(c.at))
  return {...result,comparison:{at:c.at,value:c.value,n:c.n}};
 return null;
}
function validateMain(key,p){
 if(key==='rain')return p?.trace===true?{trace:true}:null;
 if(key==='drain')return p?.verified===false&&Array.isArray(p.ids)&&p.ids.length===10&&p.ids.every(x=>typeof x==='string')?{inlets:p.ids.length}:null;
 if(!Array.isArray(p?.points)||p.points.length!==(key==='street'?52:51))return null;
 let prev=-1;
 for(const row of p.points){
   if(!Array.isArray(row)||!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(row[0])||!Number.isFinite(row[1])||row[1]<0)return null;
   const t=seconds(row[0]);if(t<=prev||t>18000)return null;prev=t;
 }
 const [time,high]=p.points.reduce((a,b)=>a[1]>=b[1]?a:b);
 return {time,[key==='street'?'peakCm':'highM']:high,points:p.points};
}
export function initNetwork({closeNotes,explore,locateSample}){
 const connected={},pending={},error={},trace=[],panel=el('network'),toggle=el('links');
 const secure=location.protocol==='https:';
 const peers=keys.map(k=>window.localStations?.[k]);
 const live=location.origin===window.investigatorOrigin&&new Set([location.origin,...peers]).size===5&&
   peers.every(o=>secure?/^https:\/\/[a-z0-9.-]+$/.test(o):/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(o));
 const preview=location.protocol!=='file:'&&!live;
 const embedded=!!window.embeddedStations;
 const test=mountChallenge(connected,locateSample);
 let cursor=144,challengePending=false;
 const url=k=>live?window.localStations[k]+'/':'stations/'+k+'.html';
 const coords=key=>live?url(key):embedded?'Embedded HTML':url(key);
 el('readScope').hidden=!live;
 el('netMode').textContent=preview?'Preview · archives disabled':live?(secure?'5 HTTPS sites':'5 local origins'):embedded?'Offline · embedded pages':'Offline · local HTML pages';
 el('netExplain').textContent='Read the 20 Sep 2024 case from four '+(live?(secure?'independent HTTPS archives.':'loopback sites.'):'saved pages.')+(live?' Connect reads the public archives without AI. AI requests have their own permission cards in Ask. Remove clears this New York record and its AI access. Remove all clears every city and the added archive. The simulator keeps its bundled inputs.':' Each gets only the case ID and requested field. No account, slider settings or live AI. Removal clears this comparison. The separate simulator keeps its bundled data.');
 for(const key of keys){
  const row=document.createElement('section');
  row.className='linkRow';
  row.innerHTML='<div><b>'+spec[key][0]+'</b><small id="result-'+key+'"></small></div><button id="allow-'+key+'">Connect</button>';
  const source=document.createElement(embedded?'span':'a');
  source.textContent=coords(key)+(embedded?'':' ↗');
  if(!embedded){source.href=url(key);source.target='_blank';source.rel='noreferrer'}
  row.firstChild.append(source);
  el('linkList').append(row);
  el('allow-'+key).onclick=()=>pending[key]||connected[key]?remove(key):connect(key);
 }
 function log(k,v){
   trace.unshift(spec[k][0]+' · '+v);trace.length=Math.min(trace.length,12);
   el('linkTrace').textContent=trace.join('\n');
 }
 function disconnect(k){
  const p=pending[k];
  if(p){clearTimeout(p.timeout);clearTimeout(p.wait);p.port.close();p.frame.remove();delete pending[k]}
 }
 function remove(key,allCities=false){
   challengePending=false;disconnect(key);delete connected[key];delete error[key];log(key,'Removed');render();
   if(allCities)window.atlas?.clearArchive(key);
   window.dispatchEvent(new CustomEvent('drop:withdraw',{detail:key}))
 }
 function connect(key){
   if(preview||connected[key]||pending[key])return;
   delete error[key];
   const frame=document.createElement('iframe'),{port1:port,port2:target}=new MessageChannel();
   frame.hidden=true;frame.title=spec[key][0];frame.referrerPolicy='no-referrer';
   frame.setAttribute('sandbox',live?'allow-scripts allow-same-origin':'allow-scripts');
   const job=pending[key]={frame,port};
   const fail=()=>{
    if(pending[key]!==job)return;
    if(key==='street'||key==='bay')challengePending=false;
    disconnect(key);error[key]=true;log(key,'No valid response');render();
   };
   if(secure){
     frame.fetchPriority='high';
     job.wait=setTimeout(()=>{if(pending[key]===job){job.slow=true;render()}},6000);
   }
   job.timeout=setTimeout(fail,secure?20000:3800);
   port.onmessage=({data})=>{
    if(pending[key]!==job)return;
    const value=data?.key===key&&data.scope===scope&&validate(key,data.payload);
    if(!value)return fail();
    disconnect(key);connected[key]=value;log(key,'Returned · '+spec[key][1]);render()
   };
   frame.onerror=fail;
   frame.onload=()=>{
     if(pending[key]!==job)return;
     try{frame.contentWindow.postMessage({scope,request:key},live?window.localStations[key]:'*',[target])}catch{fail()}
   };
   if(embedded)frame.srcdoc=window.embeddedStations[key];else frame.src=live?url(key)+'embed.html':url(key);
   log(key,'Requested '+scope+' / '+key);
   document.body.append(frame);render()
 }
 function update(minute){
   cursor=minute;
   if(panel.hidden)return;
   el('netTime').textContent='Nearest samples to '+String(Math.floor((510+cursor)/60)).padStart(2,'0')+':'+String((510+cursor)%60).padStart(2,'0')+' EDT';
   for(const k of ['street','bay']){
    const x=connected[k];if(!x)continue;
    const distance=t=>Math.abs(seconds(t)-cursor*60);
    const [time,v]=x.points.reduce((a,b)=>distance(a[0])<=distance(b[0])?a:b);
    el('now-'+k).textContent=v.toFixed(2)+(k==='bay'?' m NAVD88':' cm')+' · '+time;
    el('needle-'+k).style.left=cursor/3+'%';
   }
 }
 function bayPeakMinute(){
   if(!connected.bay?.time)return null;
   return Math.max(0,Math.min(300,seconds(connected.bay.time)/60));
 }
 function render(){
   const n=Object.keys(connected).length;
   const hasExtra=Boolean(window.dropExtraActive?.())||keys.some(k=>window.atlas?.hasRecord?.(k));
   const hasAiPerm=(window.dropAiPermCount?.()??0)>0;
   el('siteCount').textContent=n+'/4';
   toggle.classList.toggle('linked',n>0);
   const busy=Object.keys(pending).length;
   el('connectAll').textContent=busy?'Reading '+n+'/4':n===4?'All connected':Object.keys(error).length?'Retry missing':'Connect all';
   el('connectAll').disabled=n===4||busy>0;
   el('removeAll').disabled=n===0&&!Object.keys(pending).length&&!hasExtra&&!hasAiPerm&&!Object.keys(error).length;
   for(const key of keys){
    const x=connected[key],btn=el('allow-'+key);
    btn.textContent=x?'Remove':pending[key]?'Cancel':error[key]?'Retry':'Connect';
    btn.setAttribute('aria-label',btn.textContent+' '+spec[key][0]);
    btn.setAttribute('aria-pressed',String(!!x));
    el('result-'+key).textContent=error[key]?'Unavailable · no data used':pending[key]?.slow?'Still waiting · cancel any time':pending[key]?'Requesting…':!x?spec[key][1]:
     key==='street'?'Peak '+x.peakCm.toFixed(2)+' cm · '+x.time:
     key==='bay'?'High '+x.highM.toFixed(2)+' m NAVD88 · '+x.time:
     key==='rain'?'JFK · trace precipitation':'Mapped · '+x.inlets+' inlets';
   }
   el('bayMark').hidden=!connected.bay;
   const bm=bayPeakMinute();
   if(bm!=null)el('bayMark').style.left=bm/3+'%';
   if(preview){el('connectAll').disabled=true;for(const k of keys)el('allow-'+k).disabled=true;el('netExplain').textContent='Open the published investigation to connect the archives.'}
   test.refresh();
   if(challengePending&&!panel.hidden&&connected.street&&connected.bay){
    challengePending=false;
    test.open();
   }
   const finding=summary(connected);
   renderFinding(el('networkFinding'),peakPairs(connected.street,connected.bay),locateSample);
   el('askEvidence').hidden=!(live&&connected.street&&connected.bay);
   el('stormCompare').hidden=!finding.comparison;el('stormText').textContent=finding.comparison||'';
   el('finding').textContent=finding.heading;el('verdict').textContent=finding.detail;
   el('linkedPlots').hidden=!connected.street&&!connected.bay;
   el('toPeak').hidden=!connected.street;
   for(const k of ['street','bay']){
    const x=connected[k],plot=el('net-'+k);
    plot.hidden=!x;
    plot.innerHTML='';
    if(!x)continue;
    const peak=x.peakCm||x.highM||1;
    const dots=x.points.map(([t,v])=>'<circle cx="'+(seconds(t)/60)+'" cy="'+(32-29*v/peak)+'" r="1.85"/>').join('');
    plot.innerHTML='<div>'+spec[k][2]+' <b id="now-'+k+'"></b></div><div class="track"><svg viewBox="0 0 300 35" preserveAspectRatio="none">'+dots+'</svg><i id="needle-'+k+'"></i></div>';
   }
   update(cursor);
   if(live)window.dispatchEvent(new Event('drop:evidence'))
 }
 function show(open){
   if(open)closeNotes();else challengePending=false;
   panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
   if(open){panel.scrollTop=0;render();el('netClose').focus({preventScroll:true})}
 }
 el('leadChallenge').disabled=preview;
 el('leadChallenge').onclick=()=>{
  show(true);
  challengePending=true;
  connect('street');connect('bay');render();
 };
 toggle.onclick=()=>show(panel.hidden);
 if(live&&location.hash.startsWith('#queens='))queueMicrotask(()=>{if(!el('resumeStudy').hidden)show(true)});
 el('netClose').onclick=()=>{show(false);toggle.focus()};
 el('connectAll').onclick=()=>keys.forEach(connect);
 el('removeAll').onclick=()=>keys.forEach(k=>{if(pending[k]||connected[k]||error[k]||window.dropHasAiPerm?.(k)||window.atlas?.hasRecord?.(k))remove(k,true)});
 addEventListener('drop:network-sync',render);
 el('toPeak').onclick=()=>{if(!connected.street)return;const t=Math.round(seconds(connected.street.time)/60);show(false);explore(t)};
 el('exportLog').onclick=()=>{
  const report={scope,mode:el('netMode').textContent,submissions:[...trace].reverse(),active:Object.keys(connected),finding:summary(connected)};
  const a=document.createElement('a');a.download='One-Drop-evidence.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 };
 addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.stopImmediatePropagation();el('netClose').click()}},true);
 addEventListener('pagehide',()=>{for(const k of Object.keys(pending))disconnect(k)});
 function snapshot(){
  const readings={};
  for(const k of ['street','bay']){
   const p=connected[k]?.points;if(!p)continue;
   const gap=row=>Math.abs(seconds(row[0])-cursor*60);
   const [at,value]=p.reduce((a,b)=>gap(a)<=gap(b)?a:b);
   readings[k]={at,value}
  }
  return {active:Object.keys(connected),pending:Object.keys(pending),failed:Object.keys(error),readings,...summary(connected)}
 }
 render();return {challenge(){show(true);test.open()},update,hide:()=>show(false),remove,snapshot,bayPeakMinute,readArchive:key=>{if(keys.includes(key))connect(key)},connectAll:()=>keys.forEach(connect),
  receive(key,payload){
   const value=keys.includes(key)&&validate(key,payload);
   if(!value)return false;
   disconnect(key);delete error[key];connected[key]=value;
   log(key,'Agent read · '+spec[key][1]);render();return true
  }
 }
}
