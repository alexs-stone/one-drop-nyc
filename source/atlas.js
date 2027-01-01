import cases from './cases.json';
import {mountPeer} from './peer.mjs';
const $=id=>document.getElementById(id);
const cities={
 hk:{title:'Can a working drain overflow?',date:'7–8 SEP 2023 · HKT',image:'hk',label:'Hong Kong',choices:['Street view','Below ground'],metric:'158.1 mm',unit:'One hour · Observatory HQ',intro:'Where does the water go when rain arrives faster than it can leave?',states:['Runoff gathers at the kerb. Look below the grate before blaming a blockage.','Water can pool even with a clear inlet when inflow exceeds discharge. This cutaway illustrates one possible path.'],question:'Investigate Hong Kong on 7–8 Sep 2023. Ask Atmosphere and Infrastructure about that event. What can the rain record and the official briefing establish about blockage at a single grate?'},
 york:{title:'Would you open the barrier?',date:'26 DEC 2015 · GMT',image:'yk',label:'York',choices:['Keep closed','Open gate'],metric:'8 of 8',unit:'Pumps running · 18:00 GMT',intro:'The Foss is rising. Water has entered the pumping station. At 18:30, which risk would you take?',states:['Closing keeps the Ouse out, but without pumping the Foss could be trapped.','Opening gives the Foss a route out as levels converge, but lets the Ouse back in if it rises higher.'],question:'Investigate York on 26 Dec 2015. Ask Water and City Records about that event. Compare the river levels, what operators did and the modelled alternative. Which result is hypothetical?'}
};
export function mountAtlas(pause,getScenario){
 let city='ny',view=0,choice=null,cityGen=0;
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
  $('caseCount').textContent=n+'/2 · '+(window.localStations?'Archive reads':'Saved extracts');
  $('caseFinding').textContent=n<2?'':city==='hk'?'Both records fit an overload explanation. To test a specific blockage we would still need a local inspection and time-matched flows.':
  (choice===null?'Compare both choices. ':choice?'Your choice matches the recorded decision. ':'Your choice differs from the recorded decision. ')+'Only one path happened. The other comes from the inquiry model.';
 }
 function draw(){
  const m=cities[city];$('caseImage').src=window.CASE_PLATES[m.image+view];$('caseImage').alt=m.label+' · illustrated '+m.choices[view];
  $('trade').textContent=city==='york'&&choice===null?'Choose a response, then read the inquiry.':m.states[view];
  [...$('choices').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===choice)));
  renderRecords()
 }
 function switchCity(){
  if(city===$('city').value)return;
  pause();if(!$('investigator')?.hidden)$('closeAsk')?.click();
  for(const k of [...active.keys()])clear(k);
  city=$('city').value;cityGen+=1;view=0;choice=city==='hk'?0:null;
  window.dispatchEvent(new CustomEvent('drop:city',{detail:{city,gen:cityGen}}));
  document.body.classList.toggle('away',city!=='ny');box.hidden=city==='ny';
  window.pendingDraft=null;
  if(!box.hidden){
   const m=cities[city];
   box.innerHTML='<figure><img id="caseImage"><figcaption>'+m.label+' · Illustrated reconstruction · No simulated depths</figcaption></figure><article><small>'+m.date+'</small><h2>'+m.title+'</h2><strong>'+m.metric+'</strong><small>'+m.unit+'</small><p>'+m.intro+'</p><div id="choices"></div><p id="trade" aria-live="polite"></p><small id="caseCount"></small><div id="caseRecords"></div><p id="caseStatus" role="status"></p><p id="caseFinding"></p><button id="caseAsk">Ask both archives ↗</button></article>';
   $('caseAsk').hidden=!window.localStations;$('caseAsk').onclick=()=>draft(m.question);
   m.choices.forEach((v,i)=>{const b=document.createElement('button');b.textContent=v;b.onclick=()=>{view=choice=i;draw()};$('choices').append(b)});
   draw();
  }
  window.dispatchEvent(new Event('resize'));window.scrollTo(0,0);$('city').focus({preventScroll:true});
 }
 $('city').onchange=switchCity;
 $('brand').addEventListener('click',e=>{if(city!=='ny'){e.stopImmediatePropagation();$('city').value='ny';switchCity()}},true);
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
 window.atlas={receive,remove,readArchive:k=>{if(Object.hasOwn(cases[city]||{},k))return read(k)},clearArchive:clear,hasRecord:k=>records.has(k)||active.has(k)||errors.has(k),get city(){return city},snapshot:()=>({ok:true,city,choice:cities[city]?.choices[choice]??null,read:[...records.keys()].filter(k=>records.get(k)===city)})};
 mountPeer(getScenario)
}
