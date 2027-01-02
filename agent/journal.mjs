import {restrictedClock,windowOrder,cutoffSelection} from './intent.mjs';
import {explicitLookup} from './guided.mjs';
export {sensitivity,order} from './sensitivity.mjs';
export {guidedRunner,explicitLookup} from './guided.mjs';
import {experimentScope,scopeLimit,timingRisk,requestedTest,runTest,explainTest,auditSamples,wantsAudit,auditPrompt} from './sensitivity.mjs';
import {ledger,checkedReport,evidenceText,sections,dates,sources} from './evidence.mjs';
import {advance,canRead,receiptLine,waitStatus} from './progress.mjs';
import {linkify} from './linkify.mjs';
// The answer and chat history keep the entire requested series. Collapse
// only a paragraph with the exact shape of our own dated receipt list.
function foldSeries(bubble){
 for(const p of bubble.querySelectorAll(':scope > p')){
  if(p.querySelector(':not(br)'))continue;
  const [heading,...rows]=p.innerText.split('\n');
  const match=heading.match(/^(?:City Records · Beach 84th|Water · Inwood) · (\d+) (samples through cutoff|条记录，含截止时间)$/);
  if(!match||rows.length<6||rows.length!==Number(match[1])||
     !rows.every(line=>/^\d\d:\d\d:\d\d EDT · -?\d+(?:\.\d+)? (?:cm|m NAVD88)$/.test(line)))continue;
  const zh=match[2].startsWith('条');
  const details=document.createElement('details'),summary=document.createElement('summary');
  details.className='sampleHistory';
  summary.textContent=zh?'展开其余 '+(rows.length-1)+' 条较早记录':'Earlier readings ('+(rows.length-1)+')';
  const earlier=document.createElement('div');
  earlier.textContent=rows.slice(0,-1).join('\n');
  details.append(summary,earlier);
  p.replaceChildren(heading,document.createElement('br'),(zh?'最后一条 · ':'Last · ')+rows.at(-1));
  p.after(details);
 }
}

const ids={city_records:'street',water:'bay',atmosphere:'rain',infrastructure:'drain'};
const labels=sources;
const states={plan:'Queued',ask:'Permission',allow:'Reading…',record:'Summarizing…',answer:'Answered',deny:'Declined',fail:'Unavailable',withdraw:'Withdrawn'};

// Draft suggestions can have Markdown wrappers or a short parenthetical
// explanation. Only a dedicated metadata line may suggest an available check.
export function nextCheck(text){
 const source=String(text);
 let recommendation,marked=false;
 const clean=source.split(/\r?\n/).filter(line=>{
  const token=line.trim().replace(/^[-*+]\s+/,'');
  const marker=token.match(/^[*_\x60]{0,3}NEXT\s*=\s*([a-z][\w-]*?)[*_\x60]{0,3}\s*(?:\([^()\r\n]*\)[*_\x60]{0,3})?[.!]?$/i);
  if(!marker)return true;
  marked=true;
  const id=marker[1].toLowerCase();
  if(['timing','drainage','rainfall'].includes(id))recommendation??=id;
  return false;
 }).join('\n').trim();
 return {clean:marked?clean:source,recommendation,marked};
}

