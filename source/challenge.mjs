import {sensitivity,order,explainTest} from '../agent/sensitivity.mjs';
import {downloadReport} from './field-report.mjs';

export function mountChallenge(connected,locateSample){
 const $=id=>document.getElementById(id);
 const box=$('missingTest'),pick=$('omitRow');
 let street,bay,result;
 const same=()=>street===connected.street&&bay===connected.bay&&!!result;
 const sec=t=>t.split(':').reduce((n,x)=>n*60+Number(x),0);
 const name=id=>id==='street'?'Street':'Bay';
 function experiment(value){
  if(!street||!bay)return;
  const [station,time]=value.split('/');
  result=sensitivity(street,bay,station?{station,time}:null);
  if(!result){box.hidden=true;return}
  const {original,trial,ties,flips,counts}=result;
  pick.value=value;
  const flip=original.deltaSeconds*trial.deltaSeconds<0;
  $('testHeadline').textContent=order(trial);
  $('testHeadline').dataset.flip=String(flip);
  $('testCaption').textContent=(value?(flip?'Order reversed':'Order held'):'Full record')+' · '+flips.length+' of '+(counts.street+counts.bay)+' single omissions reverse the order.';
  $('testTie').textContent=station&&ties[station].length>1?'Equal highs at '+ties[station].join(' and ')+'. Earliest used.':'';
  $('testReason').textContent=explainTest(result);
  $('askTest').hidden=!value||!window.investigatorOrigin;
  for(const id of ['street','bay']){
   const at=trial[id+'Time'],b=$('omit-'+id);
   b.setAttribute('aria-pressed',String(station===id&&time===original[id+'Time']));
   $('locate-'+id).textContent=name(id)+' '+at+' ↗';
   const rail=$('rail-'+id);
   rail.replaceChildren();
   for(const [t] of connected[id].points){
    const pos=(sec(t)-36600)/2400;
    if(pos<0||pos>1)continue;
    const dot=document.createElement('i');
    dot.style.left=(100*pos)+'%';
    if(station===id&&time===t){dot.className='skip';dot.textContent='×'}
    else if(ties[id].includes(t))dot.className='high';
    rail.append(dot);
   }
  }
  window.dispatchEvent(new Event('drop:clear-test'));
 }
 for(const id of ['street','bay']){
  $('omit-'+id).onclick=()=>{if(same())experiment(id+'/'+result.original[id+'Time'])};
  $('locate-'+id).onclick=()=>{if(same())locateSample(result.trial,id,'test')};
 }
 $('restoreTest').onclick=()=>experiment('');
 pick.onchange=()=>experiment(pick.value);
 $('askTest').onclick=()=>{
  if(!same()||!result.omitted)return;
  const {station,time}=result.omitted;
  const index=connected[station].points.findIndex(row=>row[0]===time)+1;
  window.pendingDraft='Test missing data in Queens on 20 Sep 2024. Ask City Records and Water for fresh records. Omit '+station+' sample #'+index+' in a copy. Which peak comes first now and why? Do not change the scene.';
  window.dispatchEvent(new Event('drop:draft'));
 };
 $('reportDownload').onclick=()=>{
  if(!same()||document.body.classList.contains('away'))return;
  const scene=window.dropScene?.read();
  downloadReport(connected,result,scene);
 };
 function clear(){
  result=street=bay=null;box.hidden=true;box.open=false;
  pick.replaceChildren();$('reportDownload').hidden=true;
  for(const id of ['testReason','testCaption','testHeadline','testTie','rail-street','rail-bay','locate-street','locate-bay'])$(id).replaceChildren();
  window.dispatchEvent(new Event('drop:clear-test'));
 }
 function refresh(){
  if(same())return;
  clear();
  if(!connected.street||!connected.bay||document.body.classList.contains('away'))return;
  ({street,bay}=connected);
  pick.add(new Option('Keep all samples',''));
  for(const id of ['street','bay'])for(const [t,v] of connected[id].points){
   pick.add(new Option(name(id)+' '+t+' · '+v+(id==='street'?' cm':' m NAVD88'),id+'/'+t));
  }
  box.hidden=false;$('reportDownload').hidden=false;experiment('');
 }
 addEventListener('drop:city',()=>{clear();queueMicrotask(refresh)});
 addEventListener('drop:rechecked',({detail})=>{
  if(same()&&['street','bay'].includes(detail?.station)&&connected[detail.station].points.some(([t,v])=>t===detail.time&&v===detail.value))
   experiment(detail.station+'/'+detail.time);
 });
 return {refresh,open(){refresh();if(!same())return;box.open=true;box.scrollIntoView({block:'nearest'});$('omit-street').focus({preventScroll:true})}};
}
