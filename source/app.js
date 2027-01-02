import {compareAt} from './paired.mjs';
import {mountPlayground} from './playground.mjs';
import {mountAtlas} from './atlas.js';
import {normalizeExperiment,nearestInlet} from './experiment.mjs';
const inlets=Object.entries(D.inlets).map(([id,[x,y]])=>({id,x,y}));
import {band} from './travel.mjs';
import {eventDay,modelOffset,renderFinding} from './findings.mjs';
import {initNetwork} from './network.js';
import {createAmbience} from './ambient.js';
const ambience=createAmbience();
import {start} from './lab-view.js';
import {solve} from './hydro.mjs';
import {cellDepth} from './cell-depth.mjs';
import M from './mesh.json';
import D from './district.json';
M.nodes.forEach((node,id)=>node.id=id);
import O from './observations.json';
const $=s=>document.getElementById(s),$$=s=>[...document.querySelectorAll(s)];
const paths={life:'M12 11c-2 0-7 5-7 8s5 1 7 1 7 2 7-1-5-8-7-8zM3 7a1.7 2.5 0 1 1 0 5 1.7 2.5 0 1 1 0-5M9 2a1.7 3 0 1 1 0 6 1.7 3 0 1 1 0-6M16 2a1.7 3 0 1 1 0 6 1.7 3 0 1 1 0-6M21 7a1.7 2.5 0 1 1 0 5 1.7 2.5 0 1 1 0-5',audio:'M3 9h4l6-5v16l-6-5H3zM16 9q3 3 0 6M19 5q7 7 0 14',silent:'M3 9h4l6-5v16l-6-5H3zM17 10l5 5m-5 0l5-5',book:'M12 5Q7 2 2 4v15q5-2 10 1 5-3 10-1V4q-5-2-10 1v15',close:'M4 4l16 16M4 20L20 4',district:'M2 7l10-5 10 5v10l-10 5-10-5zM2 7l10 5 10-5M12 12v10',street:'M3 20L9 4M21 20L15 4M12 5v3m0 3v3m0 3v4',slice:'M3 4v16h18V4M2 10h20M7 14h9v3H7z',stack:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',pan:'M12 2v20M2 12h20M9 5l3-3 3 3M5 9l-3 3 3 3M9 19l3 3 3-3M19 9l3 3-3 3',reset:'M4 5v6h6M4.4 11a8 8 0 1 1 1.3 6',plus:'M4 12h16M12 4v16',minus:'M4 12h16',pause:'M7 5h3v14H7zM14 5h3v14h-3z',play:'M7 4l12 8-12 8z',adjust:'M3 6h18M3 12h18M3 18h18M8 4v4m8 2v4m-7 2v4'};
const ico=k=>'<i><svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'" '+(['play','pause'].includes(k)?'fill="currentColor"':'')+'/></svg></i>';
$$('[data-i]').forEach(e=>e.outerHTML=ico(e.dataset.i));
const labels={'BCH 84 ST':'Beach 84th St','BCH 85 ST':'Beach 85th St','BCH 86 ST':'Beach 86th St','BCH CHANNEL DR':'Beach Channel Dr','ROCKAWAY FWY':'Rockaway Fwy'};
const names=['84th St','85th St','86th St','Channel Dr'];
const scales={life:'Street life',street:'Street',block:'Block',district:'District',slice:'Cross section',stack:'Four layers'};
let scale='life';
const layers=['Rain','Street','Drains','Ground'];
const topics=['Ponding','Drainage','Rain timing','Bay pressure'];
const questions=['When does water rise over the curb?','Can the drain keep up?','What if rain peaks later?','Is the bay holding water back?'];
const factors=[['rain','Rain peak',0,120,5,'mm/h'],['tide','Bay level',-80,80,5,'cm'],['drain','Drain capacity',0,150,5,'%'],['soak','Rain absorbed',0,90,5,'%'],['shift','Peak timing',-60,60,5,'min']];
import {referenceStorm as base} from './storm.mjs';
const presets={both:base,tide:{...base,rain:0,tide:55},storm:{...base,tide:0,gate:false}};
const baseline=solve({...M,...base});
const opening={...base,rain:0,tide:0};
const initialFrames=solve({...M,...opening});
const defaults=()=>({mode:'life',minute:144,params:{...opening},flags:[true,true,true,true],motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,forced:false,spread:39,houses:true,node:M.nodes[M.sites[0]]});
let factorKey=null,without=null;
let s=defaults(),site=0,frames=initialFrames,yMax=1,timer,active='',selectedKey='',queue=false,still=false;
const lab=document.querySelector('.lab');
const fmt=m=>String(Math.floor((510+m)/60)).padStart(2,'0')+':'+String((510+m)%60).padStart(2,'0');
const cm=n=>(100*n).toFixed(1)+' cm';
const pm=n=>n>0?'+'+n:String(n);
const stamp=O.points.map(([t,v])=>[t.split(':').reduce((a,c)=>a*60+Number(c),0)/60-510,t,v]);
const percent=el=>el.style.setProperty('--fraction',((+el.value-el.min)/(el.max-el.min)*100)+'%');
const pressed=(e,k)=>e.setAttribute('aria-pressed',String(k));
const pins=[];
function mark(n,x,y,text,orient,key,hi,w,h){
 const btn=pins[n]??(pins[n]=document.createElement('button'));
 if(!btn.parentElement){$('pins').append(btn);btn.innerHTML='<b></b><span></span>'}
 btn.hidden=x<8||y<10||x>w-8||y>h-6;
 if(btn.hidden)return;
 btn.dataset.pick=key;btn.className='pin '+orient+(hi?' active':'');
 btn.style.left=x+'px';btn.style.top=y+'px';
 if(btn.lastChild.innerHTML!==text)btn.lastChild.innerHTML=text;
 btn.lastChild.style.translate='0px';
 let box=btn.lastChild.getBoundingClientRect(),parent=$('view').getBoundingClientRect();
 if(box.left<parent.left+4)btn.lastChild.style.translate=parent.left+4-box.left+'px';
 if(box.right>parent.right-4)btn.lastChild.style.translate=parent.right-4-box.right+'px';
}
function layout(project,{w,h,roaming,rate,sectionProject,sectionPoint,section,strip,labels:points,layers:opening}){
 const {f,node,mode}=s;let n=0;
 const border=$('sectionEdge'),line=$('transect');
 border.hidden=!strip||opening>.20;
 line.hidden=border.hidden;
 if(!border.hidden){
   const road=streetCells(),along=road.indexOf(node)/Math.max(1,road.length-1);
   line.style.cssText='left:'+(22+56*along)+'%;top:'+Math.max(10,h-strip-39)+'px;opacity:'+section*(1-opening);
   border.style.opacity=section*(1-opening);
 }
 $('cutControl').hidden=section<.83||opening>.16;
 $('layerControl').hidden=opening<.88;
 $('pins').style.opacity=mode==='stack'?Math.max(0,opening*5-4):mode==='slice'?Math.max(0,section*3-2)*Math.max(0,1-opening*6):1;
 const pin=(point,label,o,k,hi=false)=>mark(n++,...project(point),label,o,k,hi,w,h);
 if(roaming&&scale!=='district'&&mode!=='stack'&&mode!=='slice'){
   $('captionTag').textContent='Walk · model cell #'+(node.id+1)+'';
   $('name').textContent=labels[node.road];
   $('subtitle').textContent='Nearby model · '+cm(f.depth[node.id])+' · '+fmt(s.minute);
   $('map').dataset.stage=roaming.dogDepth>=.42?'fish':roaming.dogDepth>=.185?'swim':'walk';
 }else if(mode==='life'){/* Physical actors use the local stage camera. */}else if(mode==='district'){
   for(let i=0;i<4;i++){
      if(scale==='block'&&i!==site)continue;
      let a=M.nodes[M.sites[i]];
      pin([a.x,a.y,.4+f.depth[a.id]],names[i]+'<strong>'+cm(f.depth[a.id])+'</strong>',i===2?'down':i===3?(w<610?'up':'side'):i===0&&w>820?'side':'up','site'+i,site===i);
   }
 }else if(mode==='street'){
   pin([node.x,node.y,2.92],'Depth<strong>'+cm(f.depth[node.id])+'</strong>','up','read',true);
 }else if(mode==='slice'){
   const a=sectionPoint.angle,p=(x,z)=>[node.x+x*Math.cos(a),node.y+x*Math.sin(a),z];
   const label=(point,text,key,hi=false)=>mark(n++,...sectionProject(point),text,'up',key,hi,w,h);
   if(section>.67&&opening<.1667){
     label(p(-3.8,.19+f.depth[node.id]),cm(f.depth[node.id]),'read',true);
     label(p(.2,-3.8),rate>.001?rate.toFixed(2)+' L/s':'No outflow','pipe');
     label(p(5.34,-2.51),'Bay '+f.level.toFixed(2)+' m','bay');
   }
 }else{
   for(let i=0;i<4;i++)if(s.flags[i]&&opening>.8){
     const values=[f.intensity.toFixed(0)+' mm/h',cm(f.depth[node.id]),rate.toFixed(2)+' L/s',node.z.toFixed(2)+' m'];
     const [x,y]=points[i];
     mark(n++,x,y,layers[i]+'<strong>'+values[i]+'</strong>',i%2===0?'side':'left','layer'+i,false,w,h);
   }
 }
 pins.slice(n).forEach(b=>b.hidden=true);
 $('status').textContent=mode==='slice'?'Illustrative pipe · '+rate.toFixed(2)+' L/s':mode==='stack'?'Illustrative inlet · '+labels[node.road]:f.intensity.toFixed(1)+' mm/h rain  ·  Bay '+f.level.toFixed(2)+' m';
}
function info(html){
 network.hide();
 $('details').innerHTML=html;$('info').hidden=false;$('info').scrollTop=0;
}
function details(key){
 if(key==='notes')stop();
 selectedKey=key;
 let node=s.node,h=s.f.depth[node.id],head='<span class="cap">Scenario · '+fmt(s.minute)+' EDT</span>';
 let text=head+'<h3>'+labels[node.road]+'</h3><p>Modeled depth <b>'+cm(h)+'</b>. The base case at the same minute gives '+cm(baseline[s.minute].depth[node.id])+'.</p><p>Sampled ground '+node.z.toFixed(2)+' m. Road width '+node.w.toFixed(1)+' m. The near-street camera centers on this cell.</p>';
 if(key==='bay')text=head+'<h3>Coastal boundary</h3><p>Inwood reference '+M.forcing[s.minute].toFixed(2)+' m NAVD88. With the selected offset the external stage is '+s.f.level.toFixed(2)+' m.</p><p>Inwood is outside the district. This is an assumed boundary, never a reading at a house.</p>';
 if(key==='pipe')text=head+'<h3>Drainage</h3><p>The pipe illustrates this cell. Only street depth is shown to scale. The bay column is a schematic indicator of downstream pressure. Outlet flow depends on available water, the capacity slider and downstream pressure. It stops if the bay reaches the local water surface.</p><p>Overland flow and the two assumed coastal openings operate separately. The actual pipe route and dimensions are unknown.</p>';
 if(key==='life')text=head+'<h3>Along the curb</h3><p>This is an original illustration of the selected street depth. The dog shifts from walking to paddling between 18.5 and 28.5 cm. At 42 cm two fictional fish join the scene.</p><p>The animation follows the current road and minute. Change the time or rainfall to see the animal respond. The thresholds are artistic choices and do not describe safe depths. Never enter floodwater.</p>';
 if(key==='readings')text=head+'<h3>Beach 84th · same scale</h3>'+
  pairedRulers()+
  '<p><b>56.01 cm · recorded peak</b><br>Highest Beach 84th sensor sample at 10:28:44 EDT on 20 Sep 2024.</p>'+
  '<p><b id="nearbySample"></b><br>The sensor reading closest in time, from the same fixed spot. This timestamp can differ from the slider.</p>'+
  '<p><b>'+cm(h)+' · simulation at '+fmt(s.minute)+'</b><br>Cell '+(node.id+1)+' · '+labels[node.road]+'. This value follows you and your settings. It does not reconstruct the flood.</p>'+
  '<p>High bay water can slow drainage here. The model has no reverse flow through pipes. A blocked inlet would need inspection.</p>'+
  '<a href="https://data.cityofnewyork.us/d/aq7i-eu5q" target="_blank" rel="noreferrer">FloodNet data ↗</a>';
 if(key==='notes')text='<span class="cap">Field notes · Queens</span><h3>What is measured?</h3><p><b>Local simulation.</b> Sliders rerun the model in this browser. Network reads historical records from four optional companion pages after permission. The five-site edition connects independent archive origins. The street scene is illustrated. The dog, fish, people and houses are fictional. Use W A S D or drag the thumbstick to roam. Tap open ground or the small map to walk there. Shift runs, F toggles follow, and Escape cancels a route. During a walk the chart shows the nearest street cell, including when you leave the road. It does not estimate water in yards or buildings.</p><p><b>One street sensor.</b> FloodNet (NYU and CUNY) recorded 52 readings on 20 Sep 2024. Peak depth was 56.01 cm at 10:28:44 EDT. JFK recorded a trace of rain that day. The sliders describe a hypothetical storm. The blue vertical line marks the selected rain peak. When Water is connected, the gold line marks the first Inwood peak in the window. The comparison badge isolates the last change by resetting just that factor in a parallel run.</p><p id="real"></p><p><b>What changes?</b> Each edit reruns five hours from dry streets. A two-hour rain pulse shifts around 10:30. The bay offset shifts a six-minute Inwood record interpolated to minutes. Closing the coastal boundary stops exchange at two street ends. High bay water can slow gravity drainage. The model has no reverse flow through pipes.</p><p>94 connected storage cells use 3DEP terrain samples. Width, a 4× contributing area, 12 cm nominal curb, inlet weights, gravity capacity and terminal connections are simplified. The colored water is a street overlay on a flat display base. The pipes are illustrative. This teaching model has not been calibrated to this flood. No neighborhood forecast.</p><p>Base case · 85 mm/h peak at 10:30, +25 cm bay, 65% drainage, 15% absorbed, coastal boundary open.</p><p>Use the previous atlas for the 52 original readings, building records and the full inlet index.</p><a href="Field-Atlas.html">Open field atlas ↗</a><br><a href="https://data.cityofnewyork.us/d/inkn-q76z" target="_blank" rel="noreferrer">Streets ↗</a><a href="https://data.cityofnewyork.us/d/5zhs-2jue" target="_blank" rel="noreferrer">Buildings ↗</a><a href="https://data.cityofnewyork.us/d/2w2g-fk3i" target="_blank" rel="noreferrer">Inlets ↗</a><a href="https://data.cityofnewyork.us/d/aq7i-eu5q" target="_blank" rel="noreferrer">FloodNet ↗</a><a href="https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer" target="_blank" rel="noreferrer">USGS 3DEP ↗</a><a href="'+O.sources.observed+'" target="_blank" rel="noreferrer">Inwood ↗</a><a href="'+O.sources.rain+'" target="_blank" rel="noreferrer">NOAA JFK ↗</a>';
 if(key?.startsWith('B')&&D.lots.find(l=>l.id===key)){
   const b=D.lots.find(l=>l.id===key);text='<span class="cap">City footprint · '+key+'</span><h3>Building record</h3><p>'+b.area+' m² footprint · '+b.h.toFixed(1)+' m roof height. '+(b.year?'Built '+b.year+'.':'')+'</p><p>Depth estimates apply to the nearby road. There is no estimate of indoor flooding.</p>';
 }
 if(key?.startsWith('CB'))text=head+'<h3>'+key+'</h3><p>City catch basin. The mapped location is known. Its connection and discharge capacity are assumptions in this model.</p>';
 if(key?.startsWith('layer')){
   let j=Number(key.at(-1));text=head+'<h3>'+layers[j]+'</h3><p>'+['Rain follows a two-hour pulse. Vary peak intensity and timing to move it relative to the bay high.','Street depth uses local storage plus exchange across adjacent road segments.','The cut pipe illustrates the selected street cell. Its flow responds to drain capacity, water depth and bay pressure. Its position and size are illustrative.','The selected road elevation comes from USGS 3DEP. The layered soil and rock are illustrative.'][j]+'</p>';
 }
 const isInlet=key?.startsWith('CB');
 const object=isInlet?'2w2g-fk3i':D.lots.some(l=>l.id===key)?'5zhs-2jue':null;
 if(object)text+='<p><a target="_blank" rel="noreferrer" href="https://data.cityofnewyork.us/d/'+object+'">NYC inventory ↗</a></p>'+(isInlet?'<button id="objectRead">Read inlet inventory ↗</button>':'');
 info(text);observed();
 if(isInlet)$('objectRead').onclick=()=>{close();$('links').click();const b=$('allow-drain');if(!network.snapshot().active.includes('drain'))b.click()};
}
function close(){selectedKey='';$('info').hidden=true}
function pairedRulers(){
 const pair=compareAt(O.points,s.minute,s.f.depth[M.sites[0]]);
 if(!pair)return '<p>No matching sensor series.</p>';
 const {observedCm,modelCm,time,scaleCm,offsetSeconds:offset}=pair;
 const diff=Math.abs(offset);
 const lag=diff?Math.floor(diff/60)+'m '+diff%60+'s '+(offset>0?'later':'earlier'):'at the same time';
 const gauge=(kind,title,clock,value,decimals)=>'<div class="depthColumn '+kind+'"><b>'+title+'</b><time>'+clock+'</time>'+
  '<div class="ruler"><i style="height:'+100*value/scaleCm+'%"></i></div><strong>'+value.toFixed(decimals)+' cm</strong></div>';
 return '<div class="sampleLag">Sensor reading '+lag+' · EDT</div><div id="pairedDepth">'+gauge('measured','Sensor',time,observedCm,2)+
  '<div class="ticks">'+[scaleCm,scaleCm/2,0].map(t=>'<span>'+t+'</span>').join('')+'</div>'+
  gauge('simulated','Model',fmt(s.minute),modelCm,1)+'</div>'+
  '<p>The sensor samples at irregular intervals. The model runs in whole minutes at the same location. Their difference does not measure model error.</p>';
}
function observed(){
 const v=stamp.reduce((a,b)=>Math.abs(a[0]-s.minute)<=Math.abs(b[0]-s.minute)?a:b);
 $('observed').textContent=v[2].toFixed(2)+' cm';
 $('at').textContent=v[1];
 $('modelDepth').textContent=cm(s.f.depth[s.node.id]);
 $('modelLabel').textContent=fmt(s.minute)+' · #'+(s.node.id+1);
 if(selection&&(s.minute!==selection.minute||s.node.id!==M.sites[0]||s.mode!=='street'))clearEvent();
 if($('nearbySample'))$('nearbySample').textContent=v[2].toFixed(2)+' cm · measured at '+v[1];
 if($('real'))$('real').textContent='Nearest FloodNet reading · '+v[2].toFixed(2)+' cm at '+v[1]+' EDT.';
}
function pick(k,id){
 stop();
 close();
 if(k==='life')return details('life');
 if(k==='bay'||k?.startsWith('CB')||D.lots.some(b=>b.id===k))return details(k);
 if(k==='cross')return details('pipe');
 if(id!=null){setNode(id);sync();change('street')}
}
function staticMode(){
 still=true;$('pins').hidden=true;scale=s.mode='district';modeUI();lab.classList.add('still');
 $('map').setAttribute('aria-label','Still view. Controls update the chart and four model readings.');
}
let selection;
function clearEvent(){
 selection=null;
 if(s.observedCm!=null){delete s.observedCm;viewer.update(s)}
 $('focusEvent').hidden=$('eventPin').hidden=true;
 $('focusEvent').firstElementChild.replaceChildren();
 $('eventPin').textContent='';$('eventPin').style.removeProperty('left');
}
function locateSample(pair,station,source='network'){
 const at=pair[station+'Time'],offset=modelOffset(at);
 if(offset===null||document.body.classList.contains('away'))return;
 if($('investigator')&&!$('investigator').hidden)$('closeAsk').click();
 network.hide();stop();viewer.halt?.();lab.classList.remove('adjusting');
 $('drawer').innerHTML=ico('adjust')+'Factors';
 clearEvent();
 s.minute=Math.round(offset);location(0,true);
 if(station==='street'){s.observedCm=pair.streetValue;viewer.update(s)}
 selection={minute:s.minute,source,station};
 const bay=station==='bay',text=$('focusEvent').firstElementChild;
 const header=document.createElement('b');
 header.textContent=eventDay(pair.year)+' · '+at+' EDT';
 const value=bay?'Inwood bay · '+pair.bayValue+' m NAVD88':'Beach 84th · '+pair.streetValue.toFixed(2)+' cm';
 const note=source==='test'?'Missing-sample test · retained reading. Scene is simulated.':pair.year===2023?'2023 peak only. Clock aligned to the 2024 model.':'Selected sample. Water in the scene is simulated.';
 text.replaceChildren(header,document.createTextNode(value+' · '+note));
 if(!bay&&!still){
  const key=document.createElement('small');
  key.textContent='Teal ring = sensor · Orange = model';
  text.append(key);
 }
 $('focusEvent').hidden=$('eventPin').hidden=false;
 $('focusEvent').lastElementChild.focus({preventScroll:true});
 $('eventPin').style.left=offset/3+'%';$('eventPin').textContent=pair.year;
}
$('focusEvent').lastElementChild.onclick=clearEvent;
$('jumpPeak').onclick=()=>{
 const peak=stamp.reduce((a,b)=>a[2]>=b[2]?a:b);
 locateSample({year:2024,streetTime:peak[1],streetValue:peak[2]},'street','local');
};
addEventListener('drop:city',clearEvent);
addEventListener('drop:clear-test',()=>{if(selection?.source==='test')clearEvent()});
addEventListener('drop:clear-sample',()=>{if(selection?.source==='answer')clearEvent()});
addEventListener('drop:withdraw',e=>{
 if(selection&&selection.source!=='local'&&selection.station===e.detail)clearEvent();
});
const network=initNetwork({closeNotes(){stop();close()},explore:minute=>{stop();s.minute=minute;location(0,false)},locateSample});
const viewer=start({layout,pick,staticMode,visit(id){
 if(id===s.node.id)return;
 setNode(id);sync();update()
},focusSite:i=>location(i,false),arrive(mode,next){
 close();s.mode=mode;scale=next;modeUI();update();
}});
function streetCells(){
 const n=s.node;
 return M.nodes.filter(m=>{
   if(m.road!==n.road)return false;
   if(n.road==='BCH 84 ST')return (m.id>=68)===(n.id>=68);
   if(n.road==='BCH CHANNEL DR')return (m.y<-102)===(n.y<-102);
   return true;
 }).sort((a,b)=>n.road==='BCH CHANNEL DR'||n.road==='ROCKAWAY FWY'?a.x-b.x:a.y-b.y)
}
function setNode(id){
 s.node=M.nodes[id];site=M.sites.indexOf(id);
 if(site<0)site=M.sites.findIndex(i=>M.nodes[i].road===s.node.road);
 graph()
}
function path(data){
 return data.map((f,i)=>(i?'L':'M')+(i/300*1000).toFixed(2)+' '+(70-64*f.depth[s.node.id]/yMax).toFixed(2)).join('')
}
function graph(){
 const max=Math.max(...frames.map(f=>f.depth[s.node.id]),...baseline.map(f=>f.depth[s.node.id]));
 yMax=Math.max(.05,Math.ceil(max*10)/10);
 $('curve').setAttribute('d',path(frames));$('reference').setAttribute('d',path(baseline));$('shading').setAttribute('d',path(frames)+'L1000 72H0Z');
 $('chartTitle').textContent=(labels[s.node.road].replace('Beach ','').replace('Channel Dr','Channel'))+' · model #'+(s.node.id+1);
}
function update(){
 const {minute,mode,node}=s;const f=s.f=frames[minute],d=f.depth[node.id];
 $('rainMark').hidden=s.params.rain===0;$('rainMark').style.left=(120+s.params.shift)/3+'%';
 const bayMin=network.bayPeakMinute?.();
 $('bayMark').style.left=(bayMin!=null?bayMin:M.forcing.indexOf(Math.max(...M.forcing)))/3+'%';
 $('impact').hidden=!factorKey||!without||s.params[factorKey]===base[factorKey];
 if(!$('impact').hidden){
  const k=factorKey,ref=k==='shift'?fmt(120+base.shift):k==='gate'?'open':base[k]+factors.find(f=>f[0]===k)[5];
  const diff=+(100*(d-without[minute].depth[node.id])).toFixed(1);
  const title=k==='gate'?'Coast':factors.find(f=>f[0]===k)[1];
  $('impact').innerHTML='<span>'+title+' vs '+ref+'</span> <b>'+pm(diff)+' cm</b>';
 }
 $('meter').hidden=!['life','street'].includes(mode);
 $('captionTag').textContent=mode==='life'?'20 Sep 2024 · model #'+(node.id+1):'Queens, NY  /  20 Sep 2024';
 const state=d<.185?0:d<.42?1:2;
 $('map').dataset.stage=mode==='life'?['walk','swim','fish'][state]:mode;
 ambience.update({rain:f.intensity/120,depth:d,life:mode==='life',motion:s.motion});
 const range=d>1?Math.ceil(d*2)*.5:1;
 $('meter').style.setProperty('--level',Math.min(100,d/range*100)+'%');
 $('meter').style.setProperty('--curb',12/range+'%');
 $('gaugeDepth').textContent=cm(d);$('wet').textContent=d>.12?'Over curb':d>.001?'Below curb':'Dry';
 $('stripes').innerHTML=Array.from({length:5},(_,i)=>'<span style="bottom:'+i*25+'%">'+(i*25*range).toFixed(i*25*range%1?1:0)+'</span>').join('');
 $('time').textContent=fmt(minute);$('seek').value=minute;$('seek').setAttribute('aria-valuetext',fmt(minute)+' EDT, '+cm(d));
 $('needle').style.left=minute/3+'%';$('needle').style.height=(2+64*d/yMax)/72*100+'%';
 $('view').style.setProperty('--sky','hsl(195 38% '+(93-f.intensity*.124)+'%)');
 const title=scale==='block'?labels[node.road]:mode==='district'?'Rockaway Peninsula':mode==='stack'?'Inside the drain':labels[node.road];
 $('name').textContent=title;
 $('subtitle').textContent=scale==='block'?'Neighborhood · '+cm(d)+' at this street':mode==='life'?'Simulated · '+fmt(minute)+' · '+cm(d)+' · '+(state===0?'Walking':state===2?'Swimming · two fish':d<.285?'Wading':'Paddling'):mode==='street'?'Water depth · '+cm(d)+'  /  10 cm ticks':mode==='slice'?'Illustrative section · '+cm(d):mode==='stack'?labels[node.road]+' · illustrative':'94 street cells · simulated depths';
 $('key').textContent='0 cm';$('key2').textContent='56+ cm';
 let delta=(d-baseline[minute].depth[node.id])*100;
 const pressure=f.level>=d+node.z&&d>.0001;
 const focus=[
   d>.12?cm(d-.12)+' above the modeled curb.':'Water is below the 12 cm curb.',
   'Drain capacity '+s.params.drain+'%. '+(pressure?'The bay is holding back discharge.':'Try lowering capacity to compare depths.'),
   'Rain peaks at '+fmt(120+s.params.shift)+'. Shift the peak to compare depths.',
   'Bay '+f.level.toFixed(2)+' m. '+(pressure?'Back pressure stops outflow.':'Compare the bay level with the street water surface.')
 ];
 const topic=site<0?0:site;
 $('effect').textContent=questions[topic]+' '+focus[topic]+' '+(Math.abs(delta)<.05?'Matches the base case.':Math.abs(delta).toFixed(1)+' cm '+(delta<0?'shallower':'deeper')+' than the base case.');
 for(let i=0;i<4;i++){
   const id=M.sites[i],h=f.depth[id],el=$('station'+i);
   el.querySelector('b').textContent=(h*100).toFixed(1);
   pressed(el,node.id===id);
   const delta=(h-baseline[minute].depth[id])*100;
   el.querySelector('.tiny').textContent='Model #'+(id+1)+' · '+topics[i];
   el.querySelector('.tiny').dataset.model='Model #'+(id+1);el.title=questions[i];
 }
 $('position').textContent='Cell '+(node.id+1)+' · '+node.z.toFixed(2)+' m';
 network.update(minute);
 if(window.dropScene)window.dispatchEvent(new Event('drop:tick'));
 if(selectedKey==='readings'&&s.node.id!==M.sites[0])close();
 observed();if(selectedKey&&['readings','life','pipe','bay','read','layer0','layer1','layer2','layer3'].includes(selectedKey)){
  const scroll=$('info').scrollTop;details(selectedKey);$('info').scrollTop=scroll;
 }
 viewer.update(s);
 if(still){
  $('map').style.background='center/contain no-repeat url('+window.PLATES[mode==='slice'?1:0]+')';
  $('subtitle').textContent='Still image · values update below';
 }
}
function modeUI(){
 $('view').dataset.mode=s.mode;
 $('view').dataset.scale=scale;
 document.querySelector('.zoomHint span').textContent=scale==='stack'?'Scroll out to street':scale==='district'?'Zoom in on a pin':'Scroll in for layers';
 $('scaleName').innerHTML=ico(scale==='block'?'district':scale)+scales[scale];
 $('view').classList.toggle('near',s.mode==='street'||s.mode==='slice'||s.mode==='life'||scale==='block');
}
function change(mode,zoom){
 if(mode!=='street'&&selection)clearEvent();
 close();s.mode=mode;scale=zoom==null?mode:band(zoom);viewer.seek(mode,zoom);modeUI();update();
}
function expandControls(open){
 $('sliders').classList.toggle('allKnobs',open);
 $('moreKnobs').setAttribute('aria-expanded',String(open));
}
function setup(){
 $('moreKnobs').onclick=()=>expandControls(!$('sliders').classList.contains('allKnobs'));
 $('sliders').innerHTML=factors.map(([k,label,a,b,step])=>'<label class="factor"><span class="pair">'+label+'<output id="'+k+'Value"></output></span><input type="range" aria-label="'+label+'" id="'+k+'" min="'+a+'" max="'+b+'" step="'+step+'"></label>').join('');
 $('levels').innerHTML=layers.map((v,i)=>'<button data-layer="'+i+'" aria-pressed="true">'+v+'</button>').join('');
 $('stations').innerHTML=names.map((v,i)=>'<button id="station'+i+'" data-site="'+i+'"><span class="site">'+v+'<span class="tiny"></span></span><span class="reading"><b style="font-weight:400"></b><em>cm</em></span></button>').join('');
}
function sync(){
 for(let [k,,,,,unit] of factors){
   $(k).value=s.params[k];percent($(k));
   let v=k==='shift'?fmt(120+s.params[k]):(k==='tide'?pm(s.params[k]):s.params[k])+' '+unit;
   $(k+'Value').textContent=v;$(k).setAttribute('aria-valuetext',v)
 }
 $('gate').checked=s.params.gate;$$('[data-preset]').forEach(b=>pressed(b,b.dataset.preset===active));
 $$('[data-layer]').forEach((b,i)=>pressed(b,s.flags[i]));
 $('gap').value=s.spread;percent($('gap'));
 const sel=streetCells();
 $('distance').max=sel.length-1;$('distance').value=sel.indexOf(s.node);percent($('distance'));
 $('motion').innerHTML=ico(s.motion?'pause':'play');$('motion').title=s.motion?'Pause animation':'Resume animation';$('motion').setAttribute('aria-label',$('motion').title);
}
function recompute(k=null){
 stop();
 factorKey=k;
 sync();
 if(queue)return;queue=true;
 requestAnimationFrame(()=>{queue=false;frames=solve({...M,...s.params});without=factorKey?solve({...M,...s.params,[factorKey]:base[factorKey]}):null;graph();update()});
}
function stop(){clearInterval(timer);timer=null;$('player').innerHTML=ico('play');$('player').setAttribute('aria-label','Play scenario')}
function toggle(limit=300){
 if(timer)return stop();
 
 if(s.minute>=300)s.minute=0;
 $('player').innerHTML=ico('pause');$('player').setAttribute('aria-label','Pause scenario');
 timer=setInterval(()=>{s.minute=Math.min(s.minute+1,limit);update();if(s.minute===limit)stop()},135);
}
function location(i,enter){
 stop();
 close();setNode(M.sites[i]);sync();if(enter)change('street');else update()
}
setup();setNode(M.sites[0]);modeUI();stop();sync();update();
// The opening shot uses the same depth history as a manually scrubbed frame.
// Stay at the last shot. Edits and reduced-motion preferences always take precedence.
$('caseMore').onclick=()=>{
 const extra=$('caseExtra');
 extra.hidden=!extra.hidden;
 $('caseMore').setAttribute('aria-expanded',String(!extra.hidden));
};
$('investigate').onclick=()=>{stop();viewer.halt?.();if(!window.investigatorOrigin||window.investigatorOrigin===window.location.origin){if($('network').hidden)$('links').click();$('network').scrollTop=0;$('connectAll').click()}else $('links').click()};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
for(const id of ['rain','tide','shift','drain','soak','seek','distance'])
 $(id).addEventListener('pointerdown',stop);
$('audio').innerHTML=ico('silent');
$('audio').onclick=()=>{
 let on=false;try{on=ambience.toggle()}catch{ $('audio').title='Audio unavailable';return }
 $('audio').title=on?'Mute ambient sound':'Enable ambient sound';$('audio').setAttribute('aria-label',$('audio').title);
 pressed($('audio'),on);$('audio').innerHTML=ico(on?'audio':'silent');
};
window.addEventListener('pagehide',e=>{if(!e.persisted)ambience.dispose()});
for(let [k] of factors)$(k).oninput=()=>{s.params[k]=Number($(k).value);active='';recompute(k)};
$('gate').onchange=e=>{s.params.gate=e.target.checked;active='';recompute('gate')};
$('seek').oninput=e=>{stop();s.minute=Number(e.target.value);update()};
$('gap').oninput=e=>{s.spread=+e.target.value;percent(e.target);update()};
$('distance').oninput=e=>{
 stop();const sel=streetCells();
 setNode(sel[+e.target.value].id);percent(e.target);update()
};
$('player').onclick=()=>toggle();
$('peak').onclick=()=>{stop();s.minute=frames.reduce((n,f,i)=>f.depth[s.node.id]>frames[n].depth[s.node.id]?i:n,0);update()};
$('motion').onclick=()=>{if(s.motion)stop();s.motion=!s.motion;s.forced=s.motion;sync();update()};
$('home').onclick=viewer.reset;$('plus').onclick=()=>viewer.zoom(1.35);$('minus').onclick=()=>viewer.zoom(.735);
$('pan').onclick=()=>pressed($('pan'),viewer.pan());
$('sample').onclick=()=>{stop();if(selectedKey==='readings')close();else {location(0,false);details('readings')}};
$('sources').onclick=()=>selectedKey==='notes'?close():details('notes');
$('close').onclick=close;
$('reset').onclick=()=>{s.params={...opening};active='';recompute()};
$('brand').onclick=()=>{stop();s=defaults();s.minute=144;factorKey=null;active='';frames=initialFrames;site=0;sync();graph();change(still?'district':'life')};
$('drawer').onclick=()=>{const a=lab.classList.toggle('adjusting');$('drawer').innerHTML=ico(a?'close':'adjust')+(a?'Done':'Factors');viewer.dirty()};
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 const {preset,site:idx,layer,pick:k}=b.dataset;
 if(preset){expandControls(true);s.params={...presets[preset]};active=preset;recompute()}
 if(idx!=null)location(+idx,false);
 if(layer!=null){s.flags[layer]=!s.flags[layer];sync();update()}
 if(k){if(k.startsWith('site'))location(+k.at(-1),true);else details(k)}
});
document.addEventListener('keydown',e=>{if(!document.querySelector('#field[open]')&&!document.body.classList.contains('away')&&e.key==='Escape'){if(viewer.halt?.())return;if(selectedKey)close();else if(lab.classList.contains('adjusting'))$('drawer').click();else change('district')}});

