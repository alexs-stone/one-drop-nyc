import {peakPairs} from '../agent/peak-pairs.mjs';
import {order,auditSamples,sensitivityLimit} from '../agent/sensitivity.mjs';
import {sampleView} from './sampling.mjs';
import {recipe} from './replay.mjs';

const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function reportHTML(records,result,scene,{minutes=0,offset=0,audit}={}){
 if(!records.street||!records.bay||!result)throw Error('Two records required');
 const parts=[],line=(title,value)=>parts.push('<h2>'+escape(title)+'</h2><p>'+escape(value)+'</p>');
 const {original:p,trial,omitted,counts,ties}=result;
 const test=audit||auditSamples(records),v=sampleView(records,result,minutes,offset);
 const question=omitted?'Does removing the '+omitted.station+' reading at '+omitted.time+' change the order?':
  minutes?'Does a '+minutes+'-minute sampling interval change the order?':'Can one missing reading reverse the order?';
 const row=(name,pair)=>'<tr><th>'+escape(name)+'</th><td>'+escape(pair.streetTime)+'</td><td>'+escape(pair.bayTime)+'</td><td>'+escape(order(pair))+'</td></tr>';
 parts.push('<table><thead><tr><th>20 Sep 2024</th><th>Street · EDT</th><th>Bay · EDT</th><th>Sample order</th></tr></thead><tbody>'+
  row('Original',p)+(omitted?row('One omitted',trial):'')+(minutes?row(minutes+' min bins',v.pair):'')+'</tbody></table>');
 line('01  /  Evidence for the original order',
  'Beach 84th · '+counts.street+' samples · '+p.streetValue+' cm at '+p.streetTime+' EDT\nInwood · '+counts.bay+' samples · '+p.bayValue+' m NAVD88 at '+p.bayTime+' EDT\n'+v.coverage+' Compare times only.');
 const prior=peakPairs(records.street,records.bay).find(x=>x.year===2023);
 const other=[];
 if(prior)other.push('29 Sep 2023 · '+order(prior)+' · separate event, summary peaks only.');
 if(records.rain)other.push('JFK reported trace rain. An airport total cannot rule out local rain.');
 if(records.drain)other.push(records.drain.inlets+' mapped inlets. The map cannot establish which were obstructed.');
 if(other.length)line('02  /  Context',other.join('\n'));
 const copy=[];
 if(omitted){
  const id=omitted.station;
  copy.push('Omitted '+id+' '+omitted.time+' EDT · '+omitted.value+(id==='street'?' cm':' m NAVD88')+'. Retained high '+trial[id+'Value']+(id==='street'?' cm':' m NAVD88')+'.');
  if(ties[id].length>1)copy.push('Equal highs at '+ties[id].join(' and ')+'. Earliest used.');
 }
 if(minutes)copy.push(v.caption+'. Retain the first available reading per bin after any removal. No interpolation.');
 copy.push('20 Sep 2024 only · '+test.changed.length+' out of '+test.total+' single omissions reverse the original order. This is not a probability.');
 for(const c of test.changed)copy.push(c.station+' '+c.time+' removed → '+order(c.trial)+'.');
 line('03  /  Counterexamples · '+(audit?'fresh two-source check':'local calculation'),copy.join('\n'));
 line('04  /  Still unknown',sensitivityLimit+' Check local rainfall, pipe connections and a time-matched inspection.');
 if(scene?.ok){
  const s=scene.settings,diff=Number((scene.depthCm-scene.referenceDepthCm).toFixed(1));
  line('05  /  Separate 2024 teaching model','Cell '+scene.cell+' · '+scene.time+' EDT · '+scene.depthCm+' cm vs '+scene.referenceDepthCm+' cm under the reference storm ('+(diff>0?'+':'')+diff+' cm).\nRain '+s.rain+' mm/h · bay offset '+s.tide+' cm · drainage '+s.drain+'% · absorption '+s.soak+'% · peak shift '+s.shift+' min · coastal exchange '+(s.gate?'on':'off')+'.\nReference · 85 mm/h, +25 cm, 65% drainage, 15% absorption, shift 0 min, exchange on. Several settings may differ. Not a calibrated prediction.');
 }
 const refs={street:'NYC FloodNet · data.cityofnewyork.us/d/aq7i-eu5q',bay:'USGS · waterdata.usgs.gov/monitoring-location/USGS-01311850/',rain:'NOAA Daily Summaries · JFK USW00094789',drain:'NYC DEP · data.cityofnewyork.us/d/2w2g-fk3i'};
 line('Sources at export',Object.keys(refs).filter(k=>records[k]).map(k=>refs[k]).join('\n'));
 const hash=recipe(result,minutes,scene,offset);
 if(hash)parts.push('<p><a rel="noreferrer" href="https://onedrop-nyc.pages.dev/'+escape(hash)+'">Reproduce with public records ↗</a> · Read the two archives again, then apply. No grants or chat included.</p>');
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>One Drop · Queens evidence</title><style>@page{margin:12mm}body{font:14px/1.4 system-ui;margin:4% auto;padding:0 5%;max-width:740px;color:#143833}h1{font:32px Georgia;margin:10px 0}h2{font-size:15px;color:#086258;margin:14px 0 3px}p{white-space:pre-line;margin:4px 0;overflow-wrap:anywhere}small{letter-spacing:1px}table{border-collapse:collapse;font-size:13px;width:100%;text-align:left;border-top:2px solid #086258}th,td{padding:5px;border-bottom:1px solid #95b5ab}td:last-child{font-weight:600}a{color:#086258}@media(max-width:480px){th,td{padding:3px;font-size:11px}}@media print{body{padding:0;margin:0;font-size:9pt;line-height:1.26}h1{font-size:17pt}h2{font-size:10pt;margin:7px 0 2px}table{font-size:9pt}}</style><small>ONE DROP　/　QUEENS　/　08:30–13:30 EDT</small><h1>'+escape(question)+'</h1>'+parts.join('')+'</html>';
}
export function downloadReport(records,result,scene,options){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([reportHTML(records,result,scene,options)],{type:'text/html;charset=utf-8'}));
 a.download='One-Drop-Queens-report.html';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
