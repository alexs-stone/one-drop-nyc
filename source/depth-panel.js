import {roads,transects,stationName} from './wts.mjs';
import {nearest} from './survey.mjs';
import {surveyData} from './wts-survey.mjs';
import {surveyLayer} from './survey-layer.js';

const $=id=>document.getElementById(id);
const distance=(p,q)=>Math.round(Math.hypot(p.x-q.x,p.y-q.y));
const header=`<form method="dialog"><button aria-label="Close depth survey">×</button></form>
 <div class="cap">Wong Tai Sin · 7–8 Sep 2023</div><h2 id="depthTitle">How high did the water reach?</h2>`;

export function depthPanel(readRecords,move){
 const modal=$('depthDialog');
 let cell,selected,displayed,waiting=false;
 function dismiss(){
  if(modal.open)modal.close();
  selected=displayed=cell=null;
  modal.replaceChildren();
 }
 modal.addEventListener('close',()=>{if(!modal.open)dismiss()});
 function refresh(){
  if(!modal.open)return;
  const record=readRecords().street;
  if(displayed&&record===displayed)return;
  const data=surveyData(record);
  if(!data){
   if(displayed){dismiss();return}
   modal.classList.add('compact');
   modal.innerHTML=header+`<p>Explore post-storm flood marks and interviews on a map. Each reading describes the whole storm. The simulation clock stays separate.</p>
    <p>${window.localStations?'Read the public Hong Kong survey from City Records. This does not start an AI request.':'Open the survey saved in this offline file.'}</p>
    <button id="depthRead">${waiting?'Reading…':window.localStations?'Read City Records':'Show saved survey'}</button>
    <span role="status" id="depthStatus"></span>`;
   $('depthRead').disabled=waiting;
   $('depthRead').onclick=async()=>{
    if(waiting)return;
    waiting=true;
    try{await window.atlas.readArchive('street')}
    finally{
     waiting=false;
     if(modal.open&&!displayed){
      refresh();
      $('depthStatus').textContent=' No verified survey available. Retry the read.';
     }
    }
   };
   return;
  }
  displayed=record;
  modal.classList.remove('compact');
  const model=transects[cell-1],{rows,stats,points}=data;
  const near=nearest(rows,model.x,model.y).rows[0];
  const highest=rows.find(r=>r.depthCm===stats.high);
  const sorted=[...rows].sort((a,b)=>b.depthCm-a.depthCm||a.id-b.id);
  modal.innerHTML=header+`<div class="depthMeta">${stats.count} surveyed maxima · ${stats.places} published coordinates · ${stats.low}–${stats.high} cm · median ${stats.median} cm</div>
   <div class="depthLayout"><div>
    <div class="depthKey"><span>● Survey</span><span>◉ Selected</span><span>⊞ Cell ${cell} · ${stationName(cell-1)}</span></div>
    <svg id="depthMap" viewBox="0 0 620 300" role="img" aria-label="Survey coordinates and current model cell. North up. Use the list to select a survey reading."></svg>
    <div id="depthDetail" aria-live="polite"></div>
    <div class="depthTools"><button id="depthNear">Nearest to cell</button><button id="depthHigh">Highest surveyed</button><button id="depthZoom" aria-pressed="false">Zoom in</button></div>
   </div><div><div class="depthHead">Event maxima <small>Source ID · cm</small></div>
    <div id="depthList" role="group" aria-label="All source records, highest first">${sorted.map(r=>`<button data-row="${r.id}" aria-label="Record ${r.id}, ${r.depthCm} centimetres"><span>#${r.id}</span><i style="width:${100*r.depthCm/stats.high}%"></i><b>${r.depthCm}</b></button>`).join('')}</div>
   </div></div>
   <p class="depthNote">Surveyed on 9 Sep using flood marks and interviews. No peak times. Some rows share coordinates. These are approximate locations, not readings at a modeled cell. Changing rain or storage leaves the survey unchanged.</p>
   <div class="depthCredit"><a href="${record.url}" target="_blank" rel="noreferrer">Long &amp; Duan · Zenodo v2 ↗</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> · Observed column clipped to this map, converted to cm and HK grid metres.</div>`;
  let detail=false;
  function pick(id){
   const row=rows.find(r=>r.id===id);
   if(!row)return;
   selected=row.id;
   const same=rows.filter(p=>p.x===row.x&&p.y===row.y&&p.id!==id);
   const target=nearest(transects,row.x,row.y);
   const probe=target.rows[0].id+1;
   $('depthMap').innerHTML=surveyLayer(roads,points,selected,model,detail);
   $('depthMap').setAttribute('aria-label',(detail?'Survey detail, model cell may be outside view. ':'Map and current model cell. ')+'North up. Use the list to select a reading.');
   $('depthDetail').innerHTML=`<div><small>Survey #${id} · event maximum</small><strong>${row.depthCm} cm</strong></div>
    <div>About ${distance(row,model)} m from cell ${cell}<br>
    <small>HK80 · E ${838000+row.x} · N ${822500+row.y}</small>
    ${same.map(p=>`<button data-row="${p.id}">Same coordinates · #${p.id} · ${p.depthCm} cm</button>`).join('')}</div>`;
   if(probe!==cell){
    const jump=document.createElement('button');jump.id='depthMove';
    jump.textContent='Visit nearest model cell '+probe+' (~'+Math.round(target.metres)+' m)';
    jump.onclick=()=>{dismiss();move(probe)};
    $('depthDetail').lastElementChild.append(jump);
   }
   const list=$('depthList');
   for(const b of list.children){
    const on=Number(b.dataset.row)===selected;
    b.setAttribute('aria-pressed',String(on));
    if(on)list.scrollTop=b.offsetTop-(list.clientHeight-b.offsetHeight)/2;
   }
  }
  $('depthMap').onclick=e=>pick(Number(e.target.dataset.surveyId));
  for(const el of [$('depthList'),$('depthDetail')])el.onclick=e=>pick(Number(e.target.closest('[data-row]')?.dataset.row));
  $('depthZoom').onclick=()=>{
   detail=!detail;
   $('depthZoom').textContent=detail?'Full map':'Zoom in';
   $('depthZoom').setAttribute('aria-pressed',String(detail));
   pick(selected);
  };
  $('depthNear').onclick=()=>pick(near.id);
  $('depthHigh').onclick=()=>pick(highest.id);
  pick(near.id);
 }
 return {refresh,dismiss,open(id){
  cell=id;modal.showModal();refresh();modal.scrollTop=0;
  modal.querySelector('form button')?.focus({preventScroll:true});
 }};
}
