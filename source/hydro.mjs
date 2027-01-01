// An exploratory storage/transfer model. SI units. Each bucket covers one street segment.
// Every link is evaluated once, conservatively. Split edge sweeps alternate to avoid a
// persistent preferred direction. The terrain sets spill thresholds, not initial depth.
function integrate({nodes,edges,forcing,rain=0,tide=0,drain=100,soak=0,shift=0,gate=true},seed){
 const n=nodes.length,d=new Float64Array(n),out=[],dt=10;
 let seaIn=0,drained=0,rainIn=0;
 const links=edges.map(([i,j])=>[i,j,1/(1/nodes[i].area+1/nodes[j].area)]);
 const intensity=t=>Math.abs(t-120-shift)<60?rain*(.5+.5*Math.cos(Math.PI*(t-120-shift)/60)):0;
 for(let minute=0;minute<forcing.length;minute++){
  const level=forcing[minute]+tide/100,prior=drained;
  if(minute)for(let sub=0;sub<6;sub++){
    const t=minute-1+(sub+.5)/6,stage=level+(forcing[minute-1]-forcing[minute])*(1-(sub+.5)/6);
    const input=intensity(t)*(1-soak/100)*dt/3600000;
    for(let i=0;i<n;i++){
      const {area,z,catchment,k,coast}=nodes[i];
      const v=input*catchment;
      d[i]+=v/area;rainIn+=v;
      // A hypothetical open coast at selected ends. Its exchange is separate from gravity drains.
      if(coast&&gate){
        const q=(Math.max(0,stage-z)-d[i])*(1-Math.exp(-dt/52));
        d[i]+=q;seaIn+=q*area;
      }
      const available=Math.min(d[i],Math.max(0,z+d[i]-stage));
      // Generic gravity inlet; a high external head suppresses discharge. No reverse flow here.
      const draw=Math.min(available,dt*.0038*k*(drain/100)*Math.min(1,Math.sqrt(available/.04))/area);
      d[i]-=draw;drained+=draw*area;
    }
    for(let index=0;index<links.length;index++){
      const [a,b,equiv]=links[sub%2?index:links.length-index-1];
      const ha=nodes[a].z+d[a],hb=nodes[b].z+d[b];
      const i=ha>hb?a:b,j=i===a?b:a;
      if(d[i]<1e-12)continue;
      const usable=Math.min(d[i],Math.abs(ha-hb));
      if(usable<=0)continue;
      const q=Math.min(.44*equiv*Math.abs(ha-hb),.52*d[i]*nodes[i].area,dt*2.2*usable*Math.sqrt(usable));
      d[i]-=q/nodes[i].area;d[j]+=q/nodes[j].area;
    }
  }
  if(minute===seed?.minute)d[seed.index]=seed.depthCm/100;
  const volume=d.reduce((sum,h,i)=>sum+h*nodes[i].area,0);
  out.push({depth:Array.from(d),volume,level,intensity:intensity(minute),rainIn,seaIn,drained,rate:(drained-prior)/60});
 }
 return out
}

export function solve(options){
 return integrate(options);
}

// Replace a single storage depth AFTER the chosen minute. Account for the
// intervention separately from inflow, rainfall and drainage. No live state
// is written and the next step still uses the original absolute model time.
export function branchDepth(options,{index,minute,depthCm,minutes=10}){
 if(!Number.isInteger(index)||index<0||index>=options.nodes.length||
    !Number.isInteger(minute)||minute<0||!Number.isInteger(minutes)||minutes<1||
    minutes>30||minute+minutes>=options.forcing.length||
    !Number.isFinite(depthCm)||depthCm<0||depthCm>1000)throw RangeError('Invalid scenario');
 const scope={...options,forcing:options.forcing.slice(0,minute+minutes+1)};
 const base=solve(scope).slice(minute);
 const branch=integrate(scope,{index,minute,depthCm}).slice(minute);
 const deltaVolume=(depthCm/100-base[0].depth[index])*options.nodes[index].area;
 return {base,branch,deltaVolume};
}
