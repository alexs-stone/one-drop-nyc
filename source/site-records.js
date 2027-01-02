import {districtSurvey,siteCoordinates} from './wts.mjs';
// Gauge data and surveyed terrain are separate from the illustrative street grid.
import {measured,surveys,rainfall} from './observed.mjs';
import {localTime} from './basin.mjs';
const $=id=>document.getElementById(id);
const link=(url,label)=>'<a href="'+url+'" target="_blank" rel="noreferrer">'+label+' ↗</a>';
const fmt=(n,digits=3)=>Number(n).toFixed(digits);
const hko='https://www.hko.gov.hk/en/publica/mws/files/mws202312.pdf#page=46';
const lands='https://www.landsd.gov.hk/en/spatial-data/open-data/kf_dtm.html';
const os='https://osdatahub.os.uk/downloads/open/Terrain50';
const licence='https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/';
const markers=city=>city==='hk'?siteCoordinates.map(([x,y],i)=>[['Road','MTR','Chuk Yuen','Park'][i],x,y]):
 [surveys.york.foss,surveys.york.ouse].map(g=>[g.id,g.east,g.north]);
function terrain(city){
 const {grid,west,north,step}=city==='hk'?districtSurvey:surveys[city];
 const canvas=$('surveyGrid'),ctx=canvas.getContext('2d');
 const width=grid[0].length,height=grid.length;
 const sx=640/width,sy=sx;canvas.height=Math.round(sx*height);
 const marks=markers(city).map(([name,e,n])=>[name,(e-west)/step,(north-n)/step]);
 const lo=Math.min(...grid.flat()),hi=Math.max(...grid.flat());
 let x=Math.floor(marks[0][1]),y=Math.floor(marks[0][2]);
 const colors=[[19,90,101],[84,150,141],[192,209,158],[240,204,150],[182,115,68]];
 function draw(){
  ctx.clearRect(0,0,canvas.width,canvas.height);
  grid.forEach((row,j)=>row.forEach((v,i)=>{
   const t=4*(v-lo)/(hi-lo),k=Math.min(3,Math.floor(t));
   ctx.fillStyle='rgb('+colors[k].map((c,h)=>Math.round(c+(colors[k+1][h]-c)*(t-k))).join(',')+')';
   ctx.fillRect(i*sx,j*sy,Math.ceil(sx),Math.ceil(sy));
  }));
  ctx.fillStyle='#fffbd8';ctx.fillRect(0,(y+.5)*sy-1,640,2);
  ctx.lineWidth=2;ctx.strokeStyle='#111d22';ctx.strokeRect((x+.5)*sx-8,(y+.5)*sy-8,16,16);
  ctx.font='bold 21px monospace';
  for(const [name,i,j] of marks){
   const a=i*sx+(name==='MTR'?-64:10),b=j*sy;
   ctx.beginPath();ctx.arc(i*sx,b,6,0,Math.PI*2);
   ctx.fillStyle='#fff';ctx.fill();ctx.stroke();
   ctx.fillStyle='#0a3538';ctx.fillRect(a,b-14,14*name.length+8,27);
   ctx.fillStyle='white';ctx.fillText(name,a+5,b+6);
  }
  const proj=i=>72-(grid[y][i]-lo)/(hi-lo)*68;
  const points=grid[y].map((v,i)=>(i?'L':'M')+((i+.5)*sx)+' '+proj(i)).join(' ');
  $('surveyCut').innerHTML='<path fill="#bedcd0" d="'+points+'L635 73H5Z"/><path stroke="#036867" stroke-width="3" fill="none" d="'+points+'"/><circle r="6" fill="#a44722" cx="'+((x+.5)*sx)+'" cy="'+proj(x)+'"/>';
  $('surveyReadout').textContent='E '+(west+(x+.5)*step)+' · N '+(north-(y+.5)*step)+' · '+grid[y][x]+' m '+(city==='hk'?'HKPD':'ODN');
  $('surveyRange').textContent='Low '+lo+' m     |     '+hi+' m high · '+step+' m grid';
 }
 function move(a,b){x=Math.min(width-1,Math.max(0,a));y=Math.min(height-1,Math.max(0,b));draw()}
 function pick(e){
  const r=canvas.getBoundingClientRect();
  move(Math.floor(width*(e.clientX-r.x)/r.width),Math.floor(height*(e.clientY-r.y)/r.height));
 }
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pick(e)};
 canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))pick(e)};
 canvas.onkeydown=e=>{
  const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(d){e.preventDefault();move(x+d[0],y+d[1])}
 };
 draw();
}

