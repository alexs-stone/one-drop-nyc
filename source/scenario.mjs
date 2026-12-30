import {summarize} from './delta.mjs';
export const stations=['84th','85th','86th','channel'];
export const views=['life','block','district','street','stack','slice'];
export const limits={rain:[0,120],tide:[-80,80],drain:[0,150],soak:[0,90],shift:[-60,60]};
const own=(o,k)=>Object.hasOwn(o,k);
export function edit(args,prior,base,sites){
 if(!args||typeof args!=='object'||Array.isArray(args)||!Object.keys(args).length)return {ok:false,reason:'Specify at least one scene setting.'};
 const next={...prior,params:{...(args.reference===true?base:prior.params)}};
 for(const [k,v] of Object.entries(args)){
  if(own(limits,k)){
   const [min,max]=limits[k];
   if(!Number.isInteger(v)||v%5!==0||v<min||v>max)return {ok:false,reason:k+' needs a multiple of 5 from '+min+' to '+max};
   next.params[k]=v;
  }else if(k==='gate'&&typeof v==='boolean')next.params.gate=v;
  else if(k==='time'&&typeof v==='string'&&/^\d{2}:[0-5]\d$/.test(v)&&v>='08:30'&&v<='13:30')next.minute=Number(v.slice(0,2))*60+Number(v.slice(-2))-510;
  else if(k==='view'&&views.includes(v))next.mode=v;
  else if(k==='cell'&&Number.isInteger(v)&&v>=1&&v<=94&&!own(args,'site'))next.cell=v-1;
  else if(k==='site'&&stations.includes(v))next.cell=sites[stations.indexOf(v)];
  else if(k!=='reference'||typeof v!=='boolean')return {ok:false,reason:'Unsupported field or value for '+k};
 }
 return {ok:true,next};
}
export function comparison(sites,labels,baseline,frames,minute){
 const at=series=>sites.map(i=>series[minute].depth[i]);
 return summarize(at(baseline),at(frames),labels);
}
