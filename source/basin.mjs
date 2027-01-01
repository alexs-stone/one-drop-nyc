import {surveys,downstream,rainfall,intervalTotal} from './observed.mjs';
// Two exploratory models, not street surveys. Coordinates are local metres.
// Four north-south transects, each divided into seven illustrative street cells.
export const cells=Array.from({length:28},(_,id)=>{
 const col=Math.floor(id/7),row=id%7;
 return {id,col,row,x:-42+28*col,y:-30+11*row,
  // Tributary area / pond area. The downstream crossings collect more runoff.
  ratio:[1.4,2.25,1.75,1.1][col]*(1.19-row*.07),
  grate:[1.3,.85,1,1.15][col]*(.9+row*.04),
  sill:[9.06,8.78,8.85,8.99][col]+.036*row};
});
export function nearestCell(x,y){
 const clamp=(v,n)=>Math.max(0,Math.min(n,Math.round(v)));
 return 7*clamp((x+42)/28,3)+clamp((y+30)/11,6);
}
export const configs={
 hk:{start:23*60,zone:'HKT',sites:[8,4,16,26],places:['Market dip','Upper terraces','Bus crossing','Hillside'],
  layers:['Rain','Street','Drain','Soil'],focus:52,
  controls:[['rain','Rain in one hour',0,250,.1,'mm'],['drain','Inlet capacity',0,180,5,'mm/h'],['soak','Rain absorbed',0,80,5,'%'],['shift','Storm delay',0,60,5,'min']],
  presets:[['Cloudburst',{rain:158.1,drain:70,soak:15,shift:0}],['Clear drains',{rain:158.1,drain:160,soak:15,shift:0}],['Light rain',{rain:30,drain:70,soak:15,shift:0}]]},
 york:{start:18*60,zone:'GMT',sites:[8,16,2,26],places:['Foss bank','East wharf','West terrace','High street'],
  layers:['Rivers','Barrier','Pumps','Bed'],focus:72,
  controls:[['inflow','Foss inflow',0,90,1,'m³/s'],['pumps','Pumps before stop',0,8,1,''],['ouse','Ouse offset',-50,100,5,'cm'],['stop','Stop after',15,90,5,'min']],
  presets:[['Open',{inflow:42,pumps:8,ouse:0,stop:45,open:true}],['Stay shut',{inflow:42,pumps:8,ouse:0,stop:45,open:false}],['High Ouse',{inflow:42,pumps:8,ouse:60,stop:45,open:true}]]}
};
export const reference=city=>({useGauges:true,...configs[city].presets[0][1]});
export function localTime(city,minute){
 const t=(configs[city].start+minute)%1440;
 return [Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export function settings(city,prior,changes){
 const cfg=configs[city];
 if(!cfg||!changes||typeof changes!=='object'||Array.isArray(changes))throw RangeError('Unknown scenario');
 const next={...prior};
 for(const [key,value] of Object.entries(changes)){
  const spec=cfg.controls.find(c=>c[0]===key);
  if(spec){
   const [,,lo,hi,step]=spec;
   if(!Number.isFinite(value)||value<lo||value>hi||Math.abs(value/step-Math.round(value/step))>1e-6)
    throw RangeError('Check the range and step for '+key);
  }else if(typeof value!=='boolean'||(key!=='useGauges'&&(city!=='york'||key!=='open')))throw RangeError('Unknown scenario input');
  next[key]=value;
 }
 return next;
}
// Hong Kong. In record mode distribute each interval uniformly, preserving
// the measured ratio when the first-hour scenario changes. A delayed storm
// can extend beyond this two-hour window. Pulse mode uses one synthetic hour.
// Water supplied to a 70 m² cell drains only while storage is available.
function runoff(p){
 const depth=cells.map(()=>0);
 let rainIn=0,drained=0,accumulation=0;
 return Array.from({length:121},(_,minute)=>{
  const t=minute-p.shift-.5;
  const rain=p.useGauges?(intervalTotal(rainfall,minute-p.shift)??0)*p.rain/rainfall[0][2]:
    t>0&&t<60?p.rain*(1-Math.cos(Math.PI*t/30)):0;
  const rates=cells.map(({id,ratio,grate})=>{
   const supply=rain*ratio*(1-p.soak/100)/60000;
   const draw=Math.min(depth[id]+supply,p.drain*grate/60000);
   depth[id]=depth[id]+supply-draw;rainIn+=supply*70;drained+=draw*70;
   return draw*70/60;
  });
  accumulation+=rain/60;
  return {depth:depth.slice(),rain,accumulation,flow:rates.reduce((a,b)=>a+b,0),rates,rainIn,drained};
 });
}
// York. Ideal reservoir with 240,000 m² effective storage area. Pump rating,
// river trend and exchange coefficient are assumed, not inquiry estimates.
// Positive gate flow goes from Foss to Ouse. Negative is a reverse exchange.
// A switch at minute m changes the *next* interval, not the earlier samples.
function reservoir(p){
 let foss=p.useGauges?surveys.york.foss.values[0][1]:8.7;
 return Array.from({length:121},(_,minute)=>{
  // Foss observations after t=0 are held out for comparison.
  const ouse=(p.useGauges?downstream(minute):8.8+minute*.001)+p.ouse/100;
  const gate=minute>=p.stop&&p.open,pumps=minute<p.stop?p.pumps:0;
  const exchange=gate?190*(foss-ouse):0;
  const flow=4*pumps+exchange;
  const frame={foss,ouse,gate,pumps,exchange,flow,depth:cells.map(c=>Math.max(0,foss-c.sill))};
  foss+=(p.inflow-flow)*60/240000;
  return frame;
 });
}
export function simulate(city,changes={}){
 const p=settings(city,reference(city),changes);
 return city==='hk'?runoff(p):reservoir(p);
}
