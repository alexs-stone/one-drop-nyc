import data from './site-surveys.json' with {type:'json'};
export const surveys=data;
const valid=(rows,n)=>Array.isArray(rows)&&rows.length>0&&rows.every((r,i)=>
 Array.isArray(r)&&r.length===n&&r.every(Number.isFinite)&&
 (n===2?(!i||rows[i-1][0]<r[0]):r[0]<r[1]&&r[2]>=0&&(!i||rows[i-1][1]<=r[0])));
export function observationAt(rows,minute){
 if(!valid(rows,2)||!Number.isFinite(minute))return null;
 return rows.find(([time])=>time===minute)?.[1]??null;
}
export function intervalTotal(rows,minute){
 if(!valid(rows,3)||!Number.isFinite(minute))return null;
 return rows.find(([start,end])=>minute>start&&minute<=end)?.[2]??null;
}
const [[hour,first],[finish,total]]=data.hk.totals;
export const rainfall=[[0,hour,first],[hour,finish,Math.round((total-first)*10)/10]];
export function measured(city,minute){
 if(city==='hk')return {accumulationMm:observationAt(data.hk.totals,minute)};
 throw RangeError('Unknown observation site.');
}
