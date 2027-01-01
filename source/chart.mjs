import {seconds} from './sampling.mjs';
const make=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
export function drawTimeline(target,points,guide=false){
 target.replaceChildren();
 for(const id of ['street','bay']){
  const series=points[id],values=series.map(p=>p[1]);
  const low=Math.min(...values),high=Math.max(...values),svg=make('svg');
  const label=document.createElement('small');
  label.textContent=(id==='street'?'Street depth · cm':'Bay elevation · m NAVD88')+' · '+series.length+' samples';
  target.append(label,svg);
  svg.setAttribute('viewBox','0 0 300 53');svg.setAttribute('aria-label',label.textContent);
  const xy=series.map(([t,v])=>[3+294*(seconds(t)-30600)/18000,47-41*(v-low)/(high-low||1)]);
  for(let i=1;i<xy.length;i++){
   const gap=make('rect'),w=xy[i][0]-xy[i-1][0];
   gap.setAttribute('x',xy[i-1][0]+1);gap.setAttribute('width',Math.max(0,w-2));
   gap.setAttribute('height',53);gap.setAttribute('fill','currentColor');gap.setAttribute('opacity','.09');svg.append(gap);
  }
  if(guide){
   const line=make('polyline');line.setAttribute('points',xy.map(p=>p.join(',')).join(' '));
   line.setAttribute('stroke','currentColor');line.setAttribute('stroke-dasharray','3 3');line.setAttribute('fill','none');svg.append(line);
  }
  xy.forEach(([x,y],i)=>{
   const dot=make('circle'),title=make('title');dot.setAttribute('cx',x);dot.setAttribute('cy',y);
   dot.setAttribute('fill','currentColor');dot.setAttribute('r',values[i]===high?3:1.6);
   title.textContent=series[i][0]+' EDT · '+values[i];dot.append(title);svg.append(dot);
  });
 }
}
