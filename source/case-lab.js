import {stationPanel} from './site-records.js';
import {configs,reference,simulate,settings,localTime,cells} from './basin.mjs';
import {anchor,band,stops} from './travel.mjs';
import {caseView} from './case-view.js';

const $=id=>document.getElementById(id);
const cm=v=>(v*100).toFixed(1)+' cm';
const titles={district:'District',block:'Block',street:'Street',life:'Street life',slice:'Cross section',stack:'Four layers'};
const shade=el=>el.style.setProperty('--fraction',100*(+el.value-el.min)/(el.max-el.min)+'%');
const level=(id,f)=>f.depth[id];
const place=(c,cell)=>c.places[c.sites.findIndex(id=>cells[id].col===cells[cell].col)];
const button=(text,id)=>'<button id="'+id+'">'+text+'</button>';
const slider=(id,name,min,max,step)=>'<label class="factor"><span class="pair">'+name+'<output for="'+id+'"></output></span><input type="range" id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>';

function shell(){
 return `<div id="caseBrief"><div><b id="basinHeading"></b><span id="caseDate"></span></div>
 <div id="caseLinks"><button id="caseAdjust">Factors</button><button id="caseTest">Test here</button><button id="caseAsk">Ask both archives ↗</button><button id="caseEvidence">Records <span id="caseTally"></span></button></div></div>
 <div id="caseBoard">
 <div id="caseOptions">
 <div class="heading"><span class="cap">What if · model only</span><button id="caseReturn">↑ Model</button><button id="caseReset">Reset</button></div>
 <h2 id="caseHeading"></h2>
 <div id="forcing"><button>Gauge inputs</button><button>Idealized</button></div><small id="forcingNote"></small>
 <div id="casePresets" class="presets"></div>
 <div id="caseFactors"></div>
 <div id="choices"></div>
 <p id="trade"></p>
 <details id="caseNotes"><summary>Model assumptions</summary><p id="caseDisclaimer"></p></details>
 </div>
 <div id="caseStage">
 <canvas id="caseMap" tabindex="0" aria-label="3D street model. Scroll or pinch to zoom, drag to rotate, click or use WASD to walk."></canvas>
 <div id="casePins" hidden></div>
 <div id="caseTitleCard"><span class="cap" id="caseScale"></span><h2 id="caseName"></h2><span id="caseSub"></span></div>
 <div id="caseTools"><button id="caseHome" aria-label="Reset camera">⌂</button><button id="casePan" aria-label="Pan" aria-pressed="false">✥</button><button id="casePlus" aria-label="Zoom in">+</button><button id="caseMinus" aria-label="Zoom out">−</button><button id="caseMotion" aria-label="Toggle animation"></button></div>
 <canvas id="caseLocator" width="220" height="156" title="Tap an open street to walk" aria-label="Walking map"></canvas>
 <div id="caseStick" aria-label="Walk"><i></i></div>
 <div id="caseGuide"><span id="casePath"></span><span id="caseDirections">W A S D · walk　 Shift · run　 Drag · rotate</span></div>
 <div id="caseSection" hidden>${slider('caseDistance','Move section',1,7,1)}</div>
 <div id="caseStrata" hidden><div id="caseToggles"></div>${slider('caseGap','Layer spacing',15,48,1)}</div>
 <div id="caseViews"></div>
 <div id="caseMetric"><b></b><span></span></div>
 </div>
 <div id="caseFile" tabindex="-1">
 <div class="heading"><span class="cap">Historical evidence</span><button id="caseHide" aria-label="Close records">×</button></div>
 <div id="caseFact"></div>
 <div id="stationKey"></div><svg id="stationPlot" role="img" aria-label="Gauge samples as dots and simulation as a line" viewBox="0 0 240 80"></svg>
 <div id="stationReading"></div><div id="stationDiff"></div><div id="stationSteps" aria-label="Jump to a gauge time"></div>
 <button id="stationOpen">Terrain &amp; observations ↗</button>
 <p id="caseIntro"></p>
 <div id="caseCount"></div><div id="caseRecords"></div><p id="caseStatus" role="status"></p><p id="caseFinding"></p>
 </div>
 </div>
 <div id="caseSites" role="group" aria-label="Compare four simulated streets"></div>
 <div id="caseTime"><div><span id="caseZone" class="cap"></span><b id="caseClock"></b></div>
 <button id="casePlay" aria-label="Play timeline">▶</button>
 <div id="caseTrack"><svg id="caseChart" role="img" aria-label="Street depth over time" viewBox="0 0 600 60" preserveAspectRatio="none"></svg>
 <input id="caseMinute" aria-label="Scenario minute" type="range" min="0" max="120" step="1">
 <div id="caseTicks"></div></div>
 <div id="caseDelta"><span>At this cell · model</span><b></b><small></small></div></div>
 <dialog id="stationDialog" aria-labelledby="stationTitle">
  <form method="dialog"><button aria-label="Close site records">×</button></form>
  <div class="cap">Station records · separate from the street model</div><h2 id="stationTitle"></h2>
  <div class="surveyLayout">
   <section><h3>Terrain <small id="terrainSize"></small></h3>
    <canvas width="640" height="480" id="surveyGrid" tabindex="0" aria-label="Survey terrain. Drag or use arrow keys to move the section."></canvas>
    <div id="surveyRange"></div><svg id="surveyCut" viewBox="0 0 640 75" aria-label="West to east terrain profile"></svg>
    <div id="surveyReadout"></div><p>Drag across the grid or use arrow keys for a west–east profile. These elevations cannot resolve curb heights or measure flooding in the scene.</p>
    <div id="terrainCredit"></div></section>
   <section><h3>Gauge readings</h3><div id="stationSource"></div>
    <table id="stationSamples"></table><p>Choose a timestamp to inspect the model at that time. Dots show published observations. The model line changes with your inputs.</p>
   </section>
  </div>
 </dialog>
 <dialog id="caseTrial"><form method="dialog"><button aria-label="Dismiss">×</button></form><div></div></dialog>`;
}
function state(city){
 const c=configs[city],base=simulate(city);
 return {city,cell:c.sites[0],minute:c.focus,frames:base,base,params:reference(city),flags:[true,true,true,true],spread:3.2,
  yaw:city==='hk'?.42:-.37,tilt:0,cutYaw:0,z:4.08,goal:4.08,pan:{x:0,y:0},motion:!matchMedia('(prefers-reduced-motion: reduce)').matches};
}
export function caseLab(box,cities,draft,onChoice){
 box.innerHTML=shell();
 const saved={};
 let s,c,hk,playing,undo,view;
 const station=stationPanel(minute=>{pause();s.minute=minute;showTime()},pause);
 $('forcing').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>edit({useGauges:i===0}));
 function pause(){
  clearInterval(playing);playing=null;
  $('casePlay').textContent='▶';$('casePlay').setAttribute('aria-label','Play timeline');
 }
 function range(id,v,text){
  const input=$(id);input.value=v;shade(input);
  if(text)input.previousElementSibling.querySelector('output').textContent=text;
 }
 function snapshot(input=s){
  const {minute,cell,params,frames,city}=input,f=frames[minute];
  return {city,kind:'Illustrative simulation, not observed or forecast',minute,time:localTime(city,minute)+' '+c.zone,cell:cell+1,
   place:place(c,cell),view:band(input.goal),settings:{...params},depthCm:+(100*f.depth[cell]).toFixed(1),
   referenceCm:+(input.base[minute].depth[cell]*100).toFixed(1),
   ...(hk?{rainMmH:+f.rain.toFixed(2),cellDrainLs:+(f.rates[cell]*1000).toFixed(2)}:
    {fossM:+f.foss.toFixed(3),ouseM:+f.ouse.toFixed(3),pumps:f.pumps,gate:f.gate?'open':'closed',gateFlowToOuseM3s:+f.exchange.toFixed(2)})};
 }
 function showTime(){
  const {minute:m,city,frames,cell,base}=s,f=frames[m],current=level(cell,f),ref=level(cell,base[m]);
  const delta=+(100*(current-ref)).toFixed(1);
  station.update(m);
  $('caseClock').textContent=localTime(city,m);
  $('caseZone').textContent=hk?(m<60?'7 Sep · HKT':'8 Sep · HKT'):'26 Dec · GMT';
  range('caseMinute',m);
  $('caseChart').querySelector('line').setAttribute('x1',5*m);
  $('caseChart').querySelector('line').setAttribute('x2',5*m);
  $('caseDelta').querySelector('b').textContent=cm(current);
  $('caseDelta').querySelector('small').textContent=(delta>0?'+':'')+delta.toFixed(1)+' cm vs base';
  $('caseMetric').firstChild.textContent=hk?f.rain.toFixed(1)+' mm/h':f.foss.toFixed(2)+' m · Foss';
  $('caseMetric').lastChild.textContent=hk?(f.rates[cell]*1000).toFixed(2)+' L/s · drain':f.ouse.toFixed(2)+' m · Ouse';
  $('caseSub').textContent='Cell '+(cell+1)+' · '+cm(current)+' modeled';
  $('caseName').textContent=place(c,cell);
  $('caseSites').querySelectorAll('button').forEach((b,i)=>{
   const h=level(c.sites[i],f);b.querySelector('b').textContent=cm(h);
   b.setAttribute('aria-pressed',String(cell===c.sites[i]));
   b.style.setProperty('--level',Math.min(100,h*180)+'%');
  });
  const direction=f.exchange>0?'Foss → Ouse':'Ouse → Foss';
  $('trade').textContent=hk?
   (f.rain>0?'Rain is entering the catchment. ':current>.001?'The storm has passed. ':'No rain at this minute. ')+
   (current>.001?(f.rates[cell]>0?'This cell can hold water while its inlet is draining.':'Water remains with no modeled discharge.'):'No standing water here.'):
   (f.gate?'Open · '+(Math.abs(f.exchange)<.005?'No exchange':direction+' · '+Math.abs(f.exchange).toFixed(1)+' m³/s'):'Closed · '+f.pumps+' pumps running')+
   (m<s.params.stop?' · switch at '+localTime(city,s.params.stop):' · pumps stopped');
  view.invalidate();
 }
 function graph(){
  const {frames,base,cell}=s;
  const max=Math.max(.03,...[...frames,...base].map(f=>level(cell,f)));
  const path=list=>list.map((f,i)=>(i?'L':'M')+i*5+','+(58-54*level(cell,f)/max).toFixed(2)).join('');
  const d=path(frames);
  $('caseChart').innerHTML='<path fill="#c4e3e1" d="'+d+'V60H0Z"/><path stroke="#04767c" fill="none" stroke-width="2" d="'+d+'"/><path stroke="#ae512c" stroke-width="1.5" stroke-dasharray="5 4" fill="none" d="'+path(base)+'"/><line y1="0" y2="60" stroke="#173738" stroke-width="2"/>';
  $('caseChart').setAttribute('aria-label','Model depth in teal, dashed reference. Vertical range 0 to '+cm(max));
  $('caseChart').parentElement.title='Depth · 0 to '+cm(max)+' · dashed line is the same-cell reference';
 }
 function update(why){
  if(!s)return;
  const mode=band(s.z),detail=['slice','stack'].includes(mode);
  $('caseScale').textContent=(view.flat?'2D fallback':titles[mode])+' · Illustrative model';
  $('caseGuide').hidden=detail;$('caseLocator').hidden=detail||view.flat;$('caseStick').hidden=detail;
  $('caseStrata').hidden=mode!=='stack';$('caseSection').hidden=mode!=='slice';
  range('caseDistance',s.cell%7+1,'Cell '+(s.cell+1));
  range('caseGap',s.spread*10,Math.round(s.spread*10)+'');
  $('caseViews').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===mode)));
  $('caseToggles').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(s.flags[i])));
  $('caseMotion').setAttribute('aria-pressed',String(s.motion));
  $('caseMotion').textContent=s.motion?'Ⅱ':'▷';
  $('choices').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(hk?(i===1?detail:!detail):Number(s.params.open)===i)));
  if(hk&&why==='view')onChoice(Number(detail));
  if(why!=='view'){
   for(const [k,,,,,unit] of c.controls)range('case-'+k,s.params[k],s.params[k]+' '+unit);
   $('casePresets').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(Object.entries(c.presets[i][1]).every(([k,v])=>s.params[k]===v))));
   graph();station.render(s);
  }
  showTime();
 }
 function seek(mode){
  s.pan={x:0,y:0};s.goal=anchor(mode);view.invalidate();
 }
 function capture(){return {minute:s.minute,cell:s.cell,params:{...s.params},goal:s.goal}}
 function apply(plan,remember=true){
  pause();if(remember)undo=capture();
  const {cell,minute,params,goal}=plan;
  view.stop();if(cell!==s.cell)view.focus(cell);
  s.minute=minute;s.params=params;s.frames=simulate(s.city,params);
  if(goal!==s.goal){s.goal=goal;s.pan={x:0,y:0}}
  onChoice(hk?Number(s.goal<1.54):Number(params.open));
  $('caseUndo').disabled=!undo;
  update();return {ok:true,...snapshot()};
 }
 function edit(changes){
  const plan=capture();plan.params=settings(s.city,s.params,changes);return apply(plan);
 }
 function action(method,args={}){
  if(!s)return {ok:false,reason:'Choose a city first.'};
  if(!args||typeof args!=='object'||Array.isArray(args))return {ok:false,reason:'Invalid scene request.'};
  if(method==='read')return {ok:true,...snapshot()};
  if(method==='undo'){
   if(!undo)return {ok:false,reason:'Nothing to undo in this city.'};
   const p=undo;undo=null;return apply(p,false);
  }
  if(!['set','compare'].includes(method)||args.caseCity!==s.city||Object.keys(args).length<2)return {ok:false,reason:'Specify the active caseCity.'};
  const {caseCity,minute=s.minute,cell=s.cell+1,view:mode,reference:base=false,...changes}=args;
  if(!Number.isInteger(minute)||minute<0||minute>120||!Number.isInteger(cell)||cell<1||cell>28||
   (mode!=null&&!stops.includes(mode))||typeof base!=='boolean')return {ok:false,reason:'Invalid case setting.'};
  try{
   const params=settings(caseCity,base?reference(caseCity):s.params,changes);
   const plan={minute,cell:cell-1,params,goal:mode?anchor(mode):s.goal};
   if(method==='set')return apply(plan);
   return {ok:true,...snapshot({...s,...plan,frames:simulate(s.city,params)})};
  }catch{return {ok:false,reason:'Check the city, units and slider ranges.'}}
 }
 function test(){
  pause();view.stop();
  const f=$('caseTrial'),p=s.params,k=hk?'drain':'open',value=hk?(p.drain<140?160:50):!p.open;
  const now=snapshot(),after=action('compare',{caseCity:s.city,[k]:value});
  const name=hk?'Drainage '+p.drain+' → '+value+' mm/h':(p.open?'Keep the gate shut':'Open the gate')+' at '+localTime(s.city,p.stop);
  const line=now.depthCm+' → '+after.depthCm+' cm';
  f.querySelector('div').innerHTML='<span class="cap">Same cell · same minute</span><h2>'+now.place+'</h2><p>'+name+'</p><strong>'+line+'</strong><p>Cell '+now.cell+' · '+now.time+'. Illustrative depth only. '+(hk?'A change cannot diagnose a blocked drain.':'Gate settings have no effect before the switch. This is not the inquiry model.')+'</p><button id="caseApply">Apply test</button><button id="caseExplain">Ask about this test ↗</button>';
  $('caseExplain').hidden=!window.localStations;
  $('caseApply').onclick=()=>{edit({[k]:value});f.close()};
  $('caseExplain').onclick=()=>{
   f.close();draft(cities[s.city].question+' My separate teaching model at cell '+now.cell+' at '+now.time+' shows '+line+' for this test: '+name+'. Explain why this simulated change cannot establish what actually happened.');
  };
  f.showModal();
 }
 function buttons(id,list,handler){
  $(id).replaceChildren(...list.map((label,i)=>{
   const b=document.createElement('button');b.textContent=label;b.onclick=()=>handler(i);return b;
  }));
 }
 function show(city){
  pause();undo=null;
  if($('stationDialog').open)$('stationDialog').close();
  if($('caseTrial').open)$('caseTrial').close();
  box.classList.remove('fileOpen');
  box.closest('.lab').scrollTop=0;
  if(city==='ny'){s=null;view.show(null);return}
  s=saved[city]??=state(city);c=configs[city];hk=city==='hk';
  const m=cities[city];
  $('basinHeading').textContent=m.title;$('caseDate').textContent=m.label+' · '+m.date;
  $('caseHeading').innerHTML=hk?'Test a <em>downpour</em>':'Test the <em>barrier</em>';
  $('caseFact').innerHTML='<b>'+m.metric+'</b><span>'+m.unit+'</span>';
  $('caseIntro').textContent=m.intro;
  $('caseAsk').hidden=!window.localStations;
  $('caseFactors').innerHTML=c.controls.map(([k,label,min,max,step])=>slider('case-'+k,label,min,max,step)).join('')+button('Undo','caseUndo');
  $('caseUndo').disabled=true;
  $('caseDisclaimer').textContent=(hk?'Gauge mode uses the two hourly totals at HQ. The rain slider rescales both hours. Delayed rain after 01:00 is outside this window. Idealized mode uses a one-hour pulse. Each 70 m² cell has a different catchment and grate. No street rain or pipe survey.':
   'Gauge mode starts with the 18:00 Foss reading and interpolates the Ouse between samples. Later Foss samples are reserved for comparison. Idealized mode uses approximate starting levels and a linear rise. Inflow, 4 m³/s per pump and street thresholds are assumptions. This does not reproduce the inquiry forecast.')+
   ' The district, cross section and subsurface geometry are schematic. Depths are simulated. Dashed curve = reference. No safety or operating advice.';
  for(const [k] of c.controls){
   const input=$('case-'+k);
   let start;
   input.oninput=()=>{start??=capture();edit({[k]:+input.value});undo=start};
   input.onchange=()=>{start=null};
  }
  $('caseUndo').onclick=()=>action('undo');
  buttons('casePresets',c.presets.map(p=>p[0]),i=>edit(c.presets[i][1]));
  buttons('choices',m.choices,i=>{
   if(hk){seek(i?'slice':'life');onChoice(i)}
   else edit({open:!!i});
  });
  buttons('caseToggles',c.layers,i=>{s.flags[i]=!s.flags[i];update('view')});
  buttons('caseSites',c.places,i=>{pause();view.focus(c.sites[i]);update()});
  $('caseSites').querySelectorAll('button').forEach((b,i)=>{b.innerHTML='<span>'+c.places[i]+'</span><b></b><i></i>'});
  $('caseTicks').innerHTML=[0,30,60,90,120].map(t=>'<span>'+localTime(city,t)+'</span>').join('');
  view.show(s);update();
 }
 $('casePlay').onclick=()=>{
  if(playing)return pause();
  if(s.minute===120)s.minute=0;
  $('casePlay').textContent='Ⅱ';$('casePlay').setAttribute('aria-label','Pause timeline');showTime();
  playing=setInterval(()=>{if(++s.minute>=120)pause();showTime()},160);
 };
 $('caseMinute').oninput=e=>{pause();s.minute=+e.target.value;showTime()};
 $('caseGap').oninput=e=>{s.spread=e.target.value/10;update('view')};
 $('caseDistance').oninput=e=>{view.focus(cells[s.cell].col*7+Number(e.target.value)-1);update()};
 $('caseReset').onclick=()=>{saved[s.city]=state(s.city);show(s.city);onChoice(hk?0:1)};
 $('caseHome').onclick=()=>{s.yaw=hk?.42:-.37;s.tilt=s.cutYaw=0;seek('block')};
 $('casePan').onclick=e=>e.currentTarget.setAttribute('aria-pressed',String(view.pan()));
 $('casePlus').onclick=()=>view.zoom(1.78);$('caseMinus').onclick=()=>view.zoom(1/1.78);
 $('caseMotion').onclick=()=>{s.motion=!s.motion;update('view')};
 $('caseTest').onclick=test;
 $('caseAsk').onclick=()=>{pause();draft(cities[s.city].question)};
 $('caseEvidence').onclick=()=>{
  if(matchMedia('(max-width:900px)').matches)$('caseFile').scrollIntoView({block:'start'});
  else box.classList.toggle('fileOpen');
  $('caseFile').focus({preventScroll:true});$('caseFile').scrollTop=0;
 };
 $('caseAdjust').onclick=()=>$('caseOptions').scrollIntoView({block:'start'});
 $('caseReturn').onclick=()=>$('caseBrief').scrollIntoView({block:'start'});
 $('caseHide').onclick=()=>box.classList.remove('fileOpen');
 const views=['district','block','street','life','slice','stack'];
 buttons('caseViews',['District','Block','Street','Walk','Cutaway','Layers'],i=>seek(views[i]));
 $('caseViews').querySelectorAll('button').forEach((b,i)=>b.dataset.view=views[i]);
 view=caseView(box,update);
 if(view.flat){
  $('caseMap').setAttribute('aria-label','Illustrative 2D street map and layer indicators');
  for(const name of ['casePan','caseMotion'])$(name).hidden=true;
 }
 return {show,pause(){pause();view.stop()},action,get choice(){return hk?Number(s.goal<1.54):Number(s.params.open)},snapshot:()=>({...snapshot(),walker:{x:s.walker.x,y:s.walker.y},layers:[...s.flags],spacing:s.spread,rendering:view.flat?'2D':'3D'})};
}
