import {peakPairs} from '../agent/peak-pairs.mjs';
import {order} from '../agent/sensitivity.mjs';
export const seconds=t=>t.split(':').reduce((v,n)=>v*60+Number(n),0);
export const duration=s=>s==null?'no adjacent sample':Math.floor(s/60)+'m '+(s%60)+'s';
export function cadence(points,minutes,offset=0){
 if(![0,6,12,30].includes(minutes))throw RangeError('Unsupported interval');
 if(!Number.isInteger(offset)||offset<0||offset>=(minutes||1))throw RangeError('Unsupported offset');
 let last; // The first partial interval may have index -1.
 const kept=points.filter(([time])=>{
  const bin=minutes?Math.floor((seconds(time)-30600-offset*60)/(60*minutes)):seconds(time);
  if(bin===last)return false;
  last=bin;return true;
 });
 return kept;
}
export function neighbors(points,at){
 const i=points.findIndex(p=>p[0]===at);
 if(i<0)throw RangeError('No sample');
 return {before:i?seconds(at)-seconds(points[i-1][0]):null,after:i+1<points.length?seconds(points[i+1][0])-seconds(at):null};
}
export function sampleView(records,result,minutes=0,offset=0){
 const {omitted,original}=result,kept={};
 for(const id of ['street','bay']){
  const points=records[id].points.filter(([time])=>omitted?.station!==id||omitted.time!==time);
  kept[id]=cadence(points,minutes,offset);
 }
 const [pair]=peakPairs({points:kept.street},{points:kept.bay});
 const gaps=neighbors(records.street.points,original.streetTime);
 const coverage='Street high · '+duration(gaps.before)+' to the previous reading, '+duration(gaps.after)+' to the next. Bay readings every 6 min.';
 const start='08:'+String(30+offset);
 const caption=(minutes?'First sample per '+minutes+' min from '+start+' EDT · '+kept.street.length+' street / '+kept.bay.length+' bay':'All retained timestamps')+
  ' · Street '+pair.streetTime+' / Bay '+pair.bayTime+' EDT · '+order(pair);
 return {pair,coverage,caption,kept,minutes,offset};
}

// Count display settings, not probabilities. Keep the observation window fixed.
export function phaseSweep(records,result,minutes){
 if(!minutes)return [];
 return Array.from({length:minutes},(_,offset)=>sampleView(records,result,minutes,offset).pair);
}
