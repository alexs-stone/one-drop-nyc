import {surveyReport} from './wts-survey.mjs';
import {settings,reference,simulate,localTime} from './basin.mjs';
import {transects,stationName,capacity,profileLabel} from './wts.mjs';
import {stops} from './travel.mjs';
import {experimentFormat} from './experiment-format.mjs';

// Keep links small and strictly numerical. A replay cannot carry permission,
// an agent instruction, a user question, evidence or an arbitrary file URL.
const fields=['rain','drain','soak','shift','area','diversion','storage','useGauges','burst'];
export function experimentLink({settings:p,cell,minute,view}){
 return '#wts='+[1,cell,minute,stops.indexOf(view),...fields.map(k=>Math.round(Number(p[k])*(k==='rain'?10:1)))].join('.');
}
export function parseExperiment(hash){
 if(typeof hash!=='string'||!experimentFormat.test(hash))return null;
 const [version,cell,minute,view,...numbers]=hash.slice(5).split('.').map(Number);
 if((numbers[8]&&!numbers[7])||version!==1||cell<1||cell>transects.length||minute>120||!stops[view]||numbers.slice(6).some(x=>x>1))return null;
 const patch=Object.fromEntries(fields.map((k,i)=>[k,i>=6?!!numbers[i]:i===0?numbers[i]/10:numbers[i]]));
 try{
  const p=settings('hk',reference('hk'),patch);
  return {caseCity:'hk',cell,minute,view:stops[view],...p};
 }catch{return null}
}
export const hkt=t=>localTime('hk',t)+' HKT';
const cm=x=>+(100*x).toFixed(1);
export function summarize(base,withTank,cell,minute){
 const at=withTank[minute],fill=withTank.findIndex(f=>f.tank.stored>=capacity);
 const off=cm(base[minute].depth[cell]),on=cm(at.depth[cell]);
 const difference=+(on-off).toFixed(1);
 const peak=withTank.reduce((i,f,t)=>f.depth[cell]>withTank[i].depth[cell]?t:i,0);
 const reason=transects[cell].col>=2?'This section receives local runoff only. The model routes no water from here through the tank.':
  !at.tank.totalIn?'No runoff has reached the tank at this time.':
  !at.tank.stored?'The selected settings divert no water into the tank.':
  difference===0?'Both estimates are equal at the displayed precision. Check the full timeline.':
  'Only the extra runoff reaching this section is reduced. Local rain still falls here.';
 return {off,on,difference,reason,fill,peak,peakCm:cm(withTank[peak].depth[cell]),stored:Math.round(at.tank.stored)};
}
export function trial({settings:p,minute,cell}){
 const profiles=p.useGauges?[false,true]:[false];
 return profiles.map(burst=>{
  const run=storage=>simulate('hk',{...p,burst,storage});
  return {burst,name:p.useGauges?(burst?'Front-loaded':'Even'):'Idealized',...summarize(run(false),run(true),cell-1,minute)};
 });
}
export function reportText(s,rows,records){
 const p=s.settings,probe=transects[s.cell-1],grid='E '+Math.round(838000+probe.x)+' · N '+Math.round(822500+probe.y);
 const recordLines=Object.values(records).map(r=>[r.source,r.text,r.limit,r.url].join('\n'));
 return ['ONE DROP   /   HONG KONG   /   WONG TAI SIN',
  '7–8 Sep 2023 · '+(s.minute<60?'7 Sep ':'8 Sep ')+hkt(s.minute)+' · '+stationName(s.cell-1)+' · cell '+s.cell,
  'HK 1980 Grid · '+grid,
  profileLabel(s.cell-1)+' · '+(probe.col>=4?'Run-on depends on relative terrain along this section. The factor is uncalibrated.':'Run-on is a teaching assumption.'),'','MODEL EXPERIMENT · NO MATCHED MINUTE READING',
  'Selected view · '+(p.storage?'with storage':'no storage')+' · '+(p.useGauges?(p.burst?'front-loaded':'even'):'idealized'),
  'Rain setting '+p.rain+' mm · delay '+p.shift+' min · absorption '+p.soak+'% · inlet '+p.drain+' mm/h',
  'Catchment '+p.area+' ha · diversion '+p.diversion+'% · initial storage empty · no release for two hours.',
  ...rows.map(r=>[r.name+' · no tank '+r.off.toFixed(1)+' cm → with tank '+r.on.toFixed(1)+' cm',
   'Stored by selected time '+r.stored+' m³ · '+(r.fill<0?'Tank never fills in this run':'First full at '+hkt(r.fill)),
   'With storage · '+(r.peakCm?'first peak '+r.peakCm+' cm at '+hkt(r.peak):'no measurable ponding at 0.1 cm precision')].join('\n')),
  rows.find(r=>r.burst===(p.useGauges&&p.burst)).reason,
  p.useGauges?'HQ proxy 4.9 km away. Even and front-loaded profiles preserve each input hour before any time shift. Minute values are assumptions.':'Idealized pulse only. No measured minute pattern.',
  'Model cells are separate probes. Do not sum them as district flood volume. No reconstruction or forecast.','',
  'ARCHIVE EXTRACTS IN THIS VIEW · '+recordLines.length+'/4',
  ...recordLines,...surveyReport(records.street,s.cell),'','Model settings only · '+experimentLink(s)].join('\n\n');
}
