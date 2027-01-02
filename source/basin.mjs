import {rainfall,intervalTotal} from './observed.mjs';
import {transects,capacity,anchors,locations} from './wts.mjs';
import {storageStep} from './storage.mjs';
export const configs={
 hk:{start:23*60,zone:'HKT',sites:anchors,places:locations.slice(0,4),
  layers:['Rain','Street','Drain','Tank'],focus:52,
  controls:[['rain','First hour',0,250,.1,'mm'],['drain','Inlet capacity',0,180,5,'mm/h'],['soak','Rain absorbed',0,80,5,'%'],['shift','Storm delay',0,60,5,'min'],['area','Assumed catchment',10,90,5,'ha'],['diversion','Intercept share',0,100,5,'%']],
  presets:[['Storm',{rain:158.1,drain:70,soak:15,shift:0,area:50,diversion:60}],['Full inlets',{rain:158.1,drain:160,soak:15,shift:0,area:50,diversion:60}],['Light rain',{rain:30,drain:70,soak:15,shift:0,area:50,diversion:60}]]},
};
export function reference(city){
 if(city!=='hk')throw RangeError('Unknown case');
 return {useGauges:true,storage:false,burst:false,...configs.hk.presets[0][1]};
}
export function localTime(city,minute){
 const t=(configs[city].start+minute)%1440;
 return [Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export function settings(city,prior,changes){
 const cfg=configs[city];
 if(city!=='hk'||!cfg||!changes||typeof changes!=='object'||Array.isArray(changes))throw RangeError('Unknown scenario');
 const next={...prior};
 for(const [key,value] of Object.entries(changes)){
  const spec=cfg.controls.find(c=>c[0]===key);
  if(spec){
   const [,,lo,hi,step]=spec;
   if(!Number.isFinite(value)||value<lo||value>hi||Math.abs(value/step-Math.round(value/step))>1e-6)
    throw RangeError('Check the range and step for '+key);
  }else if(typeof value!=='boolean'||(key!=='useGauges'&&key!=='storage'&&key!=='burst'))throw RangeError('Unknown scenario input');
  next[key]=value;
 }
 if(!next.useGauges)next.burst=false;
 return next;
}
// Hong Kong. Either timing profile preserves the hourly totals and
// the measured ratio when the first-hour scenario changes. A delayed storm
// can extend beyond this two-hour window. Pulse mode uses one synthetic hour.
// Water supplied to a 70 m² cell drains only while storage is available.
function runoff(p){
 const depth=transects.map(()=>0);
 let stored=0,totalIn=0,totalPassed=0,totalSpill=0;
 let rainIn=0,drained=0,accumulation=0;
 return Array.from({length:121},(_,minute)=>{
  const t=minute-p.shift-.5;
  // The two halves always sum to the original hourly amount. Only the
  // timing within an hour changes. Neither half-hour is a measurement.
  const weight=p.burst?(t%60<30?1.5:.5):1;
  const rain=p.useGauges?weight*(intervalTotal(rainfall,minute-p.shift)??0)*p.rain/rainfall[0][2]:
    t>0&&t<60?p.rain*(1-Math.cos(Math.PI*t/30)):0;
  // Basin volume and local 70 m² probes are separate scales. A probe samples
  // relative run-on, never an extra catchment to add to the basin balance.
  const tank=storageStep({rain,soak:p.soak,area:p.area,capacity,stored,diversion:p.storage?p.diversion:0});
  stored=tank.stored;totalIn+=tank.inflow;totalPassed+=tank.outflow;totalSpill+=tank.overflow;
  const fraction=tank.inflow?tank.outflow/tank.inflow:1;
  const rates=transects.map(({id,col,ratio,grate})=>{
   const supply=rain*(1+ratio*(col<2?fraction:1))*(1-p.soak/100)/60000;
   const draw=Math.min(depth[id]+supply,p.drain*grate/60000);
   depth[id]=depth[id]+supply-draw;rainIn+=supply*70;drained+=draw*70;
   return draw*70/60;
  });
  accumulation+=rain/60;
  return {depth:depth.slice(),rain,accumulation,tank:{...tank,enabled:p.storage,totalIn,totalPassed,totalSpill},flow:rates.reduce((a,b)=>a+b,0),rates,rainIn,drained};
 });
}
export function simulate(city,changes={}){
 const p=settings(city,reference(city),changes);
 return runoff(p);
}
