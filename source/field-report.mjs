import {peakPairs} from '../agent/peak-pairs.mjs';
import {order,explainTest,sensitivityLimit} from '../agent/sensitivity.mjs';

const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function reportHTML(records,result,scene){
 if(!records.street||!records.bay||!result)throw Error('Two records required');
 const paragraphs=[];
 const line=(title,value)=>paragraphs.push('<h2>'+escape(title)+'</h2><p>'+escape(value)+'</p>');
 const {original:p,counts}=result;
 line('01   /   What did the two stations record?',
  'Beach 84th · '+counts.street+' samples · '+p.streetValue+' cm at '+p.streetTime+' EDT\nInwood · '+counts.bay+' samples · '+p.bayValue+' m NAVD88 at '+p.bayTime+' EDT\n'+order(p)+'. Different units and locations. Compare timestamps only.');
 const prior=peakPairs(records.street,records.bay).find(x=>x.year===2023);
 if(prior)line('29 September 2023   /   Separate historical event',order(prior)+'. Street '+prior.streetTime+' EDT · Bay '+prior.bayTime+' EDT. Only summary peaks are used.');
 if(records.rain)line('Atmosphere','JFK reported trace rain. A daily airport reading cannot rule out local rain.');
 if(records.drain)line('Infrastructure',records.drain.inlets+' mapped inlets. A map cannot establish which were obstructed.');
 line('02   /   What changes if one sample is missing?',explainTest(result)+'\n'+result.flips.length+' out of '+(counts.street+counts.bay)+' single omissions reverse the order. This is not a probability. '+(result.omitted?'':sensitivityLimit));
 line('03   /   What remains unknown?','The bay gauge samples every six minutes. High bay water could slow drainage, but the records do not establish a cause. Check local rainfall, pipe connections and a time-matched inspection.');
 if(scene?.ok){
  const s=scene.settings,diff=Number((scene.depthCm-scene.referenceDepthCm).toFixed(1));
  line('04   /   Separate 2024 teaching model','Cell '+scene.cell+' · '+scene.time+' EDT · '+scene.depthCm+' cm vs '+scene.referenceDepthCm+' cm under the reference storm ('+(diff>0?'+':'')+diff+' cm).\nRain '+s.rain+' mm/h · bay offset '+s.tide+' cm · drainage '+s.drain+'% · absorption '+s.soak+'% · peak shift '+s.shift+' min · coastal exchange '+(s.gate?'on':'off')+'.\nReference storm · 85 mm/h, +25 cm, 65% drainage, 15% absorption, shift 0 min, exchange on. These settings may differ in several ways. This is not a calibrated prediction.');
 }
 const refs={street:'NYC FloodNet · data.cityofnewyork.us/d/aq7i-eu5q',bay:'USGS Inwood · waterdata.usgs.gov/monitoring-location/USGS-01311850/',rain:'NOAA Daily Summaries · JFK USW00094789',drain:'NYC DEP · data.cityofnewyork.us/d/2w2g-fk3i'};
 line('Sources included at export',Object.keys(refs).filter(k=>records[k]).map(k=>refs[k]).join('\n')+'\nQueens · 20 Sep 2024 · 08:30–13:30 EDT. Reproduce with the One Drop public archive kit. This local snapshot does not grant AI access. Removing a source later cannot recall a downloaded copy.');
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>One Drop · Queens evidence</title><style>@page{margin:14mm}body{font:14px/1.45 system-ui;margin:5% auto;padding:0 5%;max-width:720px;color:#143833}h1{font:36px Georgia;border-bottom:2px solid #167268;padding-bottom:12px}h2{font-size:15px;color:#086258;margin:16px 0 4px}p{white-space:pre-line;margin:0;overflow-wrap:anywhere}small{letter-spacing:2px}@media print{body{padding:0;margin:0;font-size:10pt}h1{font-size:22pt}h2{font-size:11pt;margin-top:10px}}</style><small>ONE DROP　 /　 QUEENS　 /　 FIELD REPORT</small><h1>Which peak came first?</h1>'+paragraphs.join('')+'</html>';
}
export function downloadReport(records,result,scene){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([reportHTML(records,result,scene)],{type:'text/html;charset=utf-8'}));
 a.download='One-Drop-Queens-report.html';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
