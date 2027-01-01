// First/last sample and count describe coverage. They do not establish
// continuity, calibration, or an identical set of intermediate observations.
export const sensor='Q-beach-84-st-0me680';
const profile=(date,peak,at,start,end,count)=>({
 sensor,date,peak,at,unit:'cm',window:{start,end,count,zone:'EDT'}
});
export const reference={
 '2023-09-29':profile('2023-09-29',42.29,'08:55:25','06:51:28','23:12:18',170),
 '2024-09-20':profile('2024-09-20',56.01,'10:28:44','08:33:17','13:24:41',52)
};
const time=t=>typeof t==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(t);
const seconds=t=>t.split(':').reduce((v,n)=>60*v+Number(n),0);
export function validWindow(w,at,zone){
 if(!w||Object.keys(w).sort().join(',')!=='count,end,start,zone'||w.zone!==zone||
    !time(at)||!time(w.start)||!time(w.end)||w.start>at||at>w.end||!Number.isInteger(w.count))return false;
 return w.count>=new Set([w.start,w.end,at]).size&&w.count<=seconds(w.end)-seconds(w.start)+1;
}
export function archivePeak(street,date){
 if(date==='2024-09-20'&&street?.points?.length){
  const p=street.points,[at,peak]=p.reduce((a,b)=>a[1]>=b[1]?a:b);
  return profile(date,peak,at,p[0][0],p.at(-1)[0],p.length);
 }
 const c=street?.comparison;
 if(date==='2023-09-29'&&c){
  const item=profile(date,c.value,c.at,c.first,c.last,c.n);
  if(!validWindow(item.window,item.at,'EDT'))delete item.window;
  return item;
 }
}
function coverage(item){
 const w=item.window;
 return w?w.start+'–'+w.end+' '+w.zone+' · '+w.count+' samples':'coverage unknown';
}
export function describeReading(item){
 const label=item.synthetic?'Synthetic example':'Unverified supplement';
 const zone=item.station?'UTC':'EDT';
 return label+' · '+(item.station||'Beach 84th')+' · '+item.date+' · '+item.peak+' cm'+
  (item.at?' at '+item.at+' '+zone:' · peak time unknown')+' · '+coverage(item);
}
function sameWindow(a,b){
 return Boolean(a&&b&&a.start===b.start&&a.end===b.end&&a.count===b.count&&a.zone===b.zone);
}
export function comparePeaks(item,actual,saved=false){
 const base=Object.hasOwn(reference,item.date)&&reference[item.date];
 if(item.station)return {state:'context',text:'Cannot compare · Different station and sampling window. It cannot validate or contradict the Queens readings.'};
 if(!base||item.sensor!==sensor||item.unit!=='cm'||!Number.isFinite(item.peak))
  return {state:'context',text:'Cannot compare · Check sensor, date and units.'};
 if(!actual||actual.sensor!==sensor||actual.unit!=='cm'||actual.date!==item.date||!Number.isFinite(actual.peak))
  return {state:'context',text:'City Records did not return a matching record this turn. No verified comparison is possible.'};
 const source=saved?'saved record':'City Records';
 const ref=source+' · '+actual.peak+' cm at '+actual.at+' EDT · '+coverage(actual)+'.';
 if(actual.peak!==base.peak||actual.at!==base.at||actual.window&&!sameWindow(actual.window,base.window))
  return {state:'conflict',text:'Source conflict · City Records returned '+actual.peak+' cm this turn at '+actual.at+' EDT ('+coverage(actual)+'), while the saved reference is '+base.peak+' cm at '+base.at+' EDT ('+coverage(base)+'). Check the original files.'};
 const depth=item.peak===actual.peak,clock=item.at===actual.at;
 if(!depth||item.at&&!clock){
  const why=!depth&&item.at&&!clock?'Depth and peak time differ.':depth?'Equal depths, different peak times.':'Depths differ.';
  return {state:'conflict',text:'Conflicts with '+ref+' '+why+' Check sampling windows before interpreting the difference.'};
 }
 if(!clock||!sameWindow(item.window,actual.window))
  return {state:'partial',text:'Partial agreement · Matches the reported depth in '+ref+' '+(!clock?'Peak time is missing.':!item.window||!actual.window?'Coverage is incomplete.':'Sampling windows or counts differ.')};
 return {state:'match',text:'Agrees with '+ref+' Depth, time and coverage match. This does not verify the source or intermediate samples.'};
}
export function compareSupplement(item,actual){
 return describeReading(item)+'. '+comparePeaks(item,actual).text+' The original case and simulation are unchanged.';
}
