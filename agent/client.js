import {journal} from './journal.mjs';

const by=id=>document.getElementById(id);
const scene=window.dropScene,panel=by('investigator'),opener=by('askDrop');
function openPanel(open){
 panel.hidden=!open;opener.setAttribute('aria-expanded',String(open));
 if(open){scene?.pause();if(scene)refresh();by('closeAsk').focus({preventScroll:true})}else opener.focus({preventScroll:true});
}
opener.onclick=()=>openPanel(panel.hidden);
by('closeAsk').onclick=()=>openPanel(false);
by('links')?.addEventListener('click',()=>{if(!panel.hidden)openPanel(false)},true);
addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.stopImmediatePropagation();openPanel(false)}},true);
const recordNames={street:'Street',bay:'Bay',rain:'Rain',drain:'Inlets'};
const permissions=new Map(),stations=Object.entries(window.localStations||{});
function note(key,state){
 if(!by('audit'))return;
 by('audit').textContent=recordNames[key]+' · '+state;
}
function render(){
 by('permissions').replaceChildren(...Array.from(permissions,([id,status])=>{
  const b=document.createElement('button');
  b.textContent=recordNames[id]+' ×';b.title=status+' · withdraw access and clear chat';
  b.ariaLabel='Withdraw '+recordNames[id];b.onclick=()=>scene.remove(id);return b;
 }));
}
let refresh=()=>{};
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
  result.replaceChildren(top,strip,(r.assumptions||'')+(change?' Cell '+change.cell+' · '+change.beforeCm+' → '+change.afterCm+' cm at '+change.time:'')+(r.nearestInlet?' · '+r.nearestInlet.id+' · '+r.nearestInlet.metres+' m from '+r.distanceFrom:''));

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
  by('readAll').textContent=a.pending.length?'Reading…':a.active.length===4?'4 of 4 records':'Read 4 sites · no AI';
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
}
async function mount(){
 const status=by('assistStatus');
 try{
  const {boot}=await import('./runtime/index.js');
  const {engine}=await boot('#agent-app',{originUrl:location.origin,sandboxWorkerUrl:new URL('/runtime/sandbox-worker.js',location.href).href});
  // Mark the actual controls once the runtime has mounted. The local command is separate.
  for(const [id,role] of [['ns-input','input'],['ns-send','send'],['ns-key','key'],['ns-apply','key-save']]){
   const control=by(id);
   if(control)control.dataset.agentCheck=role;
  }
  status.hidden=true;
  // A shortcut to the official settings form. Never read or copy the visitor's key.
  const log=journal(engine,stations);
  if(engine.publisherFundedLLM){
   panel.querySelector('.ai-copy').textContent='Guest AI · Gemini. Public case questions and tool results go to Google through One Drop. Trial caps lifted for judging. Google provider limits still apply. One investigation uses several requests. No personal details. Your own key goes directly to your provider.';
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
  const prompts=document.createElement('div');
  prompts.id='investigateFour';
  const starter=document.createElement('button');
  starter.id='jointQuestion';
  starter.textContent='Ask all 4 archives';
  const hint=document.createElement('span');
  hint.textContent='Draft only · review before sending';
  const compare=document.createElement('button');
  compare.id='stormQuestion';compare.textContent='Compare 2023';
  prompts.append(starter,compare,hint);
  by('agent-app').querySelector('[data-ns-slot="chat"]').before(prompts);
  const question='Investigate Queens on 20 Sep 2024. Ask City Records, Water, Atmosphere and Infrastructure together in one parallel batch. Archives only. In English, cite each archive and report the sampled 84th St peak and time, bay peak with datum, time and sampling interval, daily JFK precipitation and inlet count. How many seconds apart were the peaks? Can this prove a specific backflow route or blockage?';
  const input=by('ns-input');
  const draft=question=>{
   if(!input.value.trim()){
    input.value=question;
    input.dispatchEvent(new Event('input',{bubbles:true}));
   }
   input.scrollIntoView({block:'center'});input.focus({preventScroll:true});
   if(input.value===question)input.setSelectionRange(0,0)
  };
  function loadDraft(){
   if(!window.pendingDraft)return;
   openPanel(true);draft(window.pendingDraft);
   if(input.value!==window.pendingDraft)hint.textContent='Existing draft kept. Clear it and try again.';
   window.pendingDraft=null;
  }
  addEventListener('drop:draft',loadDraft);loadDraft();
  starter.onclick=()=>draft(question);
  compare.onclick=()=>draft('Compare 29 Sep 2023 with 20 Sep 2024. In one parallel batch, ask City Records, Water and Atmosphere about both dates. Cite the sampled street maxima, the morning bay windows and daily JFK precipitation. Why is rainfall alone inconclusive? Do not change the scene.');
  input.addEventListener('input',()=>{hint.textContent=input.value.trim()?'Review your draft · Send to start':'Draft only · review before sending'});
  const syncPerms=()=>window.dispatchEvent(new Event('drop:network-sync'));
  window.dropHasAiPerm=k=>permissions.has(k);
  window.dropAiPermCount=()=>permissions.size;
  let activeTurnCity=null,activeTurnStale=false;
  window.dropTurnCityStale=()=>activeTurnStale;
  engine.trace.addEventListener('event',({detail:e})=>{
   if(e.kind==='run'&&e.phase==='start'){activeTurnCity=window.atlas?.city||'ny';activeTurnStale=false}
   if(e.kind==='run'&&e.phase==='end'){activeTurnCity=null;activeTurnStale=false}
  });
  addEventListener('drop:city',e=>{
   if(by('ns-newchat')?.disabled&&activeTurnCity&&e.detail?.city!==activeTurnCity){
    activeTurnStale=true;
    for(const b of panel.querySelectorAll('.ns-consent [data-d="decline"]'))b.click();
   }
  });
  const ask=engine.onConsent;
  engine.onConsent=async info=>{
   if(activeTurnStale)return 'decline';
   const id=stations.find(([,o])=>new URL(o).host===info.peerOrigin)?.[0];
   if(!id||info.kind!=='network')return 'decline';
   if(panel.hidden)openPanel(true);
   // Show the whole proposed request, even if the default card would truncate it.
   log.step('ask',id);
   const decision=ask(info);
   panel.querySelector('[data-ns-slot=chat]')?.scrollIntoView({block:'nearest'});
   const line=[...panel.querySelectorAll('.ns-consent-req')].at(-1);
   if(line&&info.requestText)line.textContent=info.requestText;
   const value=await decision;
   if(activeTurnStale){log.step('deny',id);return 'decline'}
   if(value==='allow'||value==='always'){
    log.step('allow',id);permissions.set(id,value);render();syncPerms();note(id,'Approved · awaiting a record');
   }else{log.step('deny',id);note(id,'Declined · no new record requested')}
   return value;
  };
  addEventListener('message',e=>{
   if(e.data?.type!=='drop:archive')return;
   const key=e.data.key;
   if(activeTurnStale||!log.canRead(key)||!permissions.has(key)||e.origin!==window.localStations[key]){
    if(e.ports.length===1){try{e.ports[0].postMessage(false);e.ports[0].close()}catch{}}
    return;
   }
   const bridge=[...document.querySelectorAll('iframe')].some(f=>f.contentWindow===e.source&&f.src===e.origin+'/bridge/action-bridge.html');
   if(!bridge||e.ports.length!==1)return;
   const accepted=e.data.payload?.caseId?window.atlas.receive(key,e.data.payload):scene.receive(key,e.data.payload);
   e.ports[0].postMessage(accepted);e.ports[0].close();
   log.step(accepted?'record':'fail',key);
   if(accepted)note(key,e.data.payload?.caseId?'Verified · see city file':'Read verified · see Records');
  });
  addEventListener('drop:withdraw',e=>{
   const key=e.detail;
   if(!permissions.delete(key))return;
   log.step('withdraw',key);
   engine.consent.delete(new URL(window.localStations[key]).host);render();syncPerms();
   // A pending tool or model reply may still include the old record. Tear down the
   // page if a turn is in flight. At rest, clear conversational memory in place.
   if(by('ns-newchat').disabled){location.reload();return}
   by('ns-newchat').click();note(key,'Withdrawn · chat cleared. Prior requests cannot be recalled.');
  });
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
 (window.requestIdleCallback||setTimeout)(start,{timeout:650});
}else await mount();
