import {sampleView} from './sampling.mjs';
import {drawTimeline} from './chart.mjs';
import {recipe,parseRecipe} from './replay.mjs';
import {sensitivity,order,explainTest,auditPrompt,auditSamples} from '../agent/sensitivity.mjs';
import {downloadReport} from './field-report.mjs';

export function mountChallenge(connected,locateSample){
 const $=id=>document.getElementById(id);
 const box=$('missingTest'),pick=$('omitRow');
 let street,bay,result,audit=null;
 const minutes=()=>Number($('cadence').value);
 let plan=window.localStations&&parseRecipe(location.hash);
 const replay=()=>{
  if(!plan||document.body.classList.contains('away'))return;
  $('resumeStudy').hidden=false;
  $('resumeText').textContent='Manual read only. '+(plan.omission?'Omit '+plan.omission:'All samples')+
   (plan.minutes?' · '+plan.minutes+' min bins':'')+(plan.scene?' · model cell '+plan.scene.cell+' at '+plan.scene.time+' EDT.':'');
  $('resumeApply').disabled=!same();
  $('resumeApply').textContent=same()?'Apply experiment & model':'Read Street and Water below to enable';
 };
 function plot(){
  if(!same())return;
  const v=sampleView(connected,result,minutes());
  $('coverage').textContent=v.coverage;
  $('cadenceText').textContent=v.caption;
  $('copyNote').textContent='';
  if($('cadenceBox').open)drawTimeline($('cadencePlot'),v.kept,$('guide').checked);
 }
 $('cadenceBox').ontoggle=$('cadence').onchange=$('guide').onchange=plot;
 $('resumeApply').onclick=()=>{
  if(!plan||!same()||document.body.classList.contains('away'))return;
  if(!Array.from(pick.options).some(o=>o.value===plan.omission)){
   $('resumeText').textContent='That sample is missing from this archive.';return;
  }
  if(plan.scene&&!window.dropScene?.set(plan.scene)?.ok){$('resumeText').textContent='Model settings unavailable.';return}
  $('cadence').value=String(plan.minutes);$('cadenceBox').open=!!plan.minutes;
  experiment(plan.omission);plan=null;box.open=true;$('resumeStudy').hidden=true;
 };
 $('copyStudy').onclick=async()=>{
  if(!same()||document.body.classList.contains('away'))return;
  const state=result,hash=recipe(state,minutes(),window.dropScene?.read());
  if(!hash)return;
  const url=location.origin+'/'+hash;
  try{await navigator.clipboard.writeText(url);if(same()&&state===result)$('copyNote').textContent='Copied · settings only. No questions or access.'}
  catch{if(same()&&state===result)$('copyNote').textContent=url}
 };
 $('auditTest').onclick=()=>{
  if(!same())return;
  window.pendingDraft=auditPrompt;window.dispatchEvent(new Event('drop:draft'));
 };
 addEventListener('drop:audited',()=>{
  if(!same())return;
  audit=auditSamples(connected);
  $('auditResult').hidden=!audit;$('auditResult').textContent=audit?.text||'';
 });
 const same=()=>street===connected.street&&bay===connected.bay&&!!result;
 const sec=t=>t.split(':').reduce((n,x)=>n*60+Number(x),0);
 const name=id=>id==='street'?'Street':'Bay';
 function experiment(value){
  if(!street||!bay)return;
  const [station,time]=value.split('/');
  result=sensitivity(street,bay,station?{station,time}:null);
  if(!result){box.hidden=true;return}
  const {original,trial,ties,flips,counts}=result;
  pick.value=value;plot();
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
   let previous=0;
   for(const [t] of connected[id].points){
    const pos=(sec(t)-36600)/2400;
    if(pos<0||pos>1)continue;
    if(!(station===id&&time===t)){
     const shade=document.createElement('span');
     shade.style.left=(previous*100)+'%';shade.style.width=((pos-previous)*100)+'%';
     rail.append(shade);previous=pos;
    }
    const dot=document.createElement('i');
    dot.title=t+' EDT';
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
 $('restoreTest').onclick=()=>{$('cadence').value='0';$('guide').checked=false;experiment('')};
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
  downloadReport(connected,result,scene,{minutes:minutes(),audit});
 };
 function clear(){
  audit=null;
  $('auditResult').hidden=$('auditTest').hidden=$('copyStudy').hidden=$('resumeStudy').hidden=true;
  $('guide').checked=$('cadenceBox').open=false;$('cadence').value='0';
  for(const id of ['auditResult','coverage','cadenceText','cadencePlot','copyNote'])$(id).replaceChildren();
  result=street=bay=null;box.hidden=true;box.open=false;
  pick.replaceChildren();$('reportDownload').hidden=true;
  for(const id of ['testReason','testCaption','testHeadline','testTie','rail-street','rail-bay','locate-street','locate-bay'])$(id).replaceChildren();
  window.dispatchEvent(new Event('drop:clear-test'));
 }
 function refresh(){
  if(same())return;
  clear();
  if(!connected.street||!connected.bay||document.body.classList.contains('away')){replay();return}
  ({street,bay}=connected);
  pick.add(new Option('Keep all samples',''));
  for(const id of ['street','bay'])for(const [t,v] of connected[id].points){
   pick.add(new Option(name(id)+' '+t+' · '+v+(id==='street'?' cm':' m NAVD88'),id+'/'+t));
  }
  box.hidden=false;$('reportDownload').hidden=false;experiment('');replay();
  $('auditTest').hidden=$('copyStudy').hidden=!window.investigatorOrigin;
 }
 function dismissReplay(){
  plan=null;$('resumeStudy').hidden=true;$('resumeText').textContent='';$('resumeApply').disabled=true;
 }
 addEventListener('drop:withdraw',({detail})=>{if(['street','bay'].includes(detail))dismissReplay()});
 addEventListener('drop:city',()=>{dismissReplay();clear();queueMicrotask(refresh)});
 addEventListener('drop:rechecked',({detail})=>{
  if(same()&&['street','bay'].includes(detail?.station)&&connected[detail.station].points.some(([t,v])=>t===detail.time&&v===detail.value))
   experiment(detail.station+'/'+detail.time);
 });
 return {refresh,open(){refresh();if(!same())return;box.open=true;box.scrollIntoView({block:'nearest'});$('omit-street').focus({preventScroll:true})}};
}
