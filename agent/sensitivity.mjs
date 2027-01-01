import {peakPairs} from './peak-pairs.mjs';
const stations=['street','bay'];
function valid(points){
 return Array.isArray(points)&&points.length>=2&&points.length<=300&&points.every((p,i)=>
  Array.isArray(p)&&p.length===2&&typeof p[0]==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(p[0])&&
  (!i||p[0]>points[i-1][0])&&Number.isFinite(p[1])&&p[1]>=0);
}
// Keep the earlier timestamp on ties, exactly as the measured peak calculation does.
// Only dropping the first occurrence of either maximum can change its timestamp.
export function sensitivity(street,bay,omit=null){
 if(!valid(street?.points)||!valid(bay?.points))return null;
 const sets={street:street.points,bay:bay.points};
 const pair=data=>peakPairs({points:data.street},{points:data.bay})[0];
 const original=pair(sets),counts={street:sets.street.length,bay:sets.bay.length};
 let omitted=null,kept=sets;
 if(omit!==null){
  if(!stations.includes(omit?.station))return null;
  const {station,time}=omit;
  const row=sets[station].find(p=>p[0]===time);
  if(!row)return null;
  omitted={station,time,value:row[1]};
  kept={...sets,[station]:sets[station].filter(p=>p!==row)};
 }
 const trial=pair(kept),flips=[],ties={};
 for(const station of stations){
  const time=original[station+'Time'],value=original[station+'Value'];
  if(pair({...sets,[station]:sets[station].filter(p=>p[0]!==time)}).deltaSeconds*original.deltaSeconds<0)
   flips.push({station,time,value});
  ties[station]=kept[station].filter(p=>p[1]===trial[station+'Value']).map(p=>p[0]);
 }
 return {original,trial,omitted,flips,counts,ties};
}
export const order=p=>p.deltaSeconds===0?'Same sample time':(p.deltaSeconds<0?'Street':'Bay')+' first by '+Math.abs(p.deltaSeconds)+' s';
export const sensitivityLimit='This tests missing data. It cannot establish flow direction, travel time or cause.';
export function explainTest(result){
 const {trial,original,omitted,ties}=result;
 if(!omitted)return 'All samples · '+order(original)+'.';
 const id=omitted.station;
 const unchanged=original.deltaSeconds===trial.deltaSeconds;
 const reason=unchanged?'Neither peak time changed.':'The remaining '+id+' maximum moves to '+trial[id+'Time']+' EDT.';
 return '20 Sep 2024 · Original observations · '+order(original)+
  '.\nTest copy · Omit the '+id+' reading at '+omitted.time+' EDT. '+reason+
  (ties[id].length>1?' Equal maxima at '+ties[id].join(' and ')+'. Earliest used.':'')+
  '\n'+order(trial)+' · Street '+trial.streetTime+' · Bay '+trial.bayTime+' EDT. '+sensitivityLimit;
}
export function requestedTest(q){
 const m=String(q).match(/\bomit (street|bay) sample #(\d{1,3})\b/i);
 return m?{station:m[1].toLowerCase(),sample:Number(m[2])}:null;
}
export function runTest(records,{station,sample}){
 if(!stations.includes(station)||!Number.isInteger(sample))return null;
 const time=records[station]?.points?.[sample-1]?.[0];
 return sensitivity(records.street,records.bay,{station,time});
}

// Challenge the unmodified public record. Each trial starts from the same two
// arrays, never from another omission or a coarser teaching view.
export function auditSamples({street,bay}){
 const base=sensitivity(street,bay);
 if(!base)return null;
 const changed=[],ties=[],total=base.counts.street+base.counts.bay;
 for(const station of stations){
  const series=station==='street'?street:bay;
  for(const [time,value] of series.points){
   const subset={...series,points:series.points.filter(row=>row[0]!==time)};
   const [p]=peakPairs(station==='street'?subset:street,station==='bay'?subset:bay);
   const row={station,time,value,trial:p};
   if(p.deltaSeconds*base.original.deltaSeconds<0)changed.push(row);
   else if(p.deltaSeconds===0)ties.push(row);
  }
 }
 const conclusion=changed.length?'The order depends on which samples survive.':'No single omission reversed the order.';
 const text=['Original · '+order(base.original)+'.',changed.length+' of '+total+' single omissions reverse the order. '+ties.length+' produce a tie.',
  ...changed.map(r=>'Remove '+r.station+' '+r.time+' EDT → '+order(r.trial)+'.'),
  conclusion+' The measured values in the original record stay intact. '+sensitivityLimit].join('\n');
 return {total,changed,ties,text,original:base.original};
}
export const wantsAudit=q=>/\bchallenge (?:my|the|this|your) conclusion\b|\btest (?:all|every) (?:\d+ )?single[- ](?:sample )?omissions?\b|逐条排除|挑战结论/i.test(q);
export const auditPrompt='Challenge my conclusion for Queens on 20 Sep 2024. Ask City Records and Water for fresh records. Test every single omission separately. Which readings reverse the order and what remains uncertain? Do not change the scene.';
