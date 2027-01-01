import test from 'node:test';
import assert from 'node:assert/strict';
import {cellReport,cellReports} from './cell-report.mjs';
import {cellDepth} from './cell-depth.mjs';

function model(before=0,ref=44.2,after=44.4,drain=30){
 const point={cell:82,time:'10:54'};
 return {ok:true,...point,settings:{drain},selectedChange:{...point,...cellDepth(before,ref,after),matchesReferenceExceptDrain:true}};
}
test('same-minute storm difference is independent of previous weather',()=>{
 assert.match(cellReport(model()),/Cell 82 · 10:54 EDT\nPrevious settings 0.0 cm .*65% drainage 44.2 cm .*30% drainage 44.4 cm \(\+0.2 cm vs storm baseline\)/);
 assert.match(cellReport(model(13,21,20.8,125),true),/原设置 13.0 cm .*125%.*相对暴雨基准 -0.2 cm/);
 const r=model(1,2,2);r.selectedChange.matchesReferenceExceptDrain=false;
 assert.match(cellReport(r),/new scenario 2.0 cm \(0.0 cm vs storm baseline\)/);
});
test('never report mismatched cells, times, missing or inconsistent model data',()=>{
 const r=model();
 for(const override of [{ok:false},{cell:83},{time:'10:55'},{settings:null},{selectedChange:null},
  {selectedChange:{...r.selectedChange,afterCm:NaN}},{selectedChange:{...r.selectedChange,deltaFromReferenceCm:44.4}}]){
  assert.equal(cellReport({...r,...override}),'');
 }
});
test('turn-scoped reporting keeps history aligned and drops undo, stale, invalid and cancelled turns',async()=>{
 const {bind,record}=cellReports();
 let current=true,actions=['set'];
 const engine={history:[],async runTurn(){
  for(const action of actions)record(action,{},action==='undo'?{ok:true}:action==='invalid'?{ok:false}:model());
  this.history.push({role:'assistant',content:'Result'});
  return {text:'Result',presentation:{},privateData:'unused'};
 }};
 bind(engine,()=>current);
 const result=await engine.runTurn('Compare this cell');
 assert.match(result.text,/\+0.2 cm vs storm/);
 assert.equal(result.text,engine.history.at(-1).content);
 assert.equal(result.presentation,null);
 assert.equal(result.privateData,null);
 assert.equal((await engine.runTurn('Switch to street view')).text,'Result');
 for(actions of [[],['read'],['set','undo'],['set','invalid']])assert.equal((await engine.runTurn('Compare this cell')).text,'Result');
 actions=['compare','read'];current=false;
 assert.equal((await engine.runTurn('Compare this cell')).text,'Result');
 current=true;
 assert.equal((await engine.runTurn('Compare this cell',{signal:AbortSignal.abort()})).text,'Result');
 assert.match((await engine.runTurn('比较这个网格')).text,/相对暴雨基准 \+0.2 cm/);
});
test('overlapping runs cannot attribute each other’s scene changes',async()=>{
 const {bind,record}=cellReports();
 const engine={history:[],async runTurn(){await Promise.resolve();record('set',{cell:82},model());return {text:'Result'}}};
 bind(engine,()=>true);
 const results=await Promise.all([engine.runTurn('Cell 82'),engine.runTurn('Cell 83')]);
 assert.deepEqual(results.map(r=>r.text),['Result','Result']);
});
