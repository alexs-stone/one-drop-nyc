import {cityMap} from './city.mjs';
// HK 1980 Grid in metres, relative to E838000 N822500. Elevation uses HKPD.
import data from './wts.json' with {type:'json'};
export const {roads,lots}=data;
const bytes=Uint8Array.from(atob(data.grid),c=>c.charCodeAt(0));
export const districtSurvey={west:837397.5,north:823052.5,step:5,
 grid:Array.from({length:220},(_,j)=>Array.from(bytes.subarray(j*240,j*240+240)))};
const clamp=(n,hi)=>Math.max(0,Math.min(hi,n));
const sample=(x,y)=>bytes[clamp(y,219)*240+clamp(x,239)];
// Smooth the 5 m grid only for rendering to suppress vegetation and structure spikes.
const terrain=new Float32Array(bytes.length);
for(let j=0;j<220;j++)for(let i=0;i<240;i++){
 let v=0;
 for(let u=-2;u<=2;u++)for(let t=-2;t<=2;t++)v+=sample(i+t,j+u)*(3-Math.abs(u))*(3-Math.abs(t));
 terrain[j*240+i]=v/81;
}
export function ground(x,y){
 const a=clamp((x+600)/5,239),b=clamp((550-y)/5,219);
 const i=Math.min(238,Math.floor(a)),j=Math.min(218,Math.floor(b)),u=a-i,v=b-j,k=j*240+i;
 // Same triangle split as the terrain mesh.
 return u+v<=1?terrain[k]*(1-u-v)+u*terrain[k+1]+v*terrain[k+240]:
  terrain[k+241]*(u+v-1)+(1-u)*terrain[k+240]+(1-v)*terrain[k+1];
}
export function onRoad(name,x){
 for(const [n,,line] of roads){
  if(n!==name)continue;
  for(let i=1;i<line.length;i++){
   const [a,b]=line[i-1],[u,v]=line[i];
   if(a!==u&&x>=Math.min(a,u)&&x<=Math.max(a,u))return b+(v-b)*(x-a)/(u-a);
  }
 }
 throw RangeError('Point outside the study corridor');
}
// Four transects. The last one samples the park surface above the proposed tank.
// Run-on ratios and inlet factors are assumptions, not inferred pipe connections.
export const locations=['Lung Cheung Rd','Wong Tai Sin MTR','Chuk Yuen Rd','Morse Park'];
export const anchors=[3,10,17,24];
export const transects=Array.from({length:28},(_,id)=>{
 const col=Math.floor(id/7),row=id%7,x=[190,-32,-245,-310][col]+(row-3)*12;
 const y=col===3?-420:onRoad(col===2?'Chuk Yuen Road':'Lung Cheung Road',x);
 const ratio=[1.85,1.40,.4,.18][col]*(1-Math.abs(row-3)*.09);
 return {id,col,row,x,y,ratio,grate:[.9,1.05,1.32,1.05][col]*(1+(row-3)*.05),elevation:ground(x,y)};
});
// Line index and distance (metres) to the first model probe, from the
// embedded road-centreline release. These are illustrative 84 m sections.
// Extra roads do not imply a hydraulic connection to the Morse Park tank.
const sections=[
 [27,58], // Po Kong Village Road (549,349)
 [125,40], // Luk Hop Street (537,-444)
 [150,52], // Fung Mo Street (-446,-25)
 [240,16], // Shatin Pass Road (201,339)
 [99,10], // Tai Shing Street (101,-496)
 [90,10], // Ching Tak Street (-59,-267)
 [81,10], // Ma Chai Hang Road (-513,198)
 [106,172], // Wong Tai Sin Road (-119,217)
 [82,46], // Chun Yan Street (394,-165)
 [23,16], // Chui Chuk Street (-498,462)
 [127,10], // Ying Fung Lane (368,149)
 [31,10], // Choi Hung Road (246,-367)
];
// Heuristic terrain teaching parameter, not a hydraulic calibration: lower
// points receive more relative run-on. Tanh smooths elevation differences;
// the centered profile is scaled to the available +/-0.2 range, preserving
// a seven-point mean of 0.4 and the [0.2, 0.6] bounds. Flat profiles stay 0.4.
export function terrainRatios(elevations){
 const mean=elevations.reduce((sum,value)=>sum+value,0)/elevations.length;
 const shaped=elevations.map(value=>Math.tanh((mean-value)*0.08));
 const center=shaped.reduce((sum,value)=>sum+value,0)/shaped.length;
 const deviations=shaped.map(value=>value-center);
 // A gentle slope should have a small effect. Avoid stretching centimetres
 // of terrain noise to the full teaching range.
 const scale=Math.max(1,...deviations.map(Math.abs));
 return deviations.map(value=>Math.min(.6,Math.max(.2,.4+.2*value/scale)));
}
export function profileLabel(cell){
 const {col,ratio}=transects[cell];
 return col<2?'Tank linked · assumed':col<4?'Local only · assumed':
  'Terrain proxy · local only · '+ratio.toFixed(2)+' run-on';
}
function pointAlong(line,distance){
 for(let i=1;i<line.length;i++){
  const [a,b]=line[i-1],dx=line[i][0]-a,dy=line[i][1]-b;
  const length=Math.hypot(dx,dy);
  if(length>0&&distance<=length){
   const ux=dx/length,uy=dy/length;
   return {x:a+ux*distance,y:b+uy*distance,ux,uy};
  }
  distance-=length;
 }
 throw RangeError('Road section outside centreline');
}
for(const [index,start] of sections){
 const [name,,line]=roads[index],col=locations.length;
 locations.push(name.replace(/ Road$/,' Rd').replace(/ Street$/,' St'));
 const points=Array.from({length:7},(_,row)=>pointAlong(line,start+row*12));
 const ratios=terrainRatios(points.map(({x,y})=>ground(x,y)));
 for(let row=0;row<7;row++){
  const {x,y,ux,uy}=points[row];
  transects.push({id:transects.length,col,row,x,y,ux,uy,ratio:ratios[row],grate:1+.05*(row-3),elevation:ground(x,y)});
 }
}
export const stationName=id=>locations[transects[id].col];
export const halfWidth=col=>col<2?8:col===2?4:col===3?5:3.5;
export function closest(x,y){
 let n=Infinity,id=0;
 for(const c of transects){
  const d=(x-c.x)**2+(y-c.y)**2;
  if(d<n){n=d;id=c.id}
 }
 return id;
}
export const siteCoordinates=transects.filter(c=>anchors.includes(c.id)).map(c=>[c.x+838000,Math.round(c.y+822500)]);
export const capacity=47000;
export function walkingDistrict(){
 const bounds=[-600,-550,600,550],edge=[[-600,-550],[600,-550],[600,550],[-600,550]];
 return cityMap({bounds,land:[[[edge]]],roads:[],water:[],paths:[],kerb:[],trees:[],
  lots:lots.map(([, , ,polygon])=>({geo:[polygon]}))},[],1);
}