// Always scoped to snapshots of the current, accepted bridge receipts.
// An exploratory read must not change a pending answer, grant or scene.
function receiptDesk(box){
 const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text||'';return n};
 const desk=el('details'),label=el('summary','Inspect readings · local only');
 desk.id='receiptDesk';desk.hidden=true;
 const choose=el('select'),slider=el('input'),value=el('output'),trial=el('button'),note=el('p');
 slider.type='range';slider.min='0';slider.step='1';slider.ariaLabel='Reading number';
 choose.ariaLabel='Inspect archive';trial.type='button';
 desk.append(label,choose,slider,value,trial,note);box.append(desk);
 let active={},turn,omitted=false;
 function show(){
  const id=choose.value,rows=active[id]?.points;
  trial.hidden=slider.hidden=!rows?.length;
  if(!rows?.length){
   slider.removeAttribute('aria-valuetext');
   value.textContent=receiptLine(id,active[id]);
   note.textContent=id==='drain'?'Mapped IDs · '+active[id].ids.join(' · ')+'. A location does not confirm a blockage.':
    'JFK reports the whole day. A trace at the airport does not rule out rain at this street.';
   return;
  }
  const i=Number(slider.value),[at,n]=rows[i];
  slider.style.setProperty('--fraction',100*i/Math.max(rows.length-1,1)+'%');
  value.textContent='#'+(i+1)+' / '+rows.length+' · '+at+' EDT · '+(id==='street'?n.toFixed(2)+' cm':n+' m NAVD88');
  slider.setAttribute('aria-valuetext',value.textContent);
  if(active[id].cutoff){
   trial.hidden=true;
   note.textContent='Only readings within the requested cutoff are shown. Exploring them leaves the answer unchanged.';
   return;
  }
  trial.textContent=omitted?'Restore reading':'Test without this reading';
  const kept=omitted?rows.filter((_,index)=>index!==i):rows;
  const [time,max]=kept.reduce((a,b)=>a[1]>=b[1]?a:b);
  note.textContent=(omitted?'Test copy':'Full archive')+' · highest '+(id==='street'?max.toFixed(2)+' cm':max+' m NAVD88')+' at '+time+' EDT. The AI answer is unaffected.';
 }
 function reset(){
  const points=active[choose.value].points;
  if(!points?.length){show();return}
  slider.max=String(points.length-1);
  slider.value=String(active[choose.value].cutoff?points.length-1:points.reduce((i,p,j)=>points[i][1]>=p[1]?i:j,0));
  omitted=false;show();
 }
 choose.onchange=reset;slider.oninput=()=>{omitted=false;show()};
 trial.onclick=()=>{omitted=!omitted;show()};
 return (records,currentTurn)=>{
  const ids=['street','bay'].filter(id=>records[id]?.points?.length>0);
  if(records.rain?.trace===true)ids.push('rain');
  if(records.drain?.ids?.length)ids.push('drain');
  if(!ids.length){
   active={};turn=null;desk.hidden=true;desk.open=false;choose.replaceChildren();slider.value=slider.max='0';
   slider.removeAttribute('aria-valuetext');value.textContent=trial.textContent=note.textContent='';return;
  }
  const previous=choose.value,keep=turn===currentTurn&&ids.includes(previous)&&active[previous]===records[previous];
  if(keep&&ids.length===Object.keys(active).length&&ids.every(id=>active[id]===records[id]))return;
  active=Object.fromEntries(ids.map(id=>[id,records[id]]));turn=currentTurn;desk.hidden=false;
  choose.replaceChildren(...ids.map(id=>new Option(labels[id],id)));
  if(keep)choose.value=previous;
  else reset();
 };
}

