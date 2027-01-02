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
