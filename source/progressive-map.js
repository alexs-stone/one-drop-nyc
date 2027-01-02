// Website-only view adapters. A delayed or failed renderer never owns the
// model. Sliders, archive reads and actions all write the normal live state.
import {planMap} from './plan-map.js';
import {anchor,band,retarget,sceneMode} from './travel.mjs';
import M from './mesh.json';
import D from './district.json';
import {transects,roads,lots} from './wts.mjs';
import {configs} from './basin.mjs';

const root=document.documentElement;
let renderers,loading,retries=0;
const subscribers=new Set();
function loadGraphics(){
 if(loading)return;
 const retry=root.dataset.graphics==='failed';
 root.dataset.graphics='loading';
 // A rejected import can remain in the browser module map. A user retry
 // requests the same build artifact, preserving the shared model instance.
 const task=retry?import(document.getElementById('sceneScript').dataset.graphics+'?retry='+(++retries)):import('./renderers.js');
 loading=task.then(module=>{
  renderers=module;
  for(const attach of subscribers)attach();
  subscribers.clear();
 },()=>{
  root.dataset.graphics='failed';
 }).finally(()=>{loading=null});
}
const failedViews=new Set();
function hydrate(plan,attach){
 function connect(){
  try{
   attach(renderers);
   failedViews.delete(plan);
   plan.remove();
  }catch(error){
   // A graphics context can fail on one canvas only. Keep its model usable
   // and let the other city finish mounting without importing anything twice.
   failedViews.add(plan);
   plan.retry(connect);
   console.warn('3D view unavailable',error.name);
  }
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   root.dataset.graphics=failedViews.size?'partial':document.querySelector('.lab.still')?'fallback':'ready';
  }));
 }
 if(renderers){connect();return}
 subscribers.add(connect);
 if(!loading&&root.dataset.graphics!=='failed')loadGraphics();
}

function map(id,data,select){
 const target=document.getElementById(id);
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 canvas.className='planMap';
 canvas.setAttribute('aria-label','Model depth by cell. Select a point or use the cell controls.');
 const caption=document.createElement('div');
 caption.className='planCaption';
 caption.innerHTML='<span>2D model · Select a point</span><small>Loading 3D…</small><button>Retry 3D</button>';
 caption.querySelector('button').onclick=loadGraphics;
 target.after(canvas,caption);
 let hit,job=0;
 function draw(){
  job=0;
  const w=canvas.clientWidth,h=canvas.clientHeight,model=data();
  if(!model||!w||!h||!ctx)return;
  const dpr=Math.min(devicePixelRatio,2);
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  ctx.scale(dpr,dpr);
  hit=planMap(ctx,w,h,model);
 }
 function invalidate(){if(!job)job=requestAnimationFrame(draw)}
 const observer=new ResizeObserver(invalidate);
 observer.observe(canvas);
 canvas.onclick=e=>{
  const i=hit?.(e.offsetX,e.offsetY);
  if(i!=null)select(i);
 };
 return {invalidate,retry(connect){
  caption.classList.add('unavailable');
  caption.querySelector('button').onclick=connect;
 },remove(){
  observer.disconnect();cancelAnimationFrame(job);canvas.remove();caption.remove();
 }};
}

export function start(options){
 let active,state,position=anchor('life'),panning=false;
 const buildings=D.lots.flatMap(b=>b.geo.flat());
 const roads=M.edges.map(edge=>edge.slice(0,2).map(i=>[M.nodes[i].x,M.nodes[i].y]));
 const water=D.water.flat(),pavement=D.roads.flat(2);
 const plan=map('map',()=>state&&({roads,buildings,water,pavement,trees:D.trees,nodes:M.nodes,sites:M.sites,selected:state.node.id,depths:state.f.depth}),
  i=>options.pick(null,i));
 const adapter={
  get pending(){return !active},
  update(s){state=s;if(active)active.update(s);else plan.invalidate()},
  reset(){if(active)active.reset();else position=anchor(band(position))},
  zoom(f){if(active)active.zoom(f);else{position=retarget(position,position,f);options.arrive(sceneMode(position),band(position))}},
  pan(){if(active)return active.pan();panning=!panning;return panning},
  seek(mode,z=anchor(mode)){position=z;if(active)active.seek(mode,z)},
  position(){return active?.position?.()??position},
  dirty(){if(active)active.dirty();else plan.invalidate()},
  halt(){return active?.halt?.()},
  snapshot(){return active?.snapshot?.()},
  restore(...args){active?.restore?.(...args)}
 };
 hydrate(plan,({start})=>{
  const viewer=start(options);
  if(state){
   viewer.update(state);
   if(!viewer.still)viewer.seek(state.mode,position);
   if(panning)viewer.pan();
  }
  active=viewer;
  if(active.still)options.arrive('district','district');
 });
 return adapter;
}

export function caseView(box,changed){
 let active,state;
 const buildings=lots.flatMap(l=>l[3]),lines=roads.map(r=>r[2]);
 const plan=map('caseMap',()=>state&&({roads:lines,buildings,nodes:transects,sites:configs.hk.sites,
  selected:state.cell,depths:state.frames[state.minute].depth}),i=>{adapter.focus(i);changed('cell')});
 const adapter={
  get pending(){return !active},
  get flat(){return active?.flat??false},
  show(s){state=s;if(active)active.show(s);else plan.invalidate()},
  stop(){active?.stop()},
  invalidate(){if(active)active.invalidate();else plan.invalidate()},
  focus(id){
   if(active)return active.focus(id);
   if(state){state.cell=id;state.pan={x:0,y:0};plan.invalidate()}
  },
  zoom(f){if(active)active.zoom(f);else if(state){state.goal=retarget(state.z,state.goal,f);changed('view')}},
  pan(){return active?.pan()??false}
 };
 hydrate(plan,({caseView})=>{
  const viewer=caseView(box,changed);
  if(viewer.flat){
   document.getElementById('caseMap').setAttribute('aria-label','Illustrative 2D street map and layer indicators');
   for(const id of ['casePan','caseMotion'])document.getElementById(id).hidden=true;
  }
  if(state)viewer.show(state);
  active=viewer;
  if(state)changed('view');
 });
 return adapter;
}
