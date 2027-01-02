import {journal,mountLedger,guidedRunner,explicitLookup,sensitivity,order} from './journal.mjs';
import * as guardrails from './claim-guard.mjs';

const by=id=>document.getElementById(id);
const scene=window.dropScene,panel=by('investigator'),opener=by('askDrop');
// Only the live, authorized frame handler below can deliver a city receipt.
const receiveCase=window.atlas?.takeArchiveReceiver?.();
function openPanel(open){
 panel.hidden=!open;opener.setAttribute('aria-expanded',String(open));
 if(open){
  if(scene&&!by('network').hidden)by('netClose').click();
  panel.scrollTop=0;scene?.pause();if(scene)refresh();by('closeAsk').focus({preventScroll:true})}else opener.focus({preventScroll:true});
}
opener.onclick=()=>openPanel(panel.hidden);
by('closeAsk').onclick=()=>openPanel(false);
by('links')?.addEventListener('click',()=>{if(!panel.hidden)openPanel(false)},true);
addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.stopImmediatePropagation();openPanel(false)}},true);
const recordNames={street:'Street',bay:'Bay',rain:'Rain',drain:'Inlets'};
const archiveLabel=id=>window.atlas?.city==='hk'?({street:'Street',bay:'Storage',rain:'Rain',drain:'Drains'})[id]:recordNames[id];
const permissions=new Map(),stations=Object.entries(window.localStations||{});
function note(key,state){
 if(!by('audit'))return;
 by('audit').textContent=archiveLabel(key)+' · '+state;
}
function render(){
 by('permissions').replaceChildren(...Array.from(permissions,([id,status])=>{
  const b=document.createElement('button');
  b.textContent=archiveLabel(id)+' ×';b.title=status+' · withdraw access and clear chat';
  b.ariaLabel='Withdraw '+archiveLabel(id);b.onclick=()=>scene.remove(id);return b;
 }));
}
let refresh=()=>{};
// Begin scene-only controls
if(scene){
 const {parseQuick}=await import('./quick.mjs');
 const result=by('sceneResult');
 function report(r){
  result.hidden=false;
  if(by('localTools'))by('localTools').open=true;
  if(!r.ok){result.textContent=r.reason;return}
  const top=document.createElement('b');
  top.textContent=r.time+' EDT · Simulated cm vs reference';
  const strip=document.createElement('div');strip.className='diff-row';
  for(const row of r.rows){
   const block=document.createElement('div'),label=document.createElement('small'),v=document.createElement('strong'),d=document.createElement('span');
   block.classList.toggle('largest',r.largest.includes(row.label));label.textContent=row.label;
   v.textContent=row.afterCm.toFixed(1);d.textContent=(row.deltaCm>0?'+':'')+row.deltaCm.toFixed(1);
   block.append(label,v,d);strip.append(block);
  }
  const change=r.selectedChange;
  result.replaceChildren(top,strip);
  if(change){
   const line=document.createElement('div');
   line.id='cellComparison';
   const signed=n=>(n>0?'+':'')+n.toFixed(1);
   const label=change.matchesReferenceExceptDrain?'Storm at '+r.settings.drain+'% drainage':'New scenario';
   line.textContent='Cell '+change.cell+' at '+change.time+' EDT · model only\n'+
    'Previous settings ('+change.priorSettings.drain+'% drainage) · '+change.beforeCm.toFixed(1)+' cm\n'+
    'Storm at 65% drainage · '+change.referenceCm.toFixed(1)+' cm\n'+
    label+' · '+change.afterCm.toFixed(1)+' cm ('+signed(change.deltaFromReferenceCm)+' cm vs storm)';
   if(change.onlyDrainChanged)line.textContent+='\nDrainage change '+change.priorSettings.drain+'% → '+r.settings.drain+'% · '+signed(change.deltaFromPriorCm)+' cm vs previous';
   result.append(line);
  }
  result.append((r.assumptions||'')+(r.nearestInlet?' · '+r.nearestInlet.id+' · '+r.nearestInlet.metres+' m from '+r.distanceFrom:''));

 }
 function evidence(){
  const a=scene.archives();
  by('highlights').hidden=!a.active.length&&!a.failed.length;
  by('caseTitle').textContent=a.heading;
  by('stormCase').hidden=!a.comparison;by('stormSummary').textContent=a.comparison||'';
  const samples=[];
  for(const [id,{at,value}] of Object.entries(a.readings)){
   samples.push((id==='street'?'84th · ':'Bay · ')+value.toFixed(2)+(id==='street'?' cm':' m NAVD88')+' at '+at)
  }
  if(a.active.includes('rain'))samples.push('JFK · trace over the day');
  if(a.active.includes('drain'))samples.push('DEP · 10 mapped inlets');
  by('liveSamples').textContent=(samples.length?'Archive · nearest samples and fixed records\n':'')+samples.join('\n');
  by('caseLimit').textContent=a.detail+(a.failed.length?' Unavailable · '+a.failed.map(id=>recordNames[id]).join(', '):'');
  by('readAll').textContent=a.pending.length?'Reading '+a.active.length+'/4…':a.active.length===4?'4 of 4 records':a.failed.length?'Retry missing · no AI':'Read 4 sites · no AI';
  by('readAll').disabled=!!a.pending.length||a.active.length===4
 }
 refresh=()=>{if(!result.hidden)report(scene.read());evidence()};
 by('readAll').onclick=scene.connectAll;
 addEventListener('drop:evidence',evidence);
 addEventListener('drop:tick',()=>{if(!panel.hidden)refresh()});
 by('sceneForm').onsubmit=e=>{
  e.preventDefault();const input=by('sceneCommand'),p=parseQuick(input.value);
  if(!p.ok)return report({ok:false,reason:'Check the command. Try “10:54 shift +60 86th cutaway”. Use steps of 5.'});
  const r=scene.set(p.args);if(!r.ok)report(r);
 };
 for(const b of panel.querySelectorAll('[data-example]'))b.onclick=()=>{by('sceneCommand').value=b.dataset.example;by('sceneForm').requestSubmit()};
 by('undoDrop').onclick=()=>report(scene.undo());
 by('goRecords').onclick=()=>{openPanel(false);by('links').click()};
 addEventListener('drop:scene',e=>report(e.detail));
 by('sceneTools').dataset.ready='true';
 const early=by('earlyComposer');
 if(early)early.retrySetup=()=>mount();
}
async function mount(){
 const status=by('assistStatus');
 try{
  const {boot,wireDiscovery}=await import('./runtime/index.js');
  const {engine}=await boot('#agent-app',{originUrl:location.origin,sandboxWorkerUrl:new URL('/runtime/sandbox-worker.js',location.href).href});
  // Mark the actual controls once the runtime has mounted. The local command is separate.
  for(const [id,role] of [['ns-input','input'],['ns-send','send'],['ns-key','key'],['ns-apply','key-save']]){
   const control=by(id);
   if(control)control.dataset.agentCheck=role;
  }
  status.hidden=true;
  // A shortcut to the official settings form. Never read or copy the visitor's key.
  const log=journal(engine,stations,scene?null:await import('./record.js'));
  guardrails.reviewAnswers(engine,log?.verifiedRows,()=>scene&&window.atlas.city==='ny'&&
   (log.localDecline()?'water-declined':['deny','fail','withdraw'].includes(log.state('bay'))),(q,t)=>log.report(q,t,window.atlas?.city),()=>scene?window.dropPeer?.take(()=>log.snapshot()):null);
  if(engine.publisherFundedLLM){
   panel.querySelector('.ai-copy').textContent='Guest AI · Google Gemini receives questions and tool results via One Drop. No personal details. Trial caps lifted for judging. Provider limits apply. Your key goes directly to your provider.';
  }else if(engine.byokKey&&engine.byokKey!=='demo'){
   panel.querySelector('.ai-copy').textContent='Your saved provider receives your messages and tool results. Archive requests require permission. Do not send personal information.';
  }else if(!engine.byokKey||engine.byokKey==='demo'){
   const shortcut=document.createElement('button');
   shortcut.id='geminiSetup';shortcut.type='button';shortcut.textContent='Gemini · Google AI Studio  ↗';
   shortcut.setAttribute('aria-controls','ns-key');
   shortcut.onclick=()=>{
    const key=by('ns-key');
    if(!key)return;
    const disclosure=key.closest('details');
    if(disclosure)disclosure.open=true;
    key.scrollIntoView({block:'center'});key.focus({preventScroll:true});
   };
   const copy=panel.querySelector('.ai-copy');
   copy.before(shortcut);
   copy.textContent='Google is the default provider. Your selected provider receives questions and tool results. Use a separate profile for saved settings.';
  }
  by('ns-apply').addEventListener('click',()=>{
   const st=scene?.save();
   try{sessionStorage.setItem('drop:settings',JSON.stringify(st||{}))}catch{}
  },true);
  try{
   const prior=sessionStorage.getItem('drop:settings');sessionStorage.removeItem('drop:settings');
   if(prior){
    openPanel(true);const saved=JSON.parse(prior);if(scene&&Object.keys(saved).length)scene.resume(saved);
    by('ns-input').scrollIntoView({block:'nearest'});by('ns-input').focus();
   }
  }catch{}
  if(!scene)return;
  // Resolve the last dependency before taking ownership of per-city drafts.
  const {bindCellReports}=await import('./site-actions.js');
  const chat=by('agent-app').querySelector('[data-ns-slot="chat"]');
  chat.after(by('sceneTools'));
  const app=by('agent-app');
  app.append(app.querySelector('[data-ns-slot="header"]'));
  const prompts=document.createElement('div');
  prompts.id='investigateFour';
  const starter=document.createElement('button');
  starter.id='jointQuestion';
  starter.textContent='Draft a 4-site question';
  const hint=document.createElement('span');
  hint.textContent='Draft only · review before sending';
  const compare=document.createElement('button');
  compare.id='stormQuestion';compare.textContent='Compare 2023';
  prompts.append(starter,compare,hint);
  // This notice must stay visible when the New York shortcuts are hidden.
  const cityNotice=document.createElement('p');
  cityNotice.id='cityNotice';cityNotice.setAttribute('role','status');
  by('agent-app').before(cityNotice);
  by('agent-app').querySelector('[data-ns-slot="chat"]').before(prompts);
  const question='Could the bay explain the Beach 84th flood on 20 Sep 2024? Ask City Records, Water, Atmosphere and Infrastructure. Cite both peaks, times, gap in seconds, datum, sampling interval, JFK rain and inlet count. What remains unknown?';
  by('openInquiry').hidden=by('leadAI').hidden=false;
  const openQuestion='Which peaked first before 10 am in Queens on 20 Sep 2024, the street or the bay? How far apart were the readings?';
  by('openInquiry').onclick=()=>{
   openPanel(true);
   if(!newChat.disabled&&city==='ny')draft(openQuestion);
  };
  const waterQuestion='Request Water again, only Water. Can you establish the exact gap between the peaks?';
  let challenge=false,waterDraft=false,guided=false,activePlan,fieldDraft,cityDraft,guideTransfers;
  let submittedCase,caseDecision;
  log.caseDecision=text=>{if(submittedCase&&!activeTurnStale)caseDecision=text};
  by('leadAI').onclick=()=>{
   openPanel(true);
   const empty=!input.value.trim();
   draft(question);
   if(empty&&city==='ny'){
    guided=true;
    hint.textContent='1 · Send and review access. 2 · Omit one reading locally. 3 · Remove Water to test what can still be proved.';
   }
  };
  by('askEvidence').onclick=()=>{openPanel(true);draft('Compare the street and bay peak times in Queens on 20 Sep 2024 using City Records and Water. Why does the sampling interval matter? Can we tell whether water flowed back into the street?')};
  const input=by('ns-input');
  const review=document.createElement('div');
  review.id='draftPreview';review.hidden=true;
  input.placeholder='Ask a question…';
  input.setAttribute('aria-label','Your question');
  input.parentElement.before(review);
  function previewDraft(){
   const value=input.value.trim();
   review.hidden=value.length<42;
   review.textContent=review.hidden?'':value;
   if(cityDraft&&value===cityDraft.question&&cityDraft.city===city){
    hint.textContent='Four archives in parallel · edit to let AI choose the sources.';
    return;
   }
   if(waterDraft&&value===waterQuestion){
    hint.textContent='Water only · review access directly. Edit for open planning.';
    return;
   }
   if(fieldDraft&&value===fieldDraft.question){
    hint.textContent='Apply one reversible change, then ask Rain and Inlets together. Edit for open planning.';
    return;
   }
   if(city==='ny'&&explicitLookup(value)&&!window.dropPeer?.label()){
    hint.textContent='City Records + Infrastructure · two agents in parallel, local calculation.';
    return;
   }
   hint.textContent=value?(guided&&value===question?'Four reads first · agents suggest a test. Edit for open planning.':'Agent picks sources · review before sending'):'Draft only · review before sending';
  }
  const drafts=new Map();
  const newChat=by('ns-newchat'),send=by('ns-send');
  let city=window.atlas.city,activeTurnStale=false;
  const selection=document.createElement('div');
  selection.id='choosingArchives';selection.hidden=true;selection.setAttribute('role','status');
  by('turnProgress').before(selection);
  // A model tool receipt can be shown alongside the separately checked
  // historical evidence, even when the archive guard removes generated numbers.
  const checked=log.report;
  log.report=(q,t,where)=>{
   const model=window.atlas.takeModel();
   if(where==='hk'&&submittedCase&&!activeTurnStale){
    const data=log.snapshot(),s=submittedCase;
    const answer=checked(q,t,where);
    if(!['rain','drain','street','bay'].every(id=>data.records[id]?.caseId==='hk'))return answer;
    const v=s.settings;
    const comparison='Model at send time · '+s.place+' · cell '+s.cell+' · '+s.time+'\nNo tank '+s.noTankCm+' cm → with tank '+s.withTankCm+' cm. '+
     (s.affectedByDiversion?'Only incoming runoff can be diverted.':'No tank connection is assumed here.')+
     (s.noTankCm===s.withTankCm?' No difference at this minute at the displayed precision.':'')+
     ' Assumed '+v.area+' ha, '+v.diversion+'% diverted, '+(v.useGauges?(v.burst?'front-loaded':'even'):'idealized')+' rain. Simulated depths only.';
    const surveyed=window.atlas.surveyFor(data.records.street.record,s.cell);
    return [comparison,caseDecision,answer,surveyed].filter(Boolean).join('\n\n');
   }
   if(!model||model.city!==where||activeTurnStale)return checked(q,t,where);
   const archive=log.snapshot().requests.length?checked(q,t,where)||t:'';
   const tag={read:'Current',compare:'Preview only',set:'Applied',undo:'Undone'}[model.method];
   const label='Hong Kong';
   const row=tag+' · '+label+' simulation · '+model.place+' · cell '+model.cell+' · '+model.time+'\n'+
    model.depthCm+' cm modeled · '+model.referenceCm+' cm reference at this minute. No tank '+model.noTankCm+' cm → with tank '+model.withTankCm+' cm.';
   return [row,archive].filter(Boolean).join('\n\n');
  };
  const runTurn=engine.runTurn.bind(engine);
  engine.runTurn=async(q,options)=>{
   window.atlas.takeModel();
   const field=fieldDraft?.question===q?fieldDraft:null;
   fieldDraft=null;
   if(field&&(sample!==field||field.applied||city!=='ny'||activeTurnStale||engine.agentRunner||window.dropPeer?.label()))
    throw Error('The scene or question changed. Reopen the cell to review a new test.');
   const lookup=!field&&city==='ny'&&!engine.agentRunner&&!activeTurnStale&&!window.dropPeer?.label()&&explicitLookup(q);
   // The button arms exactly one turn. Typing (even restoring the original
   // text), switching city, attaching a reading or clearing chat disarms it.
   const waterOnly=waterDraft&&q===waterQuestion&&city==='ny'&&!field&&!activeTurnStale&&
    !engine.agentRunner&&!window.dropPeer?.label();
   waterDraft=false;
   if(waterOnly&&(permissions.has('bay')||engine.consent.has(new URL(window.localStations.bay).host)))
    throw Error('Water access changed. Remove Water again before this check.');
   const caseCity=cityDraft?.city===city&&city!=='ny'&&q===cityDraft.question&&q===window.atlas.archiveQuestion&&
    !field&&!activeTurnStale&&!engine.agentRunner&&!window.dropPeer?.label()?city:null;
   caseDecision=null;
   submittedCase=caseCity==='hk'?window.atlas.snapshot():null;
   cityDraft=null;
   const usePlan=!!caseCity||waterOnly||!!field||lookup||guided&&q===question&&city==='ny'&&!engine.agentRunner;
   guided=false;
   log.route(usePlan,waterOnly);
   if(!usePlan){
    selection.textContent='Agent checking which sources can answer…';
    selection.hidden=city!=='ny';
    try{return await runTurn(q,options)}finally{selection.hidden=true}
   }
   const previous=engine.agentRunner;
   // Only the unedited guide requests an early file transfer. A remembered
   // SDK permission alone does not opt into this different timing.
   guideTransfers=!waterOnly&&!field&&!lookup&&wireDiscovery?new Set():null;
   engine.agentRunner=activePlan=guidedRunner(window.localStations,log,()=>city===(caseCity||'ny')&&!activeTurnStale&&!options?.signal?.aborted,field,lookup,waterOnly,caseCity);
   try{
    const result=await runTurn(q,options);
    // Undo and navigation remain available while the archives answer.
    // A completed trial is historical if that exact projection is gone.
    return field&&result?{...result,fieldTrial:sample===field&&field.applied?'current':'past'}:result;
   }
   finally{guideTransfers=null;activePlan=null;engine.agentRunner=previous}
  };
  newChat.addEventListener('click',()=>{waterDraft=guided=false;cityDraft=fieldDraft=null});
  const setInput=text=>{
   input.value=text;
   input.dispatchEvent(new Event('input',{bubbles:true}));
  };
  function describeCity(){
   const label=by('city').selectedOptions[0].textContent;
   panel.querySelector('.ask-title h2').textContent=label+' · Investigation';
   const intro=by('ns-msgs').firstElementChild;
   if(intro)intro.textContent={
    ny:'Ask your own question or edit a draft. Press Send, then choose which archives can answer. Reading the records yourself gives AI no access.',
    hk:'Ask about Wong Tai Sin. Try comparing the tank with no storage at your current location.',
   }[city];
  }
  describeCity();
  const draft=question=>{
   if(!input.value.trim()){
    setInput(question);
   }
   if(!activeTurnStale)cityNotice.textContent=input.value!==question?'Your draft was kept. Clear it to use the suggestion.':'';
   input.scrollIntoView({block:'nearest'});input.focus({preventScroll:true});
   if(input.value===question)input.setSelectionRange(0,0)
  };
  const projection=document.createElement('div');
  projection.id='localProjection';projection.hidden=true;projection.setAttribute('role','status');
  prompts.before(projection);
  let sample;
  function clearProjection(){sample=null;projection.hidden=true;projection.replaceChildren()}
  function showProjection(v,stage){
   const heading=document.createElement('b'),detail=document.createElement('div');
   heading.textContent=stage+' · cell '+v.cell+' · '+v.time+' EDT';
   detail.textContent=v.line;
   projection.replaceChildren(heading,detail);projection.hidden=false;
  }
  addEventListener('drop:scene',({detail:r})=>{
   if(!sample||city!=='ny')return;
   const c=r.selectedChange;
   if(!c||r.cell!==sample.cell||r.time!==sample.time||r.settings.drain!==sample.drain||
      (sample.mode==='storm'?!c.matchesReferenceExceptDrain:!c.onlyDrainChanged))return clearProjection();
   sample.applied=true;sample.actual=r.settings;
   showProjection(sample,'Applied locally');
  });
  newChat.addEventListener('click',clearProjection);
  addEventListener('drop:city',clearProjection);
  input.addEventListener('input',()=>{if(sample&&input.value!==sample.question&&(!newChat.disabled||input.value.trim()))clearProjection()});
  // A scene commit emits a clock tick before its change receipt. Recheck
  // at the end of this synchronous update, after the expected settings change.
  addEventListener('drop:tick',()=>{if(sample)queueMicrotask(checkProjection)});
  function checkProjection(){
   if(!sample||city!=='ny')return;
   const r=scene.read();
   const expected=sample.applied?sample.actual:sample.settings;
   if(r.cell!==sample.cell||r.time!==sample.time||expected&&Object.keys(expected).some(k=>r.settings[k]!==expected[k]))clearProjection();
  }
  function loadDraft(){
   if(!window.pendingDraft)return;
   const wasEmpty=!input.value.trim();
   openPanel(true);draft(window.pendingDraft);
   if(wasEmpty&&city!=='ny'&&input.value===window.pendingDraft&&input.value===window.atlas.archiveQuestion){
    cityDraft={city,question:input.value};previewDraft();
   }
   if(input.value===window.pendingDraft&&window.pendingProjection&&city==='ny'){
    sample={...window.pendingProjection,question:input.value};
    if(wasEmpty&&!sample.applied){fieldDraft=sample;previewDraft()}
    showProjection(sample,sample.applied?'Applied locally':'Local preview · model only');
    panel.scrollTop=0;
   }
   window.pendingProjection=null;
   if(!activeTurnStale)cityNotice.textContent=input.value!==window.pendingDraft?'Your draft was kept. Clear it to use the suggested question.':'';
   window.pendingDraft=null;
  }
  starter.onclick=()=>draft(question);
  compare.onclick=()=>draft('Compare 29 Sep 2023 with 20 Sep 2024. Ask City Records, Water and Atmosphere about both dates. Cite the sampled street maxima, the corresponding bay windows and daily JFK precipitation. Why is rainfall alone inconclusive? Do not change the scene.');
  input.addEventListener('input',()=>{
   if(waterDraft){challenge=false;guide()}
   waterDraft=guided=false;cityDraft=fieldDraft=null;
   if(!activeTurnStale)cityNotice.textContent='';
   previewDraft();
  });
  const syncPerms=()=>window.dispatchEvent(new Event('drop:network-sync'));
  window.dropHasAiPerm=k=>permissions.has(k)||log.state(k)==='ask';
  window.dropAiPermCount=()=>stations.filter(([k])=>window.dropHasAiPerm(k)).length;
  // The official runtime appends history before it finishes painting a turn.
  // Discard that history *after* the UI goes idle, before accepting more input.
  window.dropTurnCityStale=()=>activeTurnStale;
  bindCellReports(engine,()=>city==='ny'&&!activeTurnStale);
  wireDiscovery?.(engine,id=>!activeTurnStale&&permissions.has(id)&&log.canRead(id),window,(id,sample,turn)=>{
   if(city==='ny'&&!activeTurnStale&&engine.agentRunner===activePlan&&activePlan&&permissions.has(id))
    log.preview(id,sample,turn);
  },(id,stage,turn)=>{if(!activeTurnStale&&permissions.has(id))log.recover(id,turn)},
   id=>!activeTurnStale&&engine.agentRunner===activePlan&&guideTransfers?.delete(id)&&city);
  function resetConversation(){
   engine.consent.clear();
   permissions.clear();render();syncPerms();
   by('audit').textContent='';
   if(newChat.disabled){
    activeTurnStale=true;
    panel.classList.add('leaving-case');
    cityNotice.textContent='Finishing the previous request. Its answer will be discarded. You can edit your next question now.';
    send.disabled=true;
    for(const b of panel.querySelectorAll('.ns-consent [data-d="decline"],.ns-action-window [data-d="cancel"]'))b.click();
    return;
   }
   newChat.click();
   if(activeTurnStale)send.disabled=false;
   activeTurnStale=false;
   panel.classList.remove('leaving-case');
   cityNotice.textContent='';
  }
  // The measured value stays out of the editable text and native undo history.
  const attachment=document.createElement('div');
  attachment.id='attachedReading';attachment.hidden=true;
  const value=document.createElement('span'),detach=document.createElement('button');
  detach.type='button';detach.textContent='Detach';attachment.append(value,detach);
  input.parentElement.before(attachment);
  function showReading(){
   const label=window.dropPeer?.label();
   attachment.hidden=!label;value.textContent=label?'Send with this question · '+label:'';
  }
  detach.onclick=()=>{window.dropPeer?.cancelDraft();input.focus()};
  newChat.addEventListener('click',()=>window.dropPeer?.cancelDraft());
  input.addEventListener('input',()=>{if(!input.value.trim())window.dropPeer?.cancelDraft()});
  addEventListener('drop:attachment',showReading);
  addEventListener('drop:supplement-removed',({detail:{pending}})=>{
   if(city!=='ny'&&pending)drafts.delete('ny');
   if(city==='ny'){
    const retained=pending?'':input.value;
    resetConversation();setInput(retained);
   }
   clearProjection();showReading();
  });
  // Keep manual recovery separate from chat history and AI permissions.
  const fallback=document.createElement('div');
  fallback.id='recordFallback';
  prompts.before(fallback);
  function recovery(){
   fallback.replaceChildren();
   if(activeTurnStale||newChat.disabled)return;
   const scope=city;
   const loaded=city==='ny'?scene.archives().active:window.atlas.snapshot().read;
   for(const row of panel.querySelectorAll('#turnProgress [data-state=fail]')){
    const id=row.dataset.archive;
    if(!permissions.has(id))continue;
    if(loaded.includes(id)){
     const manual=document.createElement('span');
     manual.textContent=row.querySelector('b').textContent+' is in Records only. The original AI answer still excludes it.';
     fallback.append(manual);continue;
    }
    if(!fallback.childElementCount){
     const label=document.createElement('span');
     label.textContent='A record is missing. Try reading it directly without AI. The original answer stays unchanged.';
     fallback.append(label);
    }
    const button=document.createElement('button');
    button.type='button';
    button.textContent='Read '+row.querySelector('b').textContent+' ↗';
    button.onclick=()=>{
     if(scope!==city||newChat.disabled||activeTurnStale||!permissions.has(id)||!button.isConnected)return;
     openPanel(false);
     if(city==='ny'){
      by('links').click();
      scene.readArchive(id);
      by('allow-'+id).focus();
     }else{
      window.atlas.readArchive(id);
      by('caseRecords').querySelector('[data-archive="'+id+'"]')?.focus();
     }
    };
    fallback.append(button);
   }
  }
  newChat.addEventListener('click',recovery);
  addEventListener('drop:city',()=>fallback.replaceChildren());
  addEventListener('drop:evidence',recovery);
  addEventListener('drop:network-sync',recovery);
  new MutationObserver(()=>{
   previewDraft();
   if(activeTurnStale&&!newChat.disabled)resetConversation();
   recovery();
  }).observe(newChat,{attributes:true,attributeFilter:['disabled']});
  input.addEventListener('keydown',e=>{
   // A held key that confirmed composition in the draft must not send on repeat.
   if(e.key==='Enter'&&(activeTurnStale||e.repeat)){e.preventDefault();e.stopImmediatePropagation()}
  },true);
  addEventListener('drop:city',e=>{
   if(city===e.detail.city)return;
   selection.hidden=true;
   submittedCase=null;caseDecision=null;cityDraft=null;drafts.set(city,input.value);
   city=e.detail.city;
   describeCity();resetConversation();setInput(drafts.get(city)||'');
  });
  // The comparison is earned by this turn's two replies, never by manual reads.
  const proof=document.createElement('div');
  proof.id='proofStep';proof.hidden=true;
  const caption=document.createElement('span'),action=document.createElement('button');
  action.type='button';action.id='testWithdrawal';action.textContent='Remove Water & clear chat';
  const omit=document.createElement('button'),change=document.createElement('div');
  omit.type='button';omit.id='omitInChat';omit.hidden=true;
  change.id='omissionResult';change.hidden=true;change.setAttribute('role','status');
  omit.setAttribute('aria-controls',change.id);
  function resetOmission(){
   omit.textContent='Omit street high';omit.setAttribute('aria-expanded','false');
   change.hidden=true;change.textContent='';
  }
  resetOmission();
  omit.onclick=()=>{
   if(!change.hidden){resetOmission();return}
   if(newChat.disabled||city!=='ny'||activeTurnStale||omit.hidden)return;
   const v=log.snapshot(),pair=v.pairs.find(p=>p.year===2024);
   if(!pair||!permissions.has('bay')||!permissions.has('street'))return;
   const result=sensitivity(v.records.street,v.records.bay,{station:'street',time:pair.streetTime});
   if(!result)return;
   const scope=document.createElement('small'),shift=document.createElement('strong');
   scope.textContent='08:30–13:30 EDT · Local copy without '+pair.streetTime;
   shift.textContent=order(result.original)+' → '+order(result.trial);
   change.replaceChildren(scope,shift,(result.ties.street.length>1?'Tied highs use the earlier time. ':'')+
    'Timing alone cannot prove a cause. Remove Water to test the limit.');
   change.hidden=false;omit.textContent='Restore reading';omit.setAttribute('aria-expanded','true');
   proof.scrollIntoView({block:'nearest'});
  };
  proof.append(caption,omit,action,change);prompts.before(proof);
  // Only a named operation can be recommended. The model never supplies a
  // command, tool arguments or a URL to execute from this strip.
  const follow=document.createElement('div');
  follow.id='evidenceFollow';proof.before(follow);
  function nextQuestion(v){
   if(!v.ny||v.requests.some(r=>r.state!=='answer'))return;
   const {street,bay,rain,drain}=v.records;
   let why,prompt,label;
   if(street&&bay&&!rain){
    why='Peak times alone cannot explain rainfall.';
    label='Check rain';
    prompt='What does the daily rainfall record for Queens on 20 Sep 2024 tell us? Could it rule out rain at Beach 84th?';
   }else if(rain&&!drain){
    why='Airport rainfall tells us nothing about blocked inlets.';
    label='Check drainage';
    prompt='Which drainage inlets were mapped near Beach 84th in Queens on 20 Sep 2024? Can their condition be verified?';
   }else return;
   const b=document.createElement('button');
   b.type='button';b.textContent=label+' ↗';b.onclick=()=>{
    if(!newChat.disabled&&!activeTurnStale&&city==='ny'&&b.isConnected)draft(prompt);
   };
   follow.append(why+' ',b);
  }
  const next=document.createElement('details');
  next.id='nextChecks';next.hidden=true;proof.after(next);
  const nextTitle=document.createElement('summary'),choices=document.createElement('div');
  next.append(nextTitle,choices);
  const refute=document.createElement('button');
  refute.id='refute';refute.type='button';refute.textContent='Challenge my conclusion ↗';
  refute.title='Review a draft to test every single omission using two fresh replies';
  refute.hidden=true;next.before(refute);
  refute.onclick=()=>{if(!newChat.disabled&&!activeTurnStale&&city==='ny'&&log.snapshot().pairs.length)draft(log.auditPrompt)};
  const checks={
   timing:['Test one missing sample','Changing one reading can change the order.',()=>{
    openPanel(false);scene.challenge();
   }],
   drainage:['Test drainage here','A mapped inlet tells us nothing about a blockage.',()=>{
    const here=scene.read();
    draft('At cell '+here.cell+' at '+here.time+' EDT, apply the reference storm with district drainage set to 30% and show the cutaway. Compare with 65% at that same cell and minute. Explain the simulated difference and Undo. Do not infer a real blockage.');
   }],
   rainfall:['Compare two storms','One airport total cannot explain a street flood.',()=>compare.click()]
  };
  function showNext(){
   follow.replaceChildren();refute.hidden=next.hidden=true;refute.textContent="Challenge my conclusion ↗";choices.replaceChildren();
   if(city!=='ny'||activeTurnStale||newChat.disabled)return;
   const v=log.snapshot();
   if(!v.ny||v.requests.some(r=>r.state!=='answer'))return;
   nextQuestion(v);
   const ids=[];
   if(v.pairs.some(p=>p.year===2024)){
    ids.push('timing');
    const risk=log.risk();
    if(risk){
     const detail=document.createElement('small');detail.textContent=risk;
     refute.append(detail);refute.hidden=false;
    }
   }
   if(v.records.drain)ids.push('drainage');
   if(v.records.rain&&!v.records.rain.comparison)ids.push('rainfall');
   if(!ids.length)return;
   const ai=ids.includes(log.recommendation());
   if(ai)ids.unshift(...ids.splice(ids.indexOf(log.recommendation()),1));
   nextTitle.textContent=(ai?'Agent suggests · ':'Next check · ')+checks[ids[0]][0];
   for(const id of ids){
    const [label,why,act]=checks[id];
    const b=document.createElement('button');
    b.type='button';b.dataset.followup=id;
    b.textContent=label;const small=document.createElement('small');
    small.textContent=why+(id==='timing'?' Local copy.':' Review draft before sending.');
    b.append(small);
    b.onclick=()=>{if(!newChat.disabled&&!activeTurnStale&&city==='ny'&&choices.contains(b)){next.open=false;act()}};
    choices.append(b);
   }
   next.hidden=false;
  }
  window.dropTestThisTurn=log.test;
  const access=mountLedger(log,proof,()=>city,newChat);
  const finding=document.createElement('section');
  finding.id='answerFinding';finding.className='peakFinding';finding.hidden=true;
  proof.before(finding);
  let removingSource=false;
  newChat.addEventListener('click',()=>{
   if(!removingSource)window.dispatchEvent(new Event('drop:clear-sample'));
  });
  function guide(){
   showNext();
   proof.hidden=true;caption.textContent='';resetOmission();omit.hidden=true;
   scene.showFinding(finding,[]);
   if(city!=='ny'||activeTurnStale)return;
   action.hidden=true;caption.hidden=false;
   if(newChat.disabled){
    if(by('turnProgress').hidden&&!challenge&&[...by('ns-msgs').querySelectorAll('.ns-msg.user')].at(-1)?.textContent===question){
     caption.textContent='Case file · FloodNet recorded 56.01 cm at 10:28:44 EDT. Waiting for the requested archives.';
     proof.hidden=false;
    }
    return;
   }
   if(log.state('street')==='answer'&&log.state('bay')==='answer'&&permissions.has('bay')){
    const pairs=log.snapshot().pairs;
    if(pairs.length){
     scene.showFinding(finding,pairs);
     omit.hidden=!pairs.some(pair=>pair.year===2024)||!permissions.has('street');
     caption.hidden=!finding.hidden;
     for(const pair of pairs){
      const date=document.createElement('b');
      date.textContent=pair.year+(pair.year===2024?' · 08:30–13:30 EDT · ':' · ');
      const order=pair.deltaSeconds<0?'street first':pair.deltaSeconds>0?'bay first':'tie';
      caption.append(date,Math.abs(pair.deltaSeconds)+' seconds apart · '+order+'. ');
     }
     caption.append('6-minute bay sampling cannot establish travel time.');
    }else caption.textContent='Two sources replied. Removing Water clears the conversation.';
    action.hidden=false;proof.hidden=false;
   }else if(challenge&&!permissions.has('bay')){
    caption.textContent=log.state('bay')==='deny'?'Access declined. The gap cannot be verified.':
     log.state('bay')==='fail'?'Water did not return a verified reply. The gap is unknown.':
     'Water removed. Send the draft to review access. Decline for a local explanation or allow one fresh Water check.';
    proof.hidden=false;
   }
  }
  action.onclick=()=>{
   if(newChat.disabled||city!=='ny'||!permissions.has('bay'))return;
   resetOmission();scene.remove('bay');
   challenge=true;
   if(!input.value.trim()){
    draft(waterQuestion);
    waterDraft=input.value===waterQuestion&&!engine.agentRunner&&!window.dropPeer?.label();
    challenge=waterDraft;
    previewDraft();
   }
   else {challenge=false;cityNotice.textContent='Water removed. Your unsent draft has been kept.'}
   guide();
  };
  newChat.addEventListener('click',()=>{challenge=false;guide()});
  addEventListener('drop:city',()=>{waterDraft=challenge=false;guide()});
  const monitor=new MutationObserver(()=>{
   if(!by('turnProgress').hidden)selection.hidden=true;
   guide();
  });
  monitor.observe(newChat,{attributes:true,attributeFilter:['disabled']});
  monitor.observe(by('turnProgress'),{attributes:true,attributeFilter:['hidden']});
  const ask=engine.onConsent;
  engine.onConsent=async info=>{
   if(activeTurnStale)return 'decline';
   const id=stations.find(([,o])=>new URL(o).host===info.peerOrigin)?.[0];
   if(!id||info.kind!=='network')return 'decline';
   if(panel.hidden)openPanel(true);
   // Show the whole proposed request, even if the default card would truncate it.
   log.step('ask',id);syncPerms();
   const decision=ask(info);
   panel.querySelector('[data-ns-slot=chat]')?.scrollIntoView({block:'nearest'});
   const line=[...panel.querySelectorAll('.ns-consent-req')].at(-1);
   const offer=line&&info.requestText&&guideTransfers;
   if(line&&info.requestText)line.textContent=info.requestText+(offer?
    ' Allow to download this public record while connecting. Only verified replies will be used.':'');
   const value=await decision;
   if(activeTurnStale){log.step('deny',id);return 'decline'}
   if(value==='allow'||value==='always'){
    if(offer&&offer===guideTransfers)offer.add(id);
    log.step('allow',id);permissions.set(id,value);render();syncPerms();note(id,'Approved · awaiting a record');
   }else{log.step('deny',id);note(id,'Declined · no new record requested');syncPerms()}
   return value;
  };
  // The runtime appends a fresh one-use frame to the body. Pin its
  // WindowProxy to that run before the first postMessage can arrive.
  const owners=new WeakMap();
  new MutationObserver(entries=>{
   for(const entry of entries)for(const node of entry.addedNodes){
    if(node.tagName!=='IFRAME'||!node.contentWindow||owners.has(node.contentWindow))continue;
    owners.set(node.contentWindow,log.turn());
   }
  }).observe(document.body,{childList:true});
  addEventListener('message',e=>{
   if(e.data?.type!=='drop:archive')return;
   const key=e.data.key;
   if(activeTurnStale||owners.get(e.source)!==log.turn()||!log.canRead(key)||!permissions.has(key)||e.origin!==window.localStations[key]){
    if(e.ports.length===1){try{e.ports[0].postMessage(false);e.ports[0].close()}catch{}}
    return;
   }
   const bridge=[...document.querySelectorAll('iframe')].some(f=>f.contentWindow===e.source&&[e.origin+'/bridge/action-bridge.html',e.origin+'/bridge/action-bridge.html?standby=1'].includes(f.src));
   if(!bridge||e.ports.length!==1)return;
   const receipt=e.data.payload;
   const accepted=!!receipt&&(city==='ny'?!receipt.caseId&&scene.receive(key,receipt):
    receipt.caseId===city&&receiveCase?.(key,receipt));
   e.ports[0].postMessage(accepted);e.ports[0].close();
   if(accepted)log.record(key,receipt);else log.step('fail',key);
   if(accepted)note(key,e.data.payload?.caseId?'Verified · see city file':'Read verified · see Records');
  });
  addEventListener('drop:case-remove',e=>{
   if(e.detail.city===city)withdraw(e.detail.key);
  });
  addEventListener('drop:withdraw',e=>withdraw(e.detail));
  function withdraw(key){
   const before=[...permissions.keys()],hadPair=log.snapshot().pairs.length>0;
   if(!permissions.delete(key)){
    if(log.state(key)==='ask'){
     log.step('withdraw',key);resetConversation();
    }
    return;
   }
   log.step('withdraw',key);
   engine.consent.delete(new URL(window.localStations[key]).host);render();syncPerms();
   // A pending tool or model reply may still include the old record. Tear down the
   // page if a turn is in flight. At rest, clear conversational memory in place.
   if(newChat.disabled){
    if(city==='ny')location.reload();
    else resetConversation();
    return;
   }
   const after=city==='ny'?scene.archives().active:window.atlas.snapshot().read;
   removingSource=true;
   try{newChat.click()}finally{removingSource=false}
   access.removed(key,before,after,hadPair);
   note(key,'Withdrawn · chat cleared. Prior requests cannot be recalled.');
  }
  function ready(early){
   if(early){
    for(const [id,text] of early)drafts.set(id,text);
    if(drafts.has(city))setInput(drafts.get(city));
   }
   addEventListener('drop:draft',loadDraft);
   loadDraft();
  }
  const composer=by('earlyComposer');
  if(composer)composer.finish(input,ready);
  else ready();
 }catch(error){
  status.textContent='Assistant unavailable. The data and scene controls still work.';
  console.error('Assistant startup failed',error);
 }
}
if(window.investigatorOrigin&&stations.length&&window.investigatorOrigin!==location.origin){
 opener.disabled=true;opener.textContent='Preview · AI off';
}else if(scene){
 let started=false;
 const start=()=>{if(!started){started=true;void mount()}};
 opener.addEventListener('click',start);
 start();
}else await mount();
