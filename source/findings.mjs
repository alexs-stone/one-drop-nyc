// Archive times are exact. Moving the scene only aligns the minute on the
// separate 2024 model clock. We have no continuous 2023 series for playback.
const timePattern=/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;
export const eventDay=year=>year===2024?'20 Sep 2024':'29 Sep 2023';
export function modelOffset(time){
 if(typeof time!=='string'||!timePattern.test(time))return null;
 const sec=time.split(':').reduce((n,v)=>60*n+Number(v),0)-30600;
 return sec<0||sec>18000?null:sec/60;
}
export function peakTitle(pairs){
 if(pairs.length!==2||new Set(pairs.map(p=>p.year)).size!==2||
    pairs.some(p=>![2024,2023].includes(p.year)||!Number.isFinite(p.deltaSeconds)))return '';
 const sign=pairs[0].deltaSeconds*pairs[1].deltaSeconds;
 return sign<0?'The peak order reversed':sign>0?'The peak order held':'At least one tie';
}
export function renderFinding(container,pairs,jump){
 const title=peakTitle(pairs);
 container.replaceChildren();
 container.hidden=!title;
 if(!title)return;
 const element=(tag,text)=>{
  const el=document.createElement(tag);el.textContent=text;return el;
 };
 container.append(element('b',title));
 for(const pair of pairs){
  const row=element('div','');
  const day=eventDay(pair.year);
  row.append(element('strong',day));
  for(const station of pair.deltaSeconds>0?['bay','street']:['street','bay']){
   const time=pair[station+'Time'],label=station==='street'?'Street':'Bay';
   const btn=element('button',label+' '+time);
   btn.type='button';btn.dataset.station=station;btn.dataset.year=pair.year;
   btn.disabled=modelOffset(time)===null;
   btn.title=btn.disabled?'Outside the model clock':'Locate '+day+' · '+label+' at '+time+' EDT on the model clock';
   btn.setAttribute('aria-label',btn.title);
   btn.onclick=()=>{if(container.contains(btn)&&!btn.disabled)jump(pair,station)};
   row.append(btn);
  }
  row.append(element('em',pair.deltaSeconds?Math.abs(pair.deltaSeconds)+' s':'Tie'));
  container.append(row);
 }
 container.append(element('small','EDT · Select a sample to locate its time in 3D. Timing alone cannot show cause or travel time.'));
}
