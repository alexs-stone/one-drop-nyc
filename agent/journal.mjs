import {advance,canRead,receiptLine} from './progress.mjs';
import {linkify} from './linkify.mjs';
const ids={city_records:'street',water:'bay',atmosphere:'rain',infrastructure:'drain'};
const labels={street:'City Records',bay:'Water',rain:'Atmosphere',drain:'Infrastructure'};
const states={plan:'Queued',ask:'Permission',allow:'Reading…',record:'Summarizing…',answer:'Answered',deny:'Declined',fail:'Unavailable',withdraw:'Withdrawn'};

export function journal(engine,stations,review){
 const byHost=new Map(stations.map(([id,o])=>[new URL(o).host,id]));
 const messages=document.getElementById('ns-msgs');
 // Only standalone record pages receive a site-specific bibliography.
 const bibliography=window.recordBibliography||[];
 let current;
 const receipts=new Map();
 const peakTimes=new Map();
 function comparison(){
  if(!current?.done||!['street','bay'].every(k=>current.rows[k]?.state==='answer'&&peakTimes.has(k)))return '';
  const seconds=t=>t.split(':').reduce((n,v)=>n*60+Number(v),0);
  const gap=Math.abs(seconds(peakTimes.get('street'))-seconds(peakTimes.get('bay')));
  return 'Sample peaks '+gap+' seconds apart. With 6-minute bay sampling, this cannot prove a cause or travel time.';
 }
 function verifiedRows(){
  const lines=Object.entries(current?.rows||{}).filter(([key,row])=>row.state==='answer'&&receipts.has(key))
   .map(([key])=>labels[key]+' · '+receipts.get(key));
  if(comparison())lines.unshift(comparison());
  return lines;
 }
 // Only the newest bubble belongs to the completed turn. The origin of a
 // previous reply must not be promoted to a source for this one.
 function citations(){
  if(document.getElementById('ns-newchat').disabled)return;
  const last=[...messages.querySelectorAll('.ns-msg.bot:not(.ns-consent):not(.ns-private-note)')].at(-1);
  if(!last||last===messages.firstElementChild||last.dataset.sourcesChecked)return;
  last.dataset.sourcesChecked='true';
  const links=stations.length?stations.filter(([id])=>current?.rows[id]?.state==='answer')
   .flatMap(([,url])=>[url,url+'/']):bibliography;
  const verified=new Set(links.map(s=>new URL(s).href));
  for(const a of last.querySelectorAll('a[href]')){
   if(!verified.has(a.href))a.replaceWith(document.createTextNode(a.textContent));
  }
  linkify(last,links);
  if(!current?.done||!current.count)return;
  const present=new Set([...last.querySelectorAll('a[href]')].map(a=>a.href));
  const refs=document.createElement('div');refs.className='verifiedSources';
  for(const [id,url] of stations){
   if(current.rows[id]?.state!=='answer'||present.has(url+'/'))continue;
   const a=document.createElement('a');a.href=url+'/';a.rel='noopener noreferrer';a.target='_blank';a.textContent=labels[id];refs.append(a);
  }
  if(refs.childElementCount){refs.prepend('Archives that replied · ');last.append(refs)}

 }
 new MutationObserver(citations).observe(document.getElementById('ns-newchat'),{attributes:true,attributeFilter:['disabled']});
 if(!stations.length)return;
 const box=document.createElement('details'),title=document.createElement('summary'),list=document.createElement('div');
 box.id='turnProgress';box.hidden=true;title.setAttribute('aria-live','polite');
 box.append(title,list);
 document.querySelector('#agent-app [data-ns-slot="chat"]').before(box);
 const panel=document.getElementById('investigator');
 let shown=false;
 function reveal(rows){
  // Reveal receipts once, after decisions. Leave the document, input focus,
  // unresolved action cards and any subsequent manual scrolling alone.
  if(shown||!box.open||!receipts.size||panel.hidden||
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
  title.textContent=!rows.length?'':current.done?answered+' / '+rows.length+' archives answered':
    complete&&answered?'Writing answer · '+answered+' of '+rows.length+' replies':
    receipts.size+' / '+rows.length+' records verified · '+answered+' replies';
  list.replaceChildren(...rows.map(([id,{state,summary}])=>{
   const row=document.createElement('div'),label=document.createElement('b'),status=document.createElement('span');
   label.textContent=labels[id];status.textContent=states[state];row.dataset.state=state;row.dataset.archive=id;
   row.append(label,status);
   const line=receipts.get(id);
   if(line&&!current.done){
    const preview=document.createElement('p');preview.className='receiptLine';preview.textContent=line;row.append(preview);
   }else if(summary){const text=document.createElement('p');text.textContent=summary;const url=window.localStations[id];linkify(text,[url,url+'/']);row.append(text)}
   return row;
  }));
  reveal(rows);
 };
 const step=(type,id,summary,turn=current?.turn)=>{
  const next=advance(current,{type,id,turn,summary});
  if(next!==current){
   if(type==='start'){receipts.clear();peakTimes.clear()}
   if(type==='withdraw'||type==='fail'||type==='deny'){receipts.delete(id);peakTimes.delete(id)}
   current=next;render();
  }
 };
 const spans=new Map();
 engine.trace.addEventListener('event',({detail:e})=>{
  if(e.kind==='run'){
   if(e.phase==='start'){
    const before=current;step('start',null,null,e.id);
    if(before!==current){spans.clear();shown=false;box.open=false}
   }
   if(e.phase==='end'&&current?.turn===e.id){step('end',null,null,e.id);box.open=false}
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
   step(ok?'answer':'fail',id,review?.unsafeClaim(e.responsePreview)?receipts.get(id):review?.cleanAnswer(e.responsePreview||'')??e.responsePreview);
  }
 });
 document.getElementById('ns-newchat').addEventListener('click',()=>{
  spans.clear();receipts.clear();peakTimes.clear();if(current)current={...current,done:true,count:0,rows:{}};render();
 });
 return {step,comparison,verifiedRows,state:id=>current?.rows[id]?.state,canRead:id=>canRead(current,id),record(id,payload){
  if(!canRead(current,id))return;
  const line=receiptLine(id,payload);
  if(line)receipts.set(id,line);
  if((id==='street'||id==='bay')&&!payload?.caseId&&payload?.points?.length){
   const [at]=payload.points.reduce((a,b)=>a[1]>=b[1]?a:b);
   if(/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(at))peakTimes.set(id,at);
  }
  step('record',id);
 }};
}