// Both official website actions and the local command bar go through the live scene.
import {edit,comparison,stations as ids} from './scenario.mjs';
if(window.localStations){
 const capture=()=>({minute:s.minute,mode:s.mode,zoom:viewer.position?.(),roam:viewer.snapshot?.(),cell:s.node.id,params:{...s.params}});
 const history=[];
 const project=p=>Object.keys(base).every(k=>p.params[k]===base[k])?baseline:solve({...M,...p.params});
 function describe(p,data){
  const i=M.sites.indexOf(p.cell),point=p.roam?.cell===p.cell?p.roam:M.nodes[p.cell];
  return {ok:true,kind:'Simulated scenario only. No measured street depths in this output.',time:fmt(p.minute),zone:'EDT',date:'2024-09-20',
    view:p.zoom!=null?band(p.zoom):p.mode,walker:p.roam?.cell===p.cell?{x:p.roam.x,y:p.roam.y,units:'local metres'}:null,rendering:still?'still fallback':viewer.pending?'2D model':'3D',site:i<0?null:ids[i],street:labels[M.nodes[p.cell].road],cell:p.cell+1,
    nearestInlet:nearestInlet(point.x,point.y,inlets),distanceFrom:point===p.roam?'walker':'cell centre',inletLimit:'Mapped points only. Drain capacity is district-wide. No verified connections.',
    depthCm:+(data[p.minute].depth[p.cell]*100).toFixed(1),settings:p.params,referenceSettings:{...base},
    referenceDepthCm:+(baseline[p.minute].depth[p.cell]*100).toFixed(1),
    comparison:'The street rows compare the fixed storm to the scenario. For the selected cell only, selectedChange.beforeCm uses the prior settings. Use selectedChange.referenceCm for the 65% storm, and deltaFromReferenceCm for the difference from that storm.',
    ...comparison(M.sites,names,baseline,data,p.minute),archives:{...window.localStations},canUndo:!!history.length};
 }
 function apply(p,data,extra={}){
  if(p.params.shift!==base.shift||p.params.soak!==base.soak)expandControls(true);
  stop();factorKey=null;without=null;frames=data;active=data===baseline?'both':'';
  s.params={...p.params};s.minute=p.minute;setNode(p.cell);sync();change(p.mode==='block'?'district':p.mode,p.mode==='block'?4:p.zoom);viewer.restore?.(p.roam,p.cell);
  const result={...describe(p,data),...extra};
  window.dispatchEvent(new CustomEvent('drop:scene',{detail:result}));
  return result
 }
 function run(args,commit,remember=true){
  const prior=capture(),resolved=normalizeExperiment(args||{},prior.params,base),plan=edit(resolved.args,prior,base,M.sites);
  if(!plan.ok)return plan;
  if(args.view!=null)delete plan.next.zoom;
  if(prior.cell!==plan.next.cell)plan.next.roam=null;
  const data=project(plan.next);
  const {cell,minute}=plan.next;
  const depths=cellDepth(project(prior)[minute].depth[cell]*100,baseline[minute].depth[cell]*100,data[minute].depth[cell]*100);
  const extra={assumptions:resolved.note,selectedChange:{
   cell:cell+1,time:fmt(minute),priorSettings:{...prior.params},
   ...depths,deltaFromPriorCm:+(depths.afterCm-depths.beforeCm).toFixed(1),
   onlyDrainChanged:prior.params.drain!==plan.next.params.drain&&Object.keys(base).every(k=>k==='drain'||plan.next.params[k]===prior.params[k]),
   matchesReferenceExceptDrain:Object.keys(base).every(k=>k==='drain'||plan.next.params[k]===base[k])
  }};
  if(!commit)return {...describe(plan.next,data),...extra,previewOnly:true};
  if(remember){history.push(prior);if(history.length>16)history.shift()}
  return apply(plan.next,data,extra)
 }
 window.dropScene=Object.freeze({
  read(){const p=capture();return describe(p,queue?project(p):frames)},
  compare:args=>run(args,false),set:args=>run(args,true),save:capture,
  resume(p){
   if(!p?.params)return run(p,true,false);
   const plan=edit({...p.params,time:fmt(p.minute),view:p.mode,cell:p.cell+1},capture(),base,M.sites);
   if(!plan.ok||!Number.isInteger(p.minute)||p.minute<0||p.minute>300||!(p.zoom>=0&&p.zoom<=5&&Number.isFinite(p.zoom)))return {ok:false};
   if(p.roam&&['cell','x','y','dogX','dogY','face','bearing','screenX','distance','yaw','pitch'].every(k=>Number.isFinite(p.roam[k])&&Math.abs(p.roam[k])<1e6))plan.next.roam=p.roam;
   plan.next.zoom=p.zoom;return apply(plan.next,project(plan.next))
  },
  undo(){if(!history.length)return {ok:false,reason:'There is no assistant or command change to undo.'};
   const p=history.pop();return apply(p,project(p))},
  showFinding:(element,pairs)=>renderFinding(element,pairs,(pair,station)=>locateSample(pair,station,'answer')),
  pause(){stop();viewer.halt?.();window.atlas?.pause();network.hide();close()},
  challenge:network.challenge,receive:network.receive,remove:key=>window.atlas.city==='ny'?network.remove(key):window.atlas.remove(key),archives:network.snapshot,readArchive:network.readArchive,connectAll:network.connectAll
 });
}
mountAtlas(()=>{stop();viewer.halt?.();network.hide();close()},()=>({
 index:s.node.id,minute:s.minute,options:{...M,...s.params},clock:fmt
}));

mountPlayground();
