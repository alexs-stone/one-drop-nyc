import {branchDepth} from './hydro.mjs';

export function mountBranch(getScenario){
 const by=id=>document.getElementById(id);
 const panel=by('whatIf'),result=by('branchResult'),run=by('runBranch');
 let item;
 function clear(){
  result.replaceChildren();result.hidden=true;
  by('clearBranch').hidden=true;
  run.textContent='Run a separate 10 min test';
 }
 function set(reading){
  clear();item=reading;panel.hidden=!item;
  by('seedLabel').textContent=item?
   'What if cell depth started at '+item.peak+' cm?':'';
 }
 run.onclick=()=>{
  if(!item)return;
  clear();
  const {index,minute,options,clock}=getScenario();
  result.hidden=false;
  if(minute+10>=options.forcing.length){
   result.textContent='Move the model clock to 13:20 or earlier to allow a full 10 minutes.';return;
  }
  const {base,branch,deltaVolume}=branchDepth(options,{index,minute,depthCm:item.peak});
  const depth=f=>100*f.depth[index];
  const signed=x=>(x>=.005?'+':'')+(Math.abs(x)<.005?0:x).toFixed(2);
  const text=(tag,s)=>{const el=document.createElement(tag);el.textContent=s;return el};
  const label=item.synthetic?'Synthetic':'Unverified';
  result.append(text('b',label+' input · '+(item.station||'Beach 84th')+' · '+item.date),
   text('p','Queens model · cell '+(index+1)+' · '+clock(minute)+' EDT. Only the starting depth changes. '+signed(deltaVolume)+' m³ at this cell.'));
  const table=document.createElement('table');
  const row=(cells,tag)=>{
   const tr=document.createElement('tr');
   tr.append(...cells.map(v=>text(tag,v)));table.append(tr);
  };
  row(['EDT','Model','Test','Δ cm'],'th');
  for(const t of [0,1,5,10]){
   const a=depth(base[t]),b=depth(branch[t]);
   row([clock(minute+t),a.toFixed(2),b.toFixed(2),signed(b-a)],'td');
  }
  result.append(table,text('small','Depth in cm · frozen trial at the settings when you ran it. The source date and weather are not transferred. No changes to the scene, archives or chat.'));
  by('clearBranch').hidden=false;run.textContent='Run again here';
  result.scrollIntoView({block:'nearest'});
 };
 by('clearBranch').onclick=clear;
 return set;
}