export function journal(engine,stations,local){
 const byHost=new Map(stations.map(([id,o])=>[new URL(o).host,id]));
 const messages=document.getElementById('ns-msgs');
 // Only standalone record pages receive a site-specific bibliography.
 const bibliography=window.recordBibliography||[];
 let question,current,recommendation,completedAudit,started,firstReceipt,cutoff;
 function test(args){
  if(experimentScope(question)!=="series"||!current||current.done||window.dropTurnCityStale?.()||window.atlas?.city!=='ny')return null;
  const v=snapshot();
  if(v.requests.some(r=>r.state!=='answer'))return null;
  if(args?.station==='all'){
   if(!wantsAudit(question))return null;
   if(Object.hasOwn(args,'sample'))return null;
   completedAudit=auditSamples(v.records);
   return completedAudit?{ok:true,comparison:completedAudit.text}:null;
  }
  const ask=requestedTest(question);
  if(!ask?.station||ask.station!==args?.station||ask.sample!==args?.sample)return null;
  const result=runTest(v.records,args);
  return result?{ok:true,comparison:explainTest(result)}:null;
 }
 function report(q,t,city){
  const {clean,recommendation:next,marked}=nextCheck(t);
  recommendation=next??recommendation;
  const v=snapshot(),request=requestedTest(q);
  if(waterOnly&&city==='ny'&&v.records.bay&&v.requests.length===1){
   return ['Water alone cannot verify the gap. A new City Records reply is also required.',...v.observations].join('\n');
  }
  if(city==='ny'&&(request||wantsAudit(q))){
   if(request?.invalid||request&&wantsAudit(q))return 'Please give one sample number, or two explicit samples to omit together. No test was run.';
   if(restrictedClock(q)&&!window.dropTurnCityStale?.()&&!v.requests.some(r=>r.state!=='answer')){
    const limited=!request&&windowOrder(v.records,q,true);
    if(limited)return limited;
   }
   const scope=experimentScope(q);
   if(scope!=='series')return scopeLimit(scope,window.dropTurnCityStale?.()?[]:v.pairs);
   if(window.dropTurnCityStale?.()||v.requests.some(r=>r.state!=='answer')||!v.records.street||!v.records.bay)
    return 'Challenge unavailable. Two fresh replies from City Records and Water are required. No earlier comparison was used.';
  }
  if(city==='ny'&&wantsAudit(q)){
   const audit=completedAudit||auditSamples(v.records);
   if(!audit)return 'Challenge unavailable. Both timestamp series are required.';
   window.dispatchEvent(new Event('drop:audited'));
   return (completedAudit?'Agent tool · current records':'Local cross-check · current records')+'\n'+audit.text;
  }
  if(request&&city==='ny'&&!v.requests.some(r=>r.state!=='answer')){
   const r=runTest(v.records,request);
   if(r?.omitted&&!window.dropTurnCityStale?.())window.dispatchEvent(new CustomEvent('drop:rechecked',{detail:r.omitted}));
   return r?'App check · current receipts only\n'+explainTest(r):'Two fresh records and a valid sample number are required for this test.';
  }
  return checkedReport(v,q,clean,city,guided)||(marked?clean||evidenceText(v)||'No verified result this turn.':'');
 }

 const receipts=new Map(),previews=new Map();
 const records=new Map();
 const snapshot=(provisional=false)=>{
  const v=ledger(current?.rows,records,provisional);
  if(restrictedClock(question)||requestedTest(question)?.samples){
   v.pairs=[];v.comparison=[];v.hypothesis='';
   if(cutoff&&v.records.street)v.observations[0]=cutoff.line;
   v.limits=[cutoff?'The street reading cannot identify which inlet served that location.':'Full archive peaks are not a comparison for this selection.'];
   return v;
  }
  if(!summaryTurn())return v;
  v.pairs=v.pairs.filter(p=>p.year===2023);
  v.comparison=v.pairs.map(p=>'29 Sep 2023 · '+Math.abs(p.deltaSeconds)+' s · '+(p.deltaSeconds>0?'bay first':p.deltaSeconds<0?'street first':'tie'));
  v.observations=Object.keys(v.records).map(id=>receipts.get(id)).filter(Boolean);
  v.limits=['Only summary peaks are available for this event.'];
  v.hypothesis='';
  return v;
 };
 function summaryTurn(){
  return (wantsAudit(question)||requestedTest(question))&&experimentScope(question)==='summary';
 }
 function comparison(){
  const v=snapshot();
  return v.pairs.length?v.comparison.slice(0,v.pairs.length).join(' · ')+'. 6-minute bay sampling cannot establish travel time.':'';
 }
 function verifiedRows(){
  const view=snapshot();
  return view.ny?[evidenceText(view)]:view.observations;
 }
 // Only the newest bubble belongs to the completed turn. The origin of a
 // previous reply must not be promoted to a source for this one.
 function citations(){
  if(document.getElementById('ns-newchat').disabled)return;
  const last=[...messages.querySelectorAll('.ns-msg.bot:not(.ns-consent):not(.ns-private-note)')].at(-1);
  if(!last||last===messages.firstElementChild||last.dataset.sourcesChecked)return;
  last.dataset.sourcesChecked='true';
  foldSeries(last);
  const links=stations.length?stations.filter(([id])=>current?.rows[id]?.state==='answer')
   .flatMap(([,url])=>[url,url+'/']):bibliography;
  const verified=new Set(links.map(s=>new URL(s).href));
  for(const a of last.querySelectorAll('a[href]')){
   if(!verified.has(a.href))a.replaceWith(document.createTextNode(a.textContent));
  }
  linkify(last,links);
  const present=new Set();
  for(const a of last.querySelectorAll('a[href]')){
   if(present.has(a.href)){
    // Retain meaningful inline descriptions, suppress duplicate bare citations.
    const label=a.textContent.trim();
    if(links.includes(label)||Object.values(labels).includes(label)){
     const gap=a.previousSibling;
     if(gap?.nodeType===3&&/^[,;，；]\s*$/.test(gap.textContent)&&gap.previousSibling?.tagName==='A'&&verified.has(gap.previousSibling.href))gap.remove();
     a.remove();
    }
    else a.replaceWith(document.createTextNode(label));
   }else present.add(a.href);
  }
  if(!current?.done||!current.count)return;
  const refs=document.createElement('div');refs.className='verifiedSources';
  for(const [id,url] of stations){
   if(current.rows[id]?.state!=='answer'||present.has(url+'/'))continue;
   const a=document.createElement('a');a.href=url+'/';a.rel='noopener noreferrer';a.target='_blank';a.textContent=labels[id];refs.append(a);
  }
  if(refs.childElementCount){refs.prepend('Archives that replied · ');last.append(refs)}

 }
 new MutationObserver(citations).observe(document.getElementById('ns-newchat'),{attributes:true,attributeFilter:['disabled']});
 if(!stations.length){
  let turn={};
  engine.trace.addEventListener('event',({detail:e})=>{
   if(e.kind==='run'&&e.phase==='start')turn=local.beginLocalRead();
  });
  return {report(q,t){
   const {key,payload}=turn;
   const view=key?ledger({[key]:{state:'answer'}},new Map([[key,payload]])):ledger({},new Map());
   return checkedReport(view,q,t,payload?.caseId);
  }};
 }
 const box=document.createElement('details'),title=document.createElement('summary'),list=document.createElement('div');
 box.id='turnProgress';box.hidden=true;title.setAttribute('aria-live','polite');
 box.append(title,list);
 document.querySelector('#agent-app [data-ns-slot="chat"]').before(box);
 const panel=document.getElementById('investigator');
 let shown=false,onChange,guided=false,waterOnly=false;
 const inspect=window.atlas?receiptDesk(box):null;
 // A stable control outside the rerendered list keeps focus while replies arrive.
 const recovering=new Set();
 const wait=document.createElement('section'),clock=document.createElement('time');
 const phase=document.createElement('strong'),detail=document.createElement('p'),action=document.createElement('button');
 wait.id='investigationWait';wait.hidden=true;
 phase.setAttribute('role','status');clock.setAttribute('aria-hidden','true');
 action.type='button';wait.append(clock,phase,action,detail);
 const opener=document.getElementById('askDrop');
 if(inspect)panel.querySelector('.ask-title').append(wait);
 let timer;
 const decision=()=>panel.querySelector('.ns-consent [data-d=allow],.ns-action-window [data-d=open]');
 action.onclick=()=>{
  const card=decision()?.closest('.ns-consent,.ns-action-window');
  const desk=document.getElementById('receiptDesk');
  if(card)card.scrollIntoView({block:'center'});
  else if(desk&&!desk.hidden){
   box.open=desk.open=true;
   desk.querySelector('summary').focus({preventScroll:true});desk.scrollIntoView({block:'center'});
  }else document.getElementById('closeAsk').click();
 };
 function updateWait(){
  if(!inspect)return;
  if(!current||current.done||window.dropTurnCityStale?.()){
   clearInterval(timer);timer=null;wait.hidden=true;
   if(opener.dataset.pending&&panel.hidden&&current?.done&&current.count&&!window.dropTurnCityStale?.())opener.dataset.ready='true';
   delete opener.dataset.pending;
   return;
  }
  if(!timer)timer=setInterval(updateWait,1000);
  const secs=Math.floor((performance.now()-started)/1000);
  const status=waitStatus(current,[...recovering],secs);
  const review=!!decision();
  const label=review?'Review access':status.label;
  const text=review?'Choose whether to continue with this source.':status.detail;
  if(phase.textContent!==label)phase.textContent=label;
  if(detail.textContent!==text)detail.textContent=text;
  const target=review?'Review':!document.getElementById('receiptDesk').hidden?'Inspect':'Explore map';
  if(action.textContent!==target)action.textContent=target;
  clock.textContent=secs+'s';
  wait.hidden=false;
  delete opener.dataset.ready;
  opener.dataset.pending=Object.keys(current.rows).length?current.count+'/'+Object.keys(current.rows).length:'…';
 }
 if(inspect){
  new MutationObserver(()=>{
   if(current&&!current.done&&panel.hidden&&decision()&&!window.dropTurnCityStale?.())opener.click();
   updateWait();
  }).observe(document.getElementById('ns-msgs'),{childList:true,subtree:true});
  opener.addEventListener('click',()=>{delete opener.dataset.ready});
  addEventListener('drop:city',()=>{delete opener.dataset.ready;delete opener.dataset.pending;updateWait()});
 }
 const purposes={street:'Check street depth',bay:'Check bay level',rain:'Check daily rain',drain:'Check inlet locations'};
 const clearDesk=()=>inspect?.({},null);
 if(inspect)addEventListener('drop:city',clearDesk);
 function reveal(rows){
  // Reveal receipts once, after decisions. Leave the document, input focus,
  // unresolved action cards and any subsequent manual scrolling alone.
  if(shown||!box.open||!(receipts.size||previews.size)||panel.hidden||
     rows.some(([,r])=>r.state==='plan'||r.state==='ask')||
     panel.querySelector('.ns-consent [data-d=allow],.ns-action-window [data-d=open]'))return;
  shown=true;
  const top=panel.querySelector('.ask-title').getBoundingClientRect().bottom;
  const delta=box.getBoundingClientRect().top-top;
  if(delta<0)panel.scrollTop+=delta-4;
 }
 const render=()=>{
  const rows=Object.entries(current?.rows||{});
  box.hidden=!rows.length;
  const complete=rows.length&&rows.every(([,r])=>['answer','deny','fail','withdraw'].includes(r.state));
  const answered=current?.count||0;
  title.textContent=!rows.length?'':current.done?answered+' / '+rows.length+(rows.length===1?' archive answered':' archives answered'):
    complete&&answered?'Writing answer · '+answered+' of '+rows.length+(rows.length===1?' reply':' replies'):
    receipts.size+' / '+rows.length+(rows.length===1?' record':' records')+' verified · '+answered+(answered===1?' reply':' replies');
  if(rows.length&&firstReceipt!=null&&receipts.size){
   title.dataset.firstReceiptMs=String(Math.round(firstReceipt));
   if(current.done)title.textContent+=' · first record '+(firstReceipt/1000).toFixed(1)+'s';
  }else delete title.dataset.firstReceiptMs;
  const ny=window.atlas?.city==='ny'&&!window.dropTurnCityStale?.();
  if((ny||guided)&&rows.length){
   title.textContent=(guided?'Guided · ':'Agent selected · ')+title.textContent;
   box.dataset.route=guided?'guided':'agent';
  }else delete box.dataset.route;
  list.replaceChildren(...rows.map(([id,{state,summary}])=>{
   const row=document.createElement('div'),label=document.createElement('b'),status=document.createElement('span');
   label.textContent=labels[id];status.textContent=state==='allow'&&recovering.has(id)?'Reading after retry':states[state];
   if(recovering.has(id)&&state==='answer')status.textContent+=' · recovered';row.dataset.state=state;row.dataset.archive=id;
   row.append(label,status);
   if(ny){
    const purpose=document.createElement('small');purpose.className='roleHint';purpose.textContent=' · '+purposes[id];
    row.append(purpose);
   }
   const line=receipts.get(id);
   if(line&&!current.done){
    const preview=document.createElement('p');preview.className='receiptLine';preview.textContent=line;row.append(preview);
   }else if(!current.done&&state==='allow'&&previews.has(id)){
    const hint=document.createElement('p');
    hint.className='archiveBulletin';
    hint.textContent='Published sample · awaiting archive reply · '+previews.get(id);
    row.append(hint);
   }else if(summary){const text=document.createElement('p');text.textContent=summary;const url=window.localStations[id];linkify(text,[url,url+'/']);row.append(text)}
   return row;
  }));
  const preview=snapshot(true),paired=preview.pairs;
  if(current&&!current.done&&paired.length){
   const instant=document.createElement('div');
   instant.className='instantPeaks';
   instant.textContent='Preliminary · '+paired.map(p=>p.year+' · '+Math.abs(p.deltaSeconds)+' s · '+(p.deltaSeconds<0?'street first':p.deltaSeconds>0?'bay first':'tie')).join('   /   ');
   const limit=document.createElement('p');
   limit.textContent=(paired.length===2&&paired[0].deltaSeconds*paired[1].deltaSeconds<0?'Peak order reverses. ':'')+
    '6-minute bay samples cannot establish cause or travel time.';
   instant.append(limit);
   list.prepend(instant);
  }else if(!current?.done&&preview.observations.length&&preview.limits.length){
   const note=document.createElement('div');
   note.className='instantPeaks';
   note.textContent='Preliminary · '+preview.limits[0];
   list.prepend(note);
  }
  const visible=ny&&!summaryTurn()?preview.records:{};
  inspect?.(cutoff&&visible.street?{...visible,street:cutoff}:visible,current?.turn);
  updateWait();
  reveal(rows);
  const arrivals=document.getElementById('incoming'),pins=document.getElementById('samplePins');
  if(arrivals&&pins&&window.localStations&&window.atlas){
   arrivals.replaceChildren();pins.replaceChildren();
   arrivals.hidden=pins.hidden=true;
   if(!summaryTurn()&&!current?.done&&window.atlas.city==='ny'&&preview.ny&&!window.dropTurnCityStale?.()){
    arrivals.hidden=false;
    const head=document.createElement('b');head.textContent='Archive samples · provisional';
    arrivals.append(head);
    for(const [id,r] of Object.entries(preview.records)){
     const line=document.createElement('div');
     line.textContent=id==='street'&&cutoff?cutoff.line:labels[id]+' · '+receiptLine(id,r).replace('2024 sample max · ','');
     arrivals.append(line);
     if(!r.points?.length)continue;
     const [at]=r.points.reduce((a,b)=>a[1]>=b[1]?a:b);
     const pin=document.createElement('i');pin.className=id;
     pin.title=labels[id]+' peak · '+at+' EDT';
     pin.style.left=(at.split(':').reduce((n,x)=>n*60+Number(x),0)-30600)/180+'%';
     pins.append(pin);pins.hidden=false;
    }
   }
  }
  onChange?.(snapshot(!current?.done),Boolean(current?.done));

 };
 const step=(type,id,summary,turn=current?.turn)=>{
  const next=advance(current,{type,id,turn,summary});
  if(next!==current){
   if(type==='start'||type==='end')previews.clear();
   if(type==='start'||id==='street'&&['fail','deny','withdraw'].includes(type))cutoff=null;
   if(type!=='allow')previews.delete(id);
   if(type==='start'){recovering.clear();recommendation=completedAudit=null;started=performance.now();firstReceipt=null;receipts.clear();records.clear()}
   if(type==='withdraw'||type==='fail'||type==='deny'){completedAudit=null;receipts.delete(id);records.delete(id)}
   current=next;render();
  }
 };
 const spans=new Map();
 engine.trace.addEventListener('event',({detail:e})=>{
  if(e.kind==='run'){
   if(e.phase==='start'){
    const before=current;step('start',null,null,e.id);
    if(before!==current){question=e.input;spans.clear();shown=false;box.open=false}
   }
   if(e.phase==='end'&&current?.turn===e.id){step('end',null,null,e.id);if(!document.getElementById('receiptDesk')?.open)box.open=false}
   return;
  }
  if(!current||current.done)return;
  if(e.kind==='tool'&&e.toolKind==='remote network'&&Object.hasOwn(ids,e.tool)){
   const id=ids[e.tool];
   if(e.phase==='start'){
    if(engine.trace.spans.get(e.parent)?.parent!==current.turn)return;
    spans.set(e.id,id);step('plan',id);box.open=true;
    if(engine.consent.get(new URL(window.localStations[id]).host)==='always'){
     step('ask',id);step('allow',id);
    }
   }else if(e.phase==='end'&&e.status==='error'&&spans.get(e.id)===id)step('fail',id);
  }
  if(e.kind==='remote_call'&&e.phase==='end'&&byHost.has(e.peerOrigin)){
   const id=byHost.get(e.peerOrigin);
   if(spans.get(e.parent)!==id)return;
   const ok=e.status==='ok'&&current.rows[id]?.state==='record'&&e.responsePreview?.trim();
   // The compact source log is also a factual surface. Always use
   // the literal verified sample even when a peer's prose contains an error.
   const literal=receipts.get(id);
   const summary=literal||'';
   step(ok?'answer':'fail',id,summary);
  }
 });
 document.getElementById('ns-newchat').addEventListener('click',()=>{
  previews.clear();cutoff=null;completedAudit=null;spans.clear();receipts.clear();records.clear();if(current)current={...current,done:true,count:0,rows:{}};render();
 });
 return {suggest(next){
   if(!current?.done&&guided)recommendation=next;
  },recover(id,turn){
   if(current?.turn!==turn||current.done||current.rows[id]?.state!=='allow')return;
   recovering.add(id);render();
  },route(useGuided,water=false){guided=useGuided;waterOnly=water},
  localDecline:()=>waterOnly&&current?.rows.bay?.state==='deny',
  preview(id,text,turn){
  if(current?.turn===turn&&!current.done&&current.rows[id]?.state==='allow'&&!receipts.has(id)){
   if(!explicitLookup(question)){previews.set(id,text);render()}
  }
 },risk:()=>experimentScope(question)==='series'?timingRisk(snapshot().records):'',auditPrompt,step,comparison,verifiedRows,snapshot,turn:()=>current?.done?null:current?.turn,report,test,recommendation:()=>recommendation,watch(fn){onChange=fn},state:id=>current?.rows[id]?.state,canRead:id=>canRead(current,id),record(id,payload){
  if(!canRead(current,id))return;
  const c=payload.comparison;
  const lookup=id==='street'&&explicitLookup(question);
  if(lookup)cutoff={...cutoffSelection(question,payload.points),cutoff:true};
  const line=lookup?cutoff.line:summaryTurn()?(['street','bay'].includes(id)&&c?
   labels[id]+' · 29 Sep 2023 · '+c.at+' EDT · '+c.value+(id==='street'?' cm':' m NAVD88'):''):receiptLine(id,payload);
  if(line){receipts.set(id,line);firstReceipt??=performance.now()-started}
  if(line||summaryTurn())records.set(id,payload);
  step('record',id);
 }};
}

