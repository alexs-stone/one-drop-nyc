import {profileLabel,stationName,locations,capacity,transects,viewData} from './wts.mjs';
import {stationPanel} from './site-records.js';
import {configs,reference,simulate,settings,localTime} from './basin.mjs';
import {anchor,band,stops} from './travel.mjs';
import {experimentLink,hkt,trial,reportText} from './wts-study.mjs';
import {depthPanel} from './depth-panel.js';

const $=id=>document.getElementById(id);
const cm=v=>(v*100).toFixed(1)+' cm';
const titles={district:'District',block:'Block',street:'Street',life:'Street life',slice:'Cross section',stack:'Four layers'};
const shade=el=>el.style.setProperty('--fraction',100*(+el.value-el.min)/(el.max-el.min)+'%');
const level=(id,f)=>f.depth[id];
const button=(text,id)=>'<button id="'+id+'">'+text+'</button>';
const slider=(id,name,min,max,step)=>'<label class="factor"><span class="pair">'+name+'<output for="'+id+'"></output></span><input type="range" id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'"></label>';

function shell(){
 return `<div id="caseBrief"><div><b id="basinHeading"></b><span id="caseDate"></span></div>
 <div id="caseLinks"><button id="caseAdjust">Factors</button><button id="caseTest">Test here</button><button id="caseAsk">Ask 4 archives ↗</button><button id="caseSurvey" aria-haspopup="dialog">Survey</button><button id="caseEvidence">Records <span id="caseTally"></span></button></div></div>
 <div id="caseBoard">
 <div id="caseOptions">
 <div class="heading"><span class="cap">What if · model only</span><button id="caseReturn">↑ Model</button><button id="caseReset">Reset</button></div>
 <h2 id="caseHeading"></h2>
 <div id="forcing"><button>Gauge inputs</button><button>Idealized</button></div><small id="forcingNote"></small>
 <div id="rainTiming"><button>Even rain</button><button>Front-loaded</button></div>
 <span id="tankSpot"></span><div id="casePresets" class="presets"></div>
 <div id="caseFactors"></div>
 <div id="choices"></div>
 <div id="tankPanel" hidden><div class="pair"><b>Morse Park</b><output id="tankVolume"></output></div><div class="tankTrack"><i></i></div><div id="tankState"></div><div id="tankCompare"></div><small>No tank → with tank · model only</small></div>
 <p id="trade"></p>
 <details id="caseNotes"><summary>Model assumptions</summary><p id="caseDisclaimer"></p></details>
 </div>
 <div id="caseStage">
 <canvas id="caseMap" tabindex="0" aria-label="3D street model. Scroll or pinch to zoom, drag to rotate, click or use WASD to walk."></canvas>
 <div id="casePins" hidden></div>
 <div id="caseTitleCard"><span class="cap" id="caseScale"></span><div id="streetJump"><h2 id="caseName"></h2><select title="Explore 16 sections" aria-label="Explore 16 sections" id="caseStreet"></select></div><span id="caseSub"></span><small id="probeProfile"></small><small id="caseNearest"></small></div>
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
 <button id="surveyEntry" aria-haspopup="dialog">Flood depth survey ↗</button>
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
 <dialog id="depthDialog" aria-labelledby="depthTitle"></dialog>
 <dialog id="stationDialog" aria-labelledby="stationTitle">
  <form method="dialog"><button aria-label="Close site records">×</button></form>
  <div class="cap">Terrain & station records</div><h2 id="stationTitle"></h2>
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
function scenario(s){
 s.base=simulate('hk',{...s.params,storage:false});
 s.withTank=simulate('hk',{...s.params,storage:true});
 s.frames=s.params.storage?s.withTank:s.base;
}
function state(city){
 const c=configs[city],base=simulate(city);
 return {city,withTank:simulate(city,{storage:true}),cell:c.sites[0],minute:c.focus,frames:base,base,params:reference(city),flags:[true,true,true,true],spread:3.2,
  yaw:.12,tilt:0,cutYaw:0,z:5,goal:5,pan:{x:0,y:0},motion:!matchMedia('(prefers-reduced-motion: reduce)').matches};
}
export function caseLab(box,cities,draft,onChoice,readRecords,caseView){
 box.innerHTML=shell();
 const saved={};
 let s,c,playing,undo,view;
 const survey=depthPanel(readRecords,cell=>action('set',{caseCity:'hk',cell}));
 function openSurvey(){
  pause();view.stop();
  if($('caseTrial').open)$('caseTrial').close();
  survey.open(s.cell+1);
 }
 $('caseSurvey').onclick=$('surveyEntry').onclick=openSurvey;
 const station=stationPanel(minute=>{pause();s.minute=minute;showTime()},pause);
 $('forcing').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>edit(i?{useGauges:false,burst:false}:{useGauges:true}));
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
   place:stationName(cell),view:band(input.goal),settings:{...params},depthCm:+(100*f.depth[cell]).toFixed(1),
   noTankCm:+(100*input.base[minute].depth[cell]).toFixed(1),withTankCm:+(100*input.withTank[minute].depth[cell]).toFixed(1),
   affectedByDiversion:transects[cell].col<2,
   referenceCm:+(input.base[minute].depth[cell]*100).toFixed(1),
   catchment:'Wong Tai Sin · Observatory HQ rainfall proxy, HKPD terrain, modeled water',
    east:838000+transects[cell].x,north:Math.round(822500+transects[cell].y),
    storageM3:Math.round(f.tank.stored),storageLimitM3:capacity,spillM3:Math.round(f.tank.totalSpill),passedM3:Math.round(f.tank.totalPassed),
    rainMmH:+f.rain.toFixed(2),cellDrainLs:+(f.rates[cell]*1000).toFixed(2)};
 }
 function showTime(){
  const {minute:m,city,frames,cell,base}=s,f=frames[m],current=level(cell,f),ref=level(cell,base[m]);
  const delta=+(100*(current-ref)).toFixed(1);
  station.update(m);
  $('caseStreet').value=String(transects[cell].col);
  const tank=f.tank,alt=s.withTank[m].tank;
  $('tankVolume').textContent=tank.enabled?Math.round(tank.stored).toLocaleString('en-US')+' m³':'No tank';
  $('tankPanel').querySelector('i').style.width=(100*tank.stored/capacity)+'%';
  $('tankState').textContent=tank.enabled?(tank.stored>=capacity?'Full · '+Math.round(tank.totalSpill).toLocaleString('en-US')+' m³ overflow':(100*tank.stored/capacity).toFixed(1)+'% of 47,000 m³'):'2023 baseline · storage off';
  $('tankCompare').textContent=cm(ref)+' → '+cm(level(cell,s.withTank[m]));
  $('tankCompare').title='No tank → with tank at '+localTime(city,m)+' HKT. With tank, '+Math.round(alt.stored)+' m³ stored.';
  $('caseClock').textContent=localTime(city,m);
  $('caseZone').textContent=(m<60?'7 Sep · HKT':'8 Sep · HKT');
  range('caseMinute',m);
  $('caseChart').querySelector('line').setAttribute('x1',5*m);
  $('caseChart').querySelector('line').setAttribute('x2',5*m);
  $('caseDelta').querySelector('b').textContent=cm(current);
  $('caseDelta').querySelector('small').textContent=(s.params.storage?(delta>0?'+':'')+delta.toFixed(1)+' cm vs no tank':'No tank · baseline');
  $('caseMetric').firstChild.textContent=(f.rain.toFixed(1)+' mm/h');
  $('caseMetric').lastChild.textContent=((f.rates[cell]*1000).toFixed(2)+' L/s · drain');
  $('caseSub').textContent='Cell '+(cell+1)+' · '+cm(current)+' modeled';
  $('probeProfile').textContent=profileLabel(cell);
  if(s.goal<1.54)$('caseMetric').lastChild.textContent=f.tank.enabled?'Tank · '+(f.tank.stored*100/capacity).toFixed(0)+'%':'Tank · off';
  $('caseName').textContent=stationName(cell);
  $('caseSites').querySelectorAll('button').forEach((b,i)=>{
   const h=level(c.sites[i],f);b.querySelector('b').textContent=cm(h);
   b.setAttribute('aria-pressed',String(cell===c.sites[i]));
   b.style.setProperty('--level',Math.min(100,h*180)+'%');
  });
  $('trade').textContent=((f.rain>0?'Rain is entering the catchment. ':current>.001?'The storm has passed. ':'No rain at this minute. ')+
   (current>.001?(f.rates[cell]>0?'This cell can hold water while its inlet is draining.':'Water remains with no modeled discharge.'):'No standing water here.'));
  view.invalidate();
 }
 function graph(){
  const {cell}=s,frames=s.withTank,base=s.base;
  const max=Math.max(.03,...[...frames,...base].map(f=>level(cell,f)));
  const path=list=>list.map((f,i)=>(i?'L':'M')+i*5+','+(58-54*level(cell,f)/max).toFixed(2)).join('');
  const d=path(frames);
  $('caseChart').innerHTML='<path fill="#c4e3e1" d="'+d+'V60H0Z"/><path stroke="#04767c" fill="none" stroke-width="2" d="'+d+'"/><path stroke="#ae512c" stroke-width="1.5" stroke-dasharray="5 4" fill="none" d="'+path(base)+'"/><line y1="0" y2="60" stroke="#173738" stroke-width="2"/>';
  $('caseChart').setAttribute('aria-label',('With storage in teal, dashed without. ')+'Vertical range 0 to '+cm(max));
  $('caseChart').parentElement.title='Depth · 0 to '+cm(max)+(' · teal with storage, dashed without');
 }
 function update(why){
  if(!s)return;
  const mode=band(s.z),detail=['slice','stack'].includes(mode);
  $('caseScale').textContent=(view.pending?'2D model':view.flat?'2D fallback':titles[mode])+((detail?' · System sketch':' · Wong Tai Sin'));
  $('caseGuide').hidden=detail;$('caseLocator').hidden=detail||view.flat;$('caseStick').hidden=detail;
  $('caseStrata').hidden=mode!=='stack';$('caseSection').hidden=mode!=='slice';
  range('caseDistance',s.cell%7+1,'Cell '+(s.cell+1));
  range('caseGap',s.spread*10,Math.round(s.spread*10)+'');
  $('caseViews').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===mode)));
  $('caseToggles').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(s.flags[i])));
  $('caseMotion').setAttribute('aria-pressed',String(s.motion));
  $('caseMotion').textContent=s.motion?'Ⅱ':'▷';
  $('choices').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(Number(s.params.storage)===i)));

  if(why==='cell'){graph();showTime();return}
  if(why!=='view'){
   for(const [k,,,,,unit] of c.controls)range('case-'+k,s.params[k],s.params[k]+' '+unit);
   $('casePresets').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(Object.entries(c.presets[i][1]).every(([k,v])=>s.params[k]===v))));
   graph();station.render(s);
   $('rainTiming').hidden=!s.params.useGauges;
   $('rainTiming').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(s.params.burst===!!i)));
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
  s.minute=minute;s.params=params;scenario(s);
  if(goal!==s.goal){s.goal=goal;s.pan={x:0,y:0}}
  onChoice(Number(s.params.storage));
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
  if(!Number.isInteger(minute)||minute<0||minute>120||!Number.isInteger(cell)||cell<1||cell>transects.length||
   (mode!=null&&!stops.includes(mode))||typeof base!=='boolean')return {ok:false,reason:'Invalid case setting.'};
  try{
   const params=settings(caseCity,base?reference(caseCity):s.params,changes);
   if(changes.burst===true&&!params.useGauges)return {ok:false,reason:'Use gauge inputs to edit hourly timing.'};
   const plan={minute,cell:cell-1,params,goal:mode?anchor(mode):s.goal};
   if(method==='set')return apply(plan);
   const preview={...s,...plan};scenario(preview);return {ok:true,...snapshot(preview)};
  }catch{return {ok:false,reason:'Check the city, units and slider ranges.'}}
 }
 function test(){
  pause();view.stop();
  const f=$('caseTrial'),now=snapshot(),p=now.settings,rows=trial(now);
  const selected=rows.find(r=>r.burst===(p.useGauges&&p.burst));
  const peak=selected.peakCm>0?'With tank peak · '+selected.peakCm.toFixed(1)+' cm at '+hkt(selected.peak):'Dry with tank at this precision';
  const fill=selected.fill<0?'Not full in two hours':'First full · '+hkt(selected.fill);
  f.querySelector('div').innerHTML=`
   <span class="cap">Wong Tai Sin · Model experiment</span><h2>${now.place}</h2>
   <div class="studyWhen">Cell ${now.cell} · ${now.minute<60?'7 Sep':'8 Sep'} · ${now.time} · simulated depth</div>
   <table><thead><tr><th>Rain profile</th><th>No tank</th><th>With tank</th><th>Change</th></tr></thead>
   <tbody>${rows.map(r=>`<tr class="${r===selected?'selected':''}"><td>${r.name}</td><td>${r.off.toFixed(1)} cm</td><td>${r.on.toFixed(1)} cm</td><td>${r.difference.toFixed(1)} cm</td></tr>`).join('')}</tbody></table>
   <p>${selected.reason}</p>
   <div class="studyStats"><button id="studyFill">${fill}</button><button id="studyPeak">${peak}</button></div>
   <p>${p.useGauges?'Same hourly totals, different timing. Front-loaded places 75% of each hour’s rain in its first 30 minutes. Neither profile measures street rainfall.':'The idealized storm uses a single pulse. Choose Gauge inputs to test timing.'}</p>
   <small>${p.area} ha · ${p.diversion}% diverted · ${p.drain} mm/h inlet · no release for two hours. Depths in this table are modeled.</small>
   <div class="studyActions"><button id="caseApply">${p.storage?'Remove tank':'Add tank'}</button><button id="caseTiming">${p.burst?'Try even rain':'Try front-loaded rain'}</button><button id="caseExplain">Ask about this test ↗</button></div>
   <div class="studyExport"><button id="studySurvey">Depth survey</button><button id="caseShare">Copy experiment link</button><button id="caseSave">Download report</button></div>
   <output id="studyStatus" role="status">Links include settings only. Reports include the extracts you have read.</output>`;
  const jump=minute=>{if(minute>=0){apply({...capture(),minute,params:{...p,storage:true}});f.close()}};
  $('studyFill').disabled=selected.fill<0;$('studyFill').onclick=()=>jump(selected.fill);
  $('studyPeak').disabled=!selected.peakCm;$('studyPeak').onclick=()=>jump(selected.peak);
  $('caseApply').onclick=()=>{edit({storage:!p.storage});f.close()};
  $('caseTiming').hidden=!p.useGauges;
  $('caseTiming').onclick=()=>{edit({burst:!p.burst});f.close()};
  $('caseExplain').hidden=!window.localStations;
  $('caseExplain').onclick=()=>{
   f.close();draft('At '+now.place+', Hong Kong, cell '+now.cell+' at '+now.time+', compare storage on and off. Read this simulation, then ask the relevant archives about Wong Tai Sin on 7–8 Sep 2023. Which assumptions limit this comparison? Do not change the scene.');
  };
  $('studySurvey').onclick=openSurvey;
  $('caseShare').onclick=async()=>{
   const url=new URL(location.href);url.search='';url.hash=experimentLink(now);
   const out=$('studyStatus');
   try{await navigator.clipboard.writeText(url.href);out.textContent=location.protocol==='file:'?'Local replay copied. It needs this file on this device.':'Link copied. No chat or permissions included.'}
   catch{const input=document.createElement('input');input.readOnly=true;input.value=url.href;input.setAttribute('aria-label','Copy this link');out.replaceChildren(input);input.select()}
  };
  $('caseSave').onclick=()=>{
   const records=readRecords();
   const url=URL.createObjectURL(new Blob([reportText(now,rows,records)],{type:'text/plain;charset=utf-8'}));
   const a=document.createElement('a');a.href=url;a.download='one-drop-wong-tai-sin-'+now.cell+'.txt';a.click();
   setTimeout(()=>URL.revokeObjectURL(url),30000);
   $('studyStatus').textContent='Report prepared with '+Object.keys(records).length+' of 4 extracts.';
  };
  f.showModal();f.scrollTop=0;
 }
 function buttons(id,list,handler){
  $(id).replaceChildren(...list.map((label,i)=>{
   const b=document.createElement('button');b.textContent=label;b.onclick=()=>handler(i);return b;
  }));
 }
 function show(city){
  pause();undo=null;
  // A renderer handoff within the same city must preserve the replay notice.
  $('casePath').textContent='';
  survey.dismiss();
  if($('stationDialog').open)$('stationDialog').close();
  if($('caseTrial').open)$('caseTrial').close();
  box.classList.remove('fileOpen');
  box.closest('.lab').scrollTop=0;
  if(city==='ny'){s=null;view.show(null);return}
  s=saved[city]??=state(city);c=configs[city];
  const m=cities[city];
  box.classList.add('wts');
  $('tankSpot').after($('choices'),$('tankPanel'));$('tankPanel').hidden=false;
  $('caseLocator').width=240;$('caseLocator').height=220;
  $('basinHeading').textContent=m.title;$('caseDate').textContent=m.label+' · '+m.date;
  $('caseHeading').innerHTML='Test <em>storage</em>';
  $('caseFact').innerHTML='<b>'+m.metric+'</b><span>'+m.unit+'</span>';
  $('caseIntro').textContent=m.intro;
  $('caseAsk').hidden=!window.localStations;
  $('caseFactors').innerHTML=c.controls.map(([k,label,min,max,step])=>slider('case-'+k,label,min,max,step)).join('')+button('Undo','caseUndo');
  $('caseUndo').disabled=true;
  $('caseDisclaimer').textContent=('The four main sections use assumed run-on. In the other twelve, lower points receive more runoff relative to their seven-point street average. Terrain is a teaching proxy. No pipe survey or calibration is implied. HQ rain is a proxy 4.9 km away. Hourly totals rescale together. Even and front-loaded timing are assumptions. Assumed catchment and diversion are adjustable. No tank release in two hours. Excess bypasses storage. Downstream runoff drives two road sections. Each 70 m² probe also receives local rain. The other 14 sections are controls without a modeled tank connection. Probes are independent. Grates are illustrative. Widths, windows, road furniture and below-ground details are illustrative. Building outlines postdate the storm.')+
   (' Dashed curve = same storm without storage.')+' Depths are simulated. No safety or operating advice.';
  for(const [k] of c.controls){
   const input=$('case-'+k);
   let start;
   input.oninput=()=>{start??=capture();edit({[k]:+input.value});undo=start};
   input.onchange=()=>{start=null};
  }
  $('caseUndo').onclick=()=>action('undo');
  buttons('casePresets',c.presets.map(p=>p[0]),i=>edit(c.presets[i][1]));
  buttons('choices',m.choices,i=>{
   edit({storage:!!i});
  });
  buttons('caseToggles',c.layers,i=>{s.flags[i]=!s.flags[i];update('view')});
  buttons('caseSites',c.places,i=>{pause();view.focus(c.sites[i]);if(s.goal>4.58)seek('block');update()});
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
 $('caseDistance').oninput=e=>{pause();view.focus(transects[s.cell].col*7+Number(e.target.value)-1);update()};
 $('caseReset').onclick=()=>{saved[s.city]=state(s.city);show(s.city);onChoice(0)};
 $('caseHome').onclick=()=>{s.yaw=.12;s.tilt=s.cutYaw=0;seek('block')};
 $('casePan').onclick=e=>e.currentTarget.setAttribute('aria-pressed',String(view.pan()));
 $('casePlus').onclick=()=>view.zoom(1.78);$('caseMinus').onclick=()=>view.zoom(1/1.78);
 $('caseMotion').onclick=()=>{s.motion=!s.motion;update('view')};
 $('caseTest').onclick=test;
 $('caseAsk').onclick=()=>{pause();view.stop();draft(cities[s.city].question)};
 $('caseEvidence').onclick=()=>{
  if(matchMedia('(max-width:900px)').matches)$('caseFile').scrollIntoView({block:'start'});
  else box.classList.toggle('fileOpen');
  $('caseFile').focus({preventScroll:true});$('caseFile').scrollTop=0;
 };
 $('caseAdjust').onclick=()=>$('caseOptions').scrollIntoView({block:'start'});
 $('caseReturn').onclick=()=>$('caseBrief').scrollIntoView({block:'start'});
 $('caseHide').onclick=()=>box.classList.remove('fileOpen');
 const views=['district','block','street','life','slice','stack'];
 $('caseStreet').replaceChildren(...locations.map((name,i)=>new Option(name,String(i))));
 $('caseStreet').onchange=()=>{pause();view.focus(Number($('caseStreet').value)*7+3);seek('block');update()};
 $('rainTiming').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>edit({burst:!!i}));
 buttons('caseViews',['District','Block','Street','Walk','Cutaway','Layers'],i=>seek(views[i]));
 $('caseViews').querySelectorAll('button').forEach((b,i)=>b.dataset.view=views[i]);
 view=caseView(box,update,viewData,configs.hk);
 if(view.flat){
  $('caseMap').setAttribute('aria-label','Illustrative 2D street map and layer indicators');
  for(const name of ['casePan','caseMotion'])$(name).hidden=true;
 }
 return {show,refreshSurvey(){
  const record=readRecords().street;
  $('surveyEntry').textContent=record?'Explore survey maxima ↗':'Flood depth survey ↗';
  survey.refresh();
 },pause(){pause();view.stop()},action,get choice(){return Number(s.params.storage)},snapshot:()=>({...snapshot(),walker:s.walker?{x:s.walker.x,y:s.walker.y}:null,layers:[...s.flags],spacing:s.spread,rendering:view.pending||view.flat?'2D':'3D'})};
}
