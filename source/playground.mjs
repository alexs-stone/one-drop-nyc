import {createReader} from '../archive-kit/reader/client.mjs';
import {order} from '../agent/sensitivity.mjs';
import {drawTimeline} from './chart.mjs';
import {seconds} from './sampling.mjs';
const $=id=>document.getElementById(id);
export function mountPlayground(){
 if(!window.localStations||location.origin!==window.investigatorOrigin)return;
 const root=new URL('/open/v1/',location.origin),dialog=$('toolBench'),form=$('toolForm'),which=$('whichTool');
 const show=()=>$('toolBench').showModal();
 $('toolsOpen').hidden=false;$('toolsOpen').onclick=show;
 $('toolsClose').onclick=()=>dialog.close();
 dialog.addEventListener('cancel',e=>e.stopPropagation());
 if(location.hash==='#playground')show();
 addEventListener('hashchange',()=>{if(location.hash==='#playground'&&!dialog.open)show()});
 let last=null,pending=null;
 function reset(){
  pending?.abort();pending=null;last=null;
  $('toolScene').hidden=$('toolOutcome').hidden=$('toolRaw').hidden=true;
  $('toolJson').textContent=$('toolRequests').textContent='';
  $('toolViz').replaceChildren();$('runTool').disabled=false;
 }
 function mode(){
  reset();
  $('toolSample').disabled=$('toolSample').hidden=which.value!=='test_sample_sensitivity';
  $('toolStorm').disabled=$('toolStorm').hidden=which.value!=='compare_drainage_scenario';
 }
 form.oninput=reset;which.onchange=mode;mode();
 $('toolStation').onchange=()=>$('toolTime').value=$('toolStation').value==='bay'?'10:30:00':'10:28:44';
 dialog.onclose=reset;
 $('toolScene').onclick=()=>{
  if(!last||document.body.classList.contains('away'))return;
  const v=window.dropScene.set({...last,reference:true,view:'street'});
  if(v.ok){dialog.close();window.dropScene.pause()}
 };
 function showPair(p,label){
  const div=document.createElement('div');div.className='readingPair';
  const header=document.createElement('b');header.textContent=label+' · '+order(p);div.append(header);
  const a=seconds(p.streetTime),b=seconds(p.bayTime),lo=Math.min(a,b),range=Math.max(1,Math.abs(a-b));
  for(const [name,t,offset] of [['Street',p.streetTime,a],['Bay',p.bayTime,b]]){
   const row=document.createElement('div'),rail=document.createElement('i'),dot=document.createElement('span');
   row.textContent=name+' '+t;dot.style.left=(10+80*(offset-lo)/range)+'%';
   rail.append(dot);row.append(rail);div.append(row);
  }
  $('toolViz').append(div);
 }
 form.onsubmit=async e=>{
  e.preventDefault();reset();
  const job=pending=new AbortController(),method=which.value;
  const args={cell:Number($('toolCell').value),time:$('toolMinute').value,drain:Number($('toolDrain').value)};
  const stamp=$('toolTime').value;
  const sample={station:$('toolStation').value,time:stamp.length===5?stamp+':00':stamp};
  const reader=createReader(root,async(url,opt)=>{
   if(url.origin!==root.origin||!url.pathname.startsWith(root.pathname))throw Error();
   $('toolRequests').textContent+='GET '+url.href+'\n';
   const r=await fetch(url,{...opt,signal:AbortSignal.any([opt.signal,job.signal])});
   if(job===pending)$('toolRequests').textContent+=r.status+' · '+url.pathname+'\n';
   return r;
  });
  $('runTool').disabled=true;$('toolOutcome').hidden=false;$('toolSummary').textContent='Reading public JSON…';
  try{
   const r=await reader[method](method==='test_sample_sensitivity'?sample:args);
   if(job!==pending)return;
   let summary;
   if(method==='compare_drainage_scenario'){
    last=args;
    summary='Model only · Cell '+args.cell+' at '+args.time+' EDT · '+r.referenceCm+' → '+r.afterCm+' cm ('+(r.deltaFromReferenceCm>0?'+':'')+r.deltaFromReferenceCm+' cm vs reference).';
    $('toolScene').hidden=document.body.classList.contains('away');
   }else if(method==='get_flood_evidence'){
    summary='Four historical records · 08:30–13:30 EDT. Gaps between dots are unsampled time.';
    drawTimeline($('toolViz'),{street:r.records.street.points,bay:r.records.bay.points});
   }else{
    if(r.trial){showPair(r.original,'Full record');showPair(r.trial,'One omitted')}
    else r.pairs.forEach(p=>showPair(p,String(p.year)));
    summary='EDT · Each row pair shows order on its own scale. Timing alone cannot establish cause.';
   }
   $('toolSummary').textContent=summary;
   $('toolJson').textContent=JSON.stringify(r,null,2);$('toolRaw').hidden=false;
  }catch(err){
   if(job!==pending)return;
   last=null;$('toolScene').hidden=true;$('toolViz').replaceChildren();
   $('toolSummary').textContent=err instanceof RangeError?'No matching observation. Try street 10:28:44 or bay 10:30:00.':'Snapshot unavailable. Check the connection and run again.';
  }finally{if(job===pending)$('runTool').disabled=false}
 };
}