export function stationPanel(jump,pause){
 const dialog=$('stationDialog');
 let current;
 function render(s){
  const {city,minute,frames}=s,hk=city==='hk',data=surveys[city];
  current=s;
  const rows=hk?data.totals:data.foss.values;
  const observed=hk?rows.map(r=>r[1]):rows.map(r=>r[1]).concat(data.ouse.values.map(r=>r[1]));
  const values=frames.map(f=>hk?f.accumulation:f.foss);
  const min=hk?0:Math.min(...values,...observed)-.04,max=Math.max(...values,...observed)+.04;
  const y=v=>76-69*(v-min)/(max-min),x=t=>6+t*1.9;
  const path=values.map((v,t)=>(t?'L':'M')+x(t)+','+y(v).toFixed(1)).join('');
  const points=(series,color)=>series.map(([t,v])=>'<circle cx="'+x(t)+'" cy="'+y(v)+'" fill="'+color+'" stroke="#fff" r="4"/>').join('');
  $('stationPlot').innerHTML='<path stroke="#a04b25" fill="none" stroke-width="2" d="'+path+'"/>'+
    '<line id="stationNeedle" y1="0" y2="80" stroke="#53615f" stroke-dasharray="3 3"/>'+
    points(rows,'#006763')+(hk?'':points(data.ouse.values,'#4851ae'));
  $('stationKey').innerHTML=(hk?'● HQ total · mm':'● Foss &nbsp; <span>● Ouse</span> · m AOD')+'<br><em>━ '+(hk?'Scenario total':'Modeled Foss')+'</em>';
  $('stationSteps').innerHTML=rows.map(([t])=>'<button data-time="'+t+'">'+localTime(city,t)+'</button>').join('');
  $('stationTitle').textContent=hk?'Wong Tai Sin · HQ rain proxy':'Foss Barrier';
  $('stationSource').innerHTML=hk?
   'Rain at Observatory HQ, about 4.9 km away · 7–8 Sep 2023 · HKT. '+link(hko,'Table 5.1.4')+
   '<p>The 23:00–01:00 accumulation includes the first hour. The second hour alone is '+rainfall[1][2]+' mm by subtraction. There is no minute gauge series here.</p>':
   'Environment Agency · 26 Dec 2015 · GMT. '+link(data.foss.url,'Foss L2471')+' · '+link(data.ouse.url,'Ouse L2404')+
   '<p>Good-quality 15-minute samples in metres above Ordnance Datum. '+link('https://www.gov.uk/government/publications/foss-barrier-investigation-report','Appendix B')+
   ' gives different approximate levels. Its chronology is kept separate. River level is not street depth.</p>';
  $('stationSamples').innerHTML='<thead><tr><th>'+(hk?'Since 23:00':'GMT')+'</th><th>'+(hk?'HQ':'Foss')+'</th><th>'+(hk?'Scenario':'Ouse')+'</th><th>'+(hk?'Δ mm':'Model Foss')+'</th></tr></thead><tbody>'+
   rows.map(([t,v],i)=>'<tr data-at="'+t+'"><td><button data-time="'+t+'">'+localTime(city,t)+'</button></td><td>'+fmt(v,hk?1:3)+'</td><td>'+
    (hk?fmt(values[t],1):fmt(data.ouse.values[i][1]))+'</td><td>'+(hk?fmt(+(values[t]-v).toFixed(1),1):fmt(values[t]))+'</td></tr>').join('')+'</tbody>';
  $('terrainCredit').innerHTML=hk?
   link(lands,'Lands Department DTM')+' · © HKSAR Government. HK 1980 Grid, metres above Hong Kong Principal Datum. ±5 m accuracy. Trees and bridges may be included. '+link('https://www.hko.gov.hk/en/cis/stn.htm','HQ location')+
   '<p>© HKSAR Government · Lands Department, CSDI Portal. '+link('https://portal.csdi.gov.hk/csdi-webpage/dataset/landsd_rcd_1637211194312_35158','Building outlines')+' (2026) · '+link('https://portal.csdi.gov.hk/csdi-webpage/dataset/landsd_rcd_1637310758814_80061','Road centrelines')+' · '+link('https://portal.csdi.gov.hk/csdi-webpage/doc/TNC','Terms')+'. The scene uses newer footprints on smoothed terrain from earlier aerial imagery. Pins locate model probes.</p>'+
   link('https://www.dsd.gov.hk/EN/Our_Projects/All_Projects/4176CD.html','Morse Park project · 47,000 m³')+' · '+link('https://www.hko.gov.hk/en/publica/tc/tc2023/figure346.html','Flood photographs'):
   link(os,'OS Terrain 50')+' · Contains OS data © Crown copyright and database right 2026. British National Grid, metres above Ordnance Datum Newlyn. Gauge locations and readings © Environment Agency. '+link(licence,'OGL v3.0');
  $('terrainSize').textContent=(hk?'1.2 × 1.1 km':'3.2 × 2.4 km')+' · north up';
  $('forcing').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(s.params.useGauges===!i)));
  $('forcingNote').textContent=s.params.useGauges?(hk?'HQ rain proxy · uniform hourly rates':'Foss start + Ouse gauge curve · interpolated'):'Idealized inputs · observations unchanged';
  update(minute);
 }
 function update(minute){
  const {city,frames}=current,hk=city==='hk',v=measured(city,minute);
  const n=$('stationNeedle');n.setAttribute('x1',6+minute*1.9);n.setAttribute('x2',6+minute*1.9);
  const label=hk?(v.accumulationMm===null?'No total at this minute':fmt(v.accumulationMm,1)+' mm since 23:00'):
   v.fossMAOD===null?'Between samples':fmt(v.fossMAOD)+' / '+fmt(v.ouseMAOD)+' m';
  const model=hk?'Model '+fmt(frames[minute].accumulation,1)+' mm':
   v.fossMAOD===null?'Model '+fmt(frames[minute].foss)+' m':'Model − Foss '+fmt(frames[minute].foss-v.fossMAOD)+' m';
  $('stationReading').textContent=localTime(city,minute)+' · '+label;
  $('stationDiff').textContent=model;
  $('stationSteps').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.time===minute)));
  $('stationSamples').querySelectorAll('tbody tr').forEach(tr=>tr.classList.toggle('selected',+tr.dataset.at===minute));
 }
 function select(e){
  const t=e.target.closest('button')?.dataset.time;
  if(t==null)return;
  if(dialog.open)dialog.close();
  jump(+t);
 }
 $('stationSteps').onclick=$('stationSamples').onclick=select;
 $('stationOpen').onclick=()=>{pause();terrain(current.city);dialog.showModal();dialog.scrollTop=0};
 return {render,update};
}
