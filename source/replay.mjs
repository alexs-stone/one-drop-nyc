import {limits} from './scenario.mjs';
const fields=Object.keys(limits);
// The URL is a bounded recipe. It never grants access, replays a prompt or
// contains the report, source payloads or the walker's coordinates.
export function recipe(result,minutes,scene){
 const omit=result.omitted;
 const fieldsOnly=[1,omit?.station||'none',omit?.time||'-',minutes];
 if(scene?.ok)fieldsOnly.push(scene.cell,scene.time,...fields.map(k=>scene.settings[k]),Number(scene.settings.gate));
 const raw='#queens='+fieldsOnly.join(',');
 return parseRecipe(raw)?raw:null;
}
export function parseRecipe(hash){
 if(!hash.startsWith('#queens=')||hash.length>105)return null;
 const parts=hash.slice(8).split(',');
 if(![4,12].includes(parts.length)||parts[0]!=='1')return null;
 const [,station,time,minutes]=parts;
 if(!['0','6','12','30'].includes(minutes))return null;
 const clock=/^(?:08:[3-5]\d|09:[0-5]\d|1[012]:[0-5]\d|13:(?:[012]\d|30))$/;
 if(station==='none'?time!=='-':!['street','bay'].includes(station)||time.length!==8||time>'13:30:00'||!clock.test(time.slice(0,5))||!/^:[0-5]\d$/.test(time.slice(5)))return null;
 const plan={omission:station==='none'?'':station+'/'+time,minutes:Number(minutes)};
 if(parts.length===12){
  if(!/^(?:[1-9]|[1-8]\d|9[0-4])$/.test(parts[4])||!clock.test(parts[5])||!['0','1'].includes(parts[11]))return null;
  plan.scene={cell:Number(parts[4]),time:parts[5],gate:parts[11]==='1'};
  for(const [i,k] of fields.entries()){
   const s=parts[i+6],v=Number(s),[lo,hi]=limits[k];
   if(!/^-?\d{1,3}$/.test(s)||v<lo||v>hi||v%5)return null;
   plan.scene[k]=v;
  }
 }
 return plan;
}
