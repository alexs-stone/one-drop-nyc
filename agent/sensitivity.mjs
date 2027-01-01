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
 if(result.removed){
  const items=result.removed.map(({station,sample,time})=>station+' #'+sample+' at '+time).join(', ');
  return '20 Sep 2024 · Original observations · '+order(original)+'.\nTest copy · Omit together · '+items+' EDT.\n'+
   order(trial)+' · Street '+trial.streetTime+' · Bay '+trial.bayTime+' EDT. Earliest maximum used on ties. '+sensitivityLimit;
 }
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
 const text=String(q);
 if(!/\b(?:omit|remove|exclude)\b/i.test(text)||!text.includes('#'))return null;
 const parts=Array.from(text.matchAll(/\b(street|bay)\s+(?:sample\s*)?#(\d{1,3})\b(?!\.\d)/gi),
  ([,station,sample])=>({station:station.toLowerCase(),sample:Number(sample)}));
 const invalid={invalid:true};
 const tail=text.replace(/\b(street|bay)\s+(?:sample\s*)?#\d+\b/gi,'');
 if(!parts.length||parts.length!==text.split('#').length-1||parts.length>2||
    /\b(?:and|or)\s+(?:(?:street|bay)\s+)?(?:sample|reading)\b|\b(?:and|or)\s+(?:the )?(?:street|bay)\s+(?:high|peak)\b/i.test(tail)||
    /#\d+\s*(?:[-–/]|or\b|to\b|(?:and|,)\s*(?:(?:street|bay)\s+)?(?:sample\s*)?\d)|separately|one by one|do not (?:omit|remove|exclude)/i.test(text))return invalid;
 if(parts.length===1)return parts[0];
 return parts[0].station===parts[1].station&&parts[0].sample===parts[1].sample?invalid:{samples:parts};
}
export function runTest(records,request){
 if(!completeSeries(records)||!request)return null;
 if(request.samples){
  const removed=[],kept={street:{points:[...records.street.points]},bay:{points:[...records.bay.points]}};
  for(const {station,sample} of request.samples){
   if(!stations.includes(station)||!Number.isInteger(sample))return null;
   const row=records[station].points[sample-1],rows=kept[station].points;
   if(!row||!rows.includes(row))return null;
   rows.splice(rows.indexOf(row),1);
   removed.push({station,sample,time:row[0]});
  }
  if(removed.length!==2)return null;
  return {removed,original:peakPairs(records.street,records.bay)[0],trial:peakPairs(kept.street,kept.bay)[0]};
 }
 const {station,sample}=request;
 if(!stations.includes(station)||!Number.isInteger(sample))return null;
 const time=records[station].points[sample-1]?.[0];
 return sensitivity(records.street,records.bay,{station,time});
}

// Challenge the unmodified public record. Each trial starts from the same two
// arrays, never from another omission or a coarser teaching view.
export function auditSamples({street,bay}){
 if(!completeSeries({street,bay}))return null;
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
 const conclusion=changed.length?'Revised conclusion · The order depends on which samples survive. The original lead is not robust to missing data.':'No single omission reversed the order.';
 const text=['20 Sep 2024 · 08:30–13:30 EDT · Original · '+order(base.original)+'.',changed.length+' of '+total+' single omissions reverse the order. '+ties.length+' produce a tie.',
  ...changed.map(r=>'Remove '+r.station+' '+r.time+' EDT → '+order(r.trial)+'.'),
  conclusion+' The measured values in the original record stay intact. '+sensitivityLimit].join('\n');
 return {total,changed,ties,text,original:base.original};
}
export const wantsAudit=q=>/\bchallenge (?:my|the|this|your) conclusion\b|\btest (?:all|every) (?:\d+ )?single[- ](?:sample )?omissions?\b|逐条排除|挑战结论/i.test(q);
export const auditPrompt='Challenge my conclusion for Queens on 20 Sep 2024. Ask City Records and Water for fresh records. Test every single omission separately. Which readings reverse the order and what remains uncertain? Do not change the scene.';

// The archive includes two summary peaks for 2023, but a full series for
// just one event. Apply the same boundary at dispatch and at presentation.
import {dateFits,restrictedClock,stations as requestedStations} from './intent.mjs';
export function experimentScope(question){
 const q=String(question||'').normalize('NFKC');
 if(!q.trim()||requestedStations(q).elsewhere||/\b(?:Hong Kong|York(?! City)|Brooklyn|London|Manhattan|Bronx|Jersey|Paris|Boston|Miami|live|tomorrow|today)\b|约克|香港|今天/i.test(q.replace(/New York/ig,'')))return 'outside';
 if(restrictedClock(q)&&(!/2023/.test(q)||/2024/.test(q)))return 'outside';
 if(/2023/.test(q)&&/2024/.test(q)){
  const remainder=q.replace(/29\s+Sep(?:tember)?\s*,?\s*2023|Sep(?:tember)? 29,? 2023|2023[-/]09[-/]29|2023年9月29日|2023/gi,'');
  return dateFits(remainder,'2024')?'both':'outside';
 }
 if(/2023/.test(q))return dateFits(q,'2023')?'summary':'outside';
 if(/both (?:dates|events|years)|两年/i.test(q))return 'both';
 if(/\d:\d\d|\d+[点时]|中午|午前|下午|上午|此前|以前|之后|期间仅|\b(?:before|after|noon|midnight|morning|afternoon|evening|until|between|earlier than|later than|\d+\s*(?:a|p)\.?m\.?)\b/i.test(q))return 'outside';
 return dateFits(q,'2024')?'series':'outside';
}
export function scopeLimit(scope,pairs){
 if(scope==='outside')return 'Challenge unavailable for that place, date or window. The only full test covers Beach 84th and Inwood, 20 Sep 2024, 08:30–13:30 EDT.';
 const prior=pairs.find(p=>p.year===2023),main=pairs.find(p=>p.year===2024);
 const summary='29 Sep 2023 · '+(prior?order(prior)+' (sampled peaks). ':'Two fresh peak summaries were not returned. ')+
  'Only peak summaries are available. No individual omission test can be made for this event.';
 return scope==='both'?summary+'\n20 Sep 2024 · '+(main?order(main)+'. ':'Fresh pair unavailable. ')+'Only this event has a full series. Ask to test it separately.':summary;
}
const toSeconds=time=>time.split(':').reduce((sum,v)=>sum*60+Number(v),0);
export function completeSeries({street,bay}){
 return [street,bay].every((record,i)=>record?.points?.length===(i?51:52)&&valid(record.points)&&
  record.points.every(([at],j)=>at>='08:30:00'&&at<='13:30:00'&&(!i||toSeconds(at)===30600+j*360)));
}
export function timingRisk(records){
 if(!completeSeries(records))return '';
 const {original,ties}=sensitivity(records.street,records.bay);
 const times=records.bay.points.map(([t])=>toSeconds(t));
 const interval=Math.min(...times.slice(1).map((v,i)=>v-times[i]));
 const gap=Math.abs(original.deltaSeconds);
 const tied=stations.filter(id=>ties[id].length>1);
 if(tied.length)return 'Equal highs at '+tied.map(id=>ties[id].join(' and ')).join(', ')+'. Test which timestamp matters.';
 if(gap>=interval)return '';
 return 'Peak gap '+gap+' s · bay samples '+interval+' s apart. What if the '+original.streetTime+' street reading were missing?';
}