// Store names only across withdrawal. Never keep the removed row, its text,
// peak times or a copy of the preceding answer in the comparison panel.
export function mountLedger(log,anchor,getCity,chat){
 const make=(tag,text,cls)=>{
  const el=document.createElement(tag);if(text)el.textContent=text;
  if(cls)el.className=cls;return el;
 };
 const panel=make('details'),title=make('summary'),body=make('div');
 panel.id='evidenceLedger';panel.hidden=true;
 panel.append(title,body);anchor.after(panel);
 const names=keys=>keys.map(k=>labels[k]).filter(Boolean).join(', ')||'None';
 let audit;
 const clear=()=>{audit=null;panel.open=false;panel.hidden=true;title.textContent='';body.replaceChildren()};
 chat.addEventListener('click',clear);
 addEventListener('drop:city',clear);
 const draw=(view,done)=>{
  const now=view.requests;
  panel.hidden=!(now.length||audit);
  const content=[];
  function line(key,value){
   const row=make('div',null,'evidenceRow');row.append(make('b',key),make('span',value));
   content.push(row);
  }
  if(audit){
   line('Access before removal',names(audit.before));
   line('After removal · saved records',names(audit.after));
   line('Removed',names(audit.lost)+' · access revoked and chat cleared.');
   if(audit.invalid){
    if(done&&view.pairs.length)line('Verified again','New City Records and Water replies restored the comparison.');
    else line('No longer verified','Street and bay peak comparison.');
   }
  }
  if(now.length){
   line('This request',now.map(({label,state})=>label+' · '+states[state]).join('\n'));
   line('Usable in answer',names(now.filter(r=>r.state==='answer').map(r=>r.id)));
  }
  const denied=now.some(r=>['deny','fail','withdraw'].includes(r.state));
  if(now.some(r=>r.id==='bay'&&['deny','fail','withdraw'].includes(r.state))&&getCity()==='ny')
   line('App intervention',log.localDecline()?'Water declined. The app checked access locally. No archive or model was contacted for this follow-up.':
    'Water is missing. Only available replies can support the answer.');
  if(denied||audit)line('Source policy','Only replies from this request count. The app suppresses unavailable comparisons. Earlier transmissions cannot be recalled.');
  if(view.pairs.length){
   const table=make('table');
   table.append(make('caption','Sampled peaks · local EDT'));
   const tr=make('tr');for(const t of ['Date','Street','Bay','First'])tr.append(make('th',t));
   table.append(tr);
   for(const r of view.pairs){
    const row=make('tr');
    for(const text of [dates[r.year],r.streetTime,r.bayTime,r.deltaSeconds===0?'Tie':r.deltaSeconds<0?'Street':'Bay'])row.append(make('td',text));
    table.append(row);
   }
   content.unshift(table);
   if(view.pairs.length===2){
    const graph=make('div',null,'peakOrder');
    const max=Math.max(1,...view.pairs.map(v=>Math.abs(v.deltaSeconds)));
    graph.append(make('div','Street earlier  ←   ·   →  Bay earlier'));
    for(const p of view.pairs){
     const strip=make('div',null,'peakStrip');
     const bar=make('i');bar.style.width=Math.abs(p.deltaSeconds)/max*50+'%';
     bar.className=p.deltaSeconds<0?'streetEarlier':'bayEarlier';
     strip.append(bar);
     const row=make('div',null,'peakYear');
     row.append(make('span',String(p.year)),strip,make('b',Math.abs(p.deltaSeconds)+' s'));
     graph.append(row);
    }
    content.unshift(graph);
   }
  }
  for(const [key,lines] of sections(view))if(lines.length)line(key,lines.join('\n'));
  if(!done&&view.observations.length)line('Local calculation','Preliminary · awaiting archive replies.');
  title.textContent=audit?'Access changed · before and after':
    now.length?'Evidence · '+view.observations.length+(view.observations.length===1?' record · ':' records · ')+(done?'check sources':'live'):'';
  if(audit&&audit.invalid&&!view.pairs.length)title.textContent='Access changed · '+names(audit.lost)+' removed · peak comparison unavailable';
  body.replaceChildren(...content);
 };
 log.watch(draw);
 return {
  removed(key,before,after,hadPair){
   const lost=new Set([...(audit?.lost||[]),key]);
   audit={before:audit?.before||before,after,lost:[...lost],invalid:!!audit?.invalid||
    (getCity()==='ny'&&['street','bay'].includes(key)&&hadPair)};
   draw(log.snapshot(),true);
  }
 };
}
