import {stations,views,limits} from './scenario.mjs';
import {cellReports} from './cell-report.mjs';
const reports=cellReports();
export const bindCellReports=reports.bind;
const units={rain:'Peak intensity in mm/h',tide:'Bay offset in cm',soak:'Rain absorbed in percent',drain:'Drain capacity in percent',shift:'Rain peak shift in minutes from 10:30, positive means later'};
const props={
 time:{type:'string',description:'HH:MM in New York EDT, from 08:30 through 13:30.'},
 cell:{type:'integer',minimum:1,maximum:94,description:'Move to a numbered street cell (1–94). Omit site when specifying cell.'},
 site:{type:'string',enum:stations},view:{type:'string',enum:views,description:'block for a neighborhood, life for people and animals, district for a map, street for depth, stack for four layers, slice for cutaway.'},
 gate:{type:'boolean',description:'Enable coastal inflow.'},reference:{type:'boolean',description:'When true reset all weather and drain controls to the experiment defaults before applying the other fields.'}
};
for(const [key,[minimum,maximum]] of Object.entries(limits))props[key]={type:'integer',minimum,maximum,description:units[key]+'. Multiples of 5 only.'};
Object.assign(props,{
 storage:{type:'boolean',description:'Hong Kong only. Hypothetical Morse Park tank, capacity 47000 m³.'},
 area:{type:'integer',minimum:10,maximum:90,description:'HK assumed catchment area in ha, step 5.'},
 diversion:{type:'integer',minimum:0,maximum:100,description:'HK assumed diversion percent, step 5.'},
 useGauges:{type:'boolean',description:'HK and York only. Use recorded inputs or the idealized scenario. Depth remains simulated.'},
 caseCity:{type:'string',enum:['hk','york'],description:'Required for HK or York comparisons and edits. Omit for New York. Use cells 1–28.'},
 minute:{type:'integer',minimum:0,maximum:120,description:'Minutes from 23:00 HKT (Hong Kong) or 18:00 GMT (York).'},
 inflow:{type:'integer',minimum:0,maximum:90,description:'York Foss inflow in m³/s.'},
 pumps:{type:'integer',minimum:0,maximum:8,description:'York running pumps before stopping.'},
 ouse:{type:'integer',minimum:-50,maximum:100,description:'York Ouse offset in cm, steps of 5.'},
 stop:{type:'integer',minimum:15,maximum:90,description:'York stop minute, steps of 5.'},
 open:{type:'boolean',description:'York only. Open the barrier when pumping stops.'}
});
for(const [k,max,label] of [['rain',250,'one-hour rainfall in mm, step 0.1'],['drain',180,'inlet capacity in mm/h'],['soak',80,'percent absorbed'],['shift',60,'delay in minutes']]){
 const prop=props[k];
 prop.description+=' HK only: 0–'+max+' '+label+'.';
 prop.maximum=Math.max(max,prop.maximum);
 if(k==='rain')prop.type='number';
}
export function registerActions(registry){
 registry.register({name:'test_sample_sensitivity',effect:'read',
  description:'Requires fresh City Records and Water replies. Use station all and omit sample for a complete challenge, or street/bay with one requested one-based sample. No scene change.',
  inputSchema:{type:'object',properties:{station:{type:'string',enum:['street','bay','all']},sample:{type:'integer',minimum:1,maximum:52}},required:['station'],additionalProperties:false},
  execute:args=>window.dropTestThisTurn?.(args)??{ok:false,reason:'This test requires both replies this turn.'}});
 for(const [name,method,effect,description,properties] of [
  ['read_scene','read','read','Read the current simulated scene, reference and four depth changes. Only for a requested simulation view.',{}],
  ['compare_scene','compare','read','Calculate a hypothetical scenario against the same-time reference without moving the page. Specify at least one change.',props],
  ['set_scene','set','write','Only when explicitly asked, pause and move the visible 3D scene, time or settings. Unspecified fields stay unchanged. Reversible with Undo.',props],
  ['undo_scene','undo','write','Only if the visitor asks to undo, restore the previous scene settings, time and view.',{}]
 ])registry.register({name,effect,description,inputSchema:{type:'object',properties,additionalProperties:false},
  execute:args=>{
   if(window.dropTurnCityStale?.())return {ok:false,reason:'City changed while the turn was in progress.'};
   if(window.atlas&&window.atlas.city!=='ny')return window.atlas.action(method,args);
   const result=window.dropScene?.[method](args)??{ok:false,reason:'The simulation is not available.'};
   return reports.record(method,args,result);
  }});
}
