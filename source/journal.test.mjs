import test from 'node:test';
import assert from 'node:assert/strict';
import {journal} from '../agent/journal.mjs';
import {TraceBus} from '../agent/vendor/runtime/trace.js';

test('late error and end events cannot clear or collapse a later investigation',t=>{
 const origin='https://water.example',trace=new TraceBus();
 const node=()=>Object.assign(new EventTarget(),{
  dataset:{},children:[],setAttribute(){},
  append(...children){this.children.push(...children)},
  replaceChildren(...children){this.children=children}
 });
 let panel;
 const globals={
  document:{getElementById:()=>node(),createElement:node,querySelector:()=>({before(el){panel=el}})},
  window:{archiveSources:[],localStations:{bay:origin}},
  MutationObserver:class {observe(){}}
 };
 for(const [key,value] of Object.entries(globals)){
  const previous=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{configurable:true,value});
  t.after(()=>previous?Object.defineProperty(globalThis,key,previous):delete globalThis[key]);
 }
 const log=journal({trace,consent:new Map([['water.example','always']])},[['bay',origin]]);
 const remote=parent=>trace.start('tool',{tool:'water',toolKind:'remote network',parent});
 const first=trace.start('run'),agent=trace.start('agent',{parent:first}),stale=remote(agent);
 const next=trace.start('run'),current=trace.start('agent',{parent:next});
 remote(agent);
 assert.equal(log.canRead('bay'),false);
 const tool=remote(current);
 assert(log.canRead('bay'));
 trace.fail(stale,'late error');
 trace.end(first);
 assert(log.canRead('bay'));
 assert(panel.open);
 trace.fail(tool,'current error');
 assert(!log.canRead('bay'));
 trace.end(next);
 assert(!panel.open);
});
