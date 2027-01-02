import cases from './cases.json' with {type:'json'};
import {transects} from './wts.mjs';
import {nearest,locations,summary} from './survey.mjs';

const source=cases.hk.street;
// The public archive pins this compact array in the verified case bytes.
// Never expose the local copy in an answer or report without a matching read.
export function surveyData(record){
 if(!record||Object.keys(source).some(key=>record[key]!==source[key]))return null;
 const rows=JSON.parse(record.maxima).map(([id,x,y,depthCm])=>({id,x,y,depthCm}));
 return {rows,points:locations(rows),stats:summary(rows)};
}
export function nearby(record,cell){
 const model=transects[cell-1],data=surveyData(record);
 if(!model||!data)return '';
 const p=nearest(data.rows,model.x,model.y);
 const readings=p.rows.map(r=>'#'+r.id+' · '+r.depthCm+' cm').join(' and ');
 return 'Nearest published survey location · about '+Math.round(p.metres)+' m from model cell '+cell+
  '. Event maxima '+readings+'. Approximate location only. No matching minute or cell measurement.';
}
export function surveyReport(record,cell){
 const data=surveyData(record);
 if(!data)return [];
 return ['FIELD SURVEY · EVENT MAXIMA ONLY · 7–8 SEP 2023',nearby(record,cell),
  'Long & Duan (2025) · Zenodo 15226732 v2 · CC BY 4.0 · https://creativecommons.org/licenses/by/4.0/',
  'Observed column only. Clipped to the map, converted to cm and rounded HK 1980 Grid metres. Coordinates are approximate. All IDs retained, including repeated coordinates. No peak timestamps.',
  ['Source ID | East | North | Maximum (cm)',...data.rows.map(r=>[r.id,r.x+838000,r.y+822500,r.depthCm].join(' | '))].join('\n')];
}
