import {caseView} from './case-view.js';
import {onDemandCity} from './city-load.js';
import {mountPeer} from './peer.mjs';
const $=id=>document.getElementById(id);
const cities={
 hk:{title:'Would storage change the flood?',date:'Wong Tai Sin · 7–8 Sep 2023 · HKT',label:'Hong Kong',choices:['No tank','With tank'],metric:'158.1 mm',unit:'One hour · Observatory HQ, 4.9 km away',intro:'Lung Cheung Road flooded near the station. Test the later Morse Park proposal against the same storm. The dashed curve shows no tank. Teal shows storage.',question:'Investigate Hong Kong on 7–8 Sep 2023. Ask all four archives about Wong Tai Sin. What do the surveyed flood maxima, rainfall, drainage works and storage design establish? Compare the current cell with and without the later Morse Park tank at the same minute. Separate the measurements from the hypothetical result.'},
};
export function mountAtlas(pause,getScenario){
 let cases={},nearby,caseLab;
 let city='ny',cityGen=0,lab,modelResult;
 const records=new Map(),active=new Map(),errors=new Map(),box=$('atlas');
 const sync=()=>window.dispatchEvent(new Event('drop:network-sync'));
 const draft=(q,projection=null)=>{window.pendingProjection=projection;window.pendingDraft=q;window.dispatchEvent(new Event('drop:draft'))};
 function receive(k,p){
  const c=p?.caseId,v=cases[c]?.[k];
  if(c!==city||!v||!p.record||!Object.keys(v).every(a=>p.record[a]===v[a]))return false;
  // An AI receipt may arrive while a manual read of this source is pending.
  active.get(k)?.abort();active.delete(k);
  records.set(k,c);errors.delete(k);sync();renderRecords();return true;
 }
 function remove(k){
  if(!cases[city]?.[k])return;
  clear(k);
  window.dispatchEvent(new CustomEvent('drop:case-remove',{detail:{key:k,city}}))
 }
 function clear(k){
  active.get(k)?.abort();active.delete(k);records.delete(k);errors.delete(k);sync();renderRecords()
 }
 async function read(k){
  if(active.has(k)||records.has(k))return;
  if(!window.localStations){records.set(k,city);errors.delete(k);sync();renderRecords();return}
  const ctrl=new AbortController(),c=city;
  active.set(k,ctrl);sync();renderRecords();
  try{
   const r=await fetch(window.localStations[k]+'/cases.json',{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(20000)])});
   if(!r.ok)throw Error();
   const data=await r.json();
   if(!ctrl.signal.aborted&&!receive(k,{caseId:c,record:data[c]}))throw Error();
  }catch{if(!ctrl.signal.aborted){errors.set(k,c);sync()}}
  finally{if(active.get(k)===ctrl){active.delete(k);sync();renderRecords()}}
 }
 function renderRecords(){
  if(city==='ny')return;
  lab?.refreshSurvey();
  const keys=Object.keys(cases[city]);
  const labels={rain:'Atmosphere',drain:'Infrastructure',street:'City Records',bay:'Water'};
  const waiting=keys.filter(k=>active.has(k)).map(k=>labels[k]);
  const failed=keys.filter(k=>errors.get(k)===city&&!active.has(k)).map(k=>labels[k]);
  $('caseStatus').textContent=[
   failed.length?failed.join(' and ')+' · Record unavailable or changed. Retry or follow the source link.':'',
   waiting.length?'Reading '+waiting.join(' and ')+'… Cancel any time.':''
  ].filter(Boolean).join(' ');
  $('caseRecords').replaceChildren(...keys.map(k=>{
   const v=cases[city][k],ok=records.get(k)===city,pending=active.has(k);
   const row=document.createElement('div'),b=document.createElement('button'),a=document.createElement('a');
   b.textContent=(pending?'Cancel ':ok?'Remove ':errors.has(k)?'Retry ':window.localStations?'Read ':'Show saved ')+labels[k];
   b.dataset.archive=k;b.onclick=()=>{if(pending)clear(k);else if(ok)remove(k);else read(k)};
   a.href=v.url;a.target='_blank';a.rel='noreferrer';a.textContent=v.source+' ↗';row.append(b,a);
   if(ok){const p=document.createElement('p');p.textContent=v.text+' '+v.limit;row.append(p)}
   return row;
  }));
  const n=keys.filter(k=>records.get(k)===city).length;
  $('caseTally').textContent=n+'/'+keys.length;
  $('caseCount').textContent=n+'/'+keys.length+' · '+(window.localStations?'Archive reads':'Saved extracts');
  $('caseFinding').textContent=n<keys.length?'':'Survey maxima have no peak time. Rain came from a distant gauge. The drainage upgrades and tank came later. The model depends on assumed catchment, diversion and inlet capacity.';
 }
 function activate(next){
  $('city').value=next;
  if(city===next)return;
  pause();if(!$('investigator')?.hidden)$('closeAsk')?.click();
  for(const k of [...active.keys()])clear(k);
  city=next;cityGen+=1;modelResult=null;
  document.body.classList.toggle('away',city!=='ny');box.hidden=city==='ny';
  window.pendingDraft=null;
  if(!box.hidden)lab??=caseLab(box,cities,draft,renderRecords,()=>Object.fromEntries(
   Object.entries(cases.hk).filter(([k])=>records.get(k)==='hk')),caseView);
  lab?.show(city);
  if(!box.hidden)renderRecords()
  window.dispatchEvent(new CustomEvent('drop:city',{detail:{city,gen:cityGen}}));
  window.dispatchEvent(new Event('resize'));window.scrollTo(0,0);$('city').focus({preventScroll:true});
 }
 const loader=onDemandCity($('city'),(module,replay)=>{
  ({cases,nearby,caseLab}=module);
  activate('hk');
  if(replay){
   lab.action('set',replay);
   $('casePath').textContent='Shared experiment · model only';
  }
 },()=>{
  const note=document.createElement('button');note.className='replayError';
  note.textContent='This experiment link is invalid. Dismiss';note.onclick=()=>note.remove();
  document.body.append(note);
 });
 $('city').onchange=()=>{
  if($('city').value==='hk'){loader.request();return}
  loader.close();activate('ny');
 };
 $('brand').addEventListener('click',e=>{
  if(city!=='ny'||loader.pending){e.stopImmediatePropagation();loader.close();activate('ny')}
 },true);
 $('here').hidden=!window.localStations;
 const field=document.createElement('dialog');field.id='field';field.setAttribute('aria-labelledby','fieldTitle');document.body.append(field);
 $('here').onclick=()=>{
  pause();const scene=window.dropScene,p=scene.read(),drain=p.settings.drain===30?65:30;
  const dry=p.depthCm===0&&p.settings.rain===0;
  const here=scene.compare({drain}),base=scene.compare({reference:true}),storm=scene.compare({reference:true,drain});
  field.innerHTML='<form method="dialog"><button aria-label="Dismiss">✕</button></form><small>MODEL CELL '+p.cell+' · '+p.time+' EDT</small><h2 id="fieldTitle">'+p.street+'</h2><p>Nearest mapped inlet · <b>'+p.nearestInlet.id+'</b> · '+p.nearestInlet.metres+' m from '+p.distanceFrom+'</p><p>Change district drainage to '+drain+'% at this same cell and minute.</p><table><thead><tr><th>Scenario</th><th>Before</th><th>After</th></tr></thead><tbody><tr><td>Current · '+p.settings.drain+'%</td><td>'+p.depthCm+' cm</td><td>'+here.depthCm+' cm</td></tr><tr><td>Storm · 65%</td><td>'+base.depthCm+' cm</td><td>'+storm.depthCm+' cm</td></tr></tbody></table><p>Storm assumes 85 mm/h peak rain and a +25 cm bay offset. When bay pressure restricts outflow, lowering drain capacity changes depth only slightly; neither test measures blockage at an individual pipe.</p><div><button id="applyField">'+(dry?'Apply storm test':'Apply current test')+'</button><button id="askField">Ask AI to investigate ↗</button></div><p id="fieldReceipt" role="status"></p>';
  const local=dry?storm:here,initial=dry?base.depthCm:p.depthCm;
  const delta=+(local.depthCm-initial).toFixed(1);
  const line=(dry?'Storm':'Current weather')+' · '+(dry?65:p.settings.drain)+'% → '+drain+'% drainage · '+
    initial.toFixed(1)+' → '+local.depthCm.toFixed(1)+' cm ('+(delta>0?'+':'')+delta.toFixed(1)+' cm)';
  const projection={cell:p.cell,time:p.time,line,actual:local.settings,mode:dry?'storm':'current',drain,start:p.depthCm,settings:p.settings};
  const instant=document.createElement('div');instant.className='fieldDelta';instant.textContent='Local preview · '+line;
  field.querySelector('table').after(instant);
  field.showModal();
  $('applyField').onclick=()=>{
   const b=$('applyField');
   if(b.dataset.applied){scene.undo();field.close();return}
   const result=scene.set(dry?{reference:true,drain}:{drain});
   $('fieldReceipt').textContent=dry
    ?'Applied storm test (85 mm/h rain, +25 cm bay, '+drain+'% drain) at '+result.time+' · '+base.depthCm+' → '+result.depthCm+' cm (from dry 0 cm).'
    :'Applied at '+result.time+' · '+p.depthCm+' → '+result.depthCm+' cm. Weather unchanged.';
   b.dataset.applied='yes';b.textContent='Undo';
   $('askField').textContent='Explain this result ↗';
   $('askField').onclick=()=>{
    field.close();
    draft('Explain this local simulation at cell '+p.cell+' at '+p.time+' EDT. '+line+'. Read the scene without changing it. Ask Infrastructure and Atmosphere about the 20 Sep 2024 inlet inventory and rainfall. What can and cannot be inferred?',{...projection,applied:true});
   };
  };
  $('askField').onclick=()=>{field.close();draft(dry
   ?'Read my current New York scene at cell '+p.cell+' on '+p.street+'. Identify the nearest inlet and distance. Load the reference storm (rain 85, tide 25) and set district drain capacity to '+drain+'% at the same cell and minute. Report three separate depths in cm: my starting scene, the storm at 65% and the storm at the new capacity. How much does drainage alone change the storm depth? Then ask Infrastructure and Atmosphere together for the 20 Sep 2024 inventory and rain evidence. Can this prove a blockage? Explain Undo.'
   :'Read my current New York scene at cell '+p.cell+' on '+p.street+'. Identify the nearest inlet and distance. Set district drain capacity to '+drain+'% at the same cell and minute, keeping weather unchanged. Report the simulated depth before and after, even if unchanged. Then ask Infrastructure and Atmosphere together for the 20 Sep 2024 inventory and rain evidence. Can this prove a blockage? Explain Undo.',projection)}};
 window.atlas={remove,pause:()=>lab?.pause(),
  action(method,args){
   if(city==='ny'||!lab)return {ok:false,reason:'Case not active.'};
   const result=lab.action(method,args);
   modelResult=result.ok?{...result,method}:null;
   return result;
  },
  surveyFor(record,cell){
   return city==='hk'&&records.get('street')==='hk'?nearby(record,cell):'';
  },
  takeModel(){const r=modelResult;modelResult=null;return r},readArchive:k=>{if(Object.hasOwn(cases[city]||{},k))return read(k)},clearArchive:clear,hasRecord:k=>records.has(k)||active.has(k)||errors.has(k),get city(){return city},get archiveQuestion(){return cities[city]?.question},snapshot:()=>({ok:true,city,...(city==='ny'?{}:lab.snapshot()),choice:cities[city]?.choices[lab?.choice]??null,read:[...records.keys()].filter(k=>records.get(k)===city)})};
 // Hand off once at client startup. Do not leave a public raw receipt
 // setter behind after permissions change. Manual reads use their own signal.
 if(window.localStations)window.atlas.takeArchiveReceiver=()=>{
  delete window.atlas.takeArchiveReceiver;
  return receive;
 };
 mountPeer(getScenario);
 // Only an explicitly opened, valid fragment restores this numerical scene.
 // Reading archives or starting a conversation always requires a new action.
 if(location.hash.startsWith('#wts='))loader.request(location.hash);
}
