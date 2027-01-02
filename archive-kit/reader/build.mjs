// Public snapshots are generated from the same inputs as the teaching model.
// This module never reads a browser session, chat, grant, or user-provided URL.
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {solve} from '../../source/hydro.mjs';
import {peakPairs} from '../../agent/peak-pairs.mjs';
import {sensitivity,sensitivityLimit} from '../../agent/sensitivity.mjs';
import {referenceStorm} from '../../source/storm.mjs';
const read=path=>JSON.parse(readFileSync(new URL('../../'+path,import.meta.url)));
export function publishReader(out){
 const folder=out+'open/v1/';
 mkdirSync(folder+'drainage',{recursive:true});
 const files={};
 const put=(p,x)=>{
  files[p+'.json']=x;
  writeFileSync(folder+p+'.json',JSON.stringify(x)+'\n');
 };
 const records=Object.fromEntries(['street','bay','rain','drain'].map(k=>{
  const {name,by,place,unit,detail,url,comparisonURL,payload}=read('agent/data/'+k+'.json');
  return [k,{name,by,place,unit,detail,url,comparisonURL,...payload}];
 }));
 const {street,bay}=records;
 const scope={case:'queens',day:'2024-09-20',zone:'EDT',kind:'Public historical snapshot. No access to user sessions or live data.'};
 const tools={
  get_flood_evidence:{path:'evidence.json',returns:'Four historical sources. Comparison fields describe 29 Sep 2023 only.'},
  compare_peak_times:{path:'peaks.json',returns:'Two sampled pairs. deltaSeconds = street minus bay. A negative value means street first.'},
  test_sample_sensitivity:{path:'omissions.json',returns:'All 103 single-sample omissions for 2024. Select by station and time. Earliest maximum wins ties.'},
  compare_drainage_scenario:{path:'drainage/{drain}.json',returns:'Storm model only. Drain is 0–150 in steps of 5. Read depthCm[cell-1][minute since 08:30 EDT] and subtract the same cell and minute from drainage/65.json. Cells 1–94, through 13:30.'}
 };
 put('tools',{version:1,...scope,method:'GET',credentials:'omit',snapshot:'snapshot.json',tools,limit:sensitivityLimit});
 put('evidence',{...scope,records});
 put('peaks',{...scope,pairs:peakPairs(street,bay),limit:sensitivityLimit});
 const trials=[];
 for(const station of ['street','bay'])for(const [time] of records[station].points){
  const {omitted,trial,ties}=sensitivity(street,bay,{station,time});
  trials.push({omitted,trial,ties});
 }
 put('omissions',{...scope,...sensitivity(street,bay),trials,limit:sensitivityLimit});
 const mesh=read('source/mesh.json');
 for(let drain=0;drain<=150;drain+=5){
  const settings={...referenceStorm,drain},series=solve({...mesh,...settings});
  const depthCm=mesh.nodes.map((_,cell)=>series.map(f=>+((f.depth[cell])*100).toFixed(1)));
  put('drainage/'+drain,{kind:'Uncalibrated Queens model only. No safety or blockage inference.',settings,firstMinute:'08:30 EDT',depthCm});
 }
 // Render the same tables once, so offline consumers cannot mix revisions.
 writeFileSync(folder+'snapshot.json',JSON.stringify({version:1,files})+'\n');
}
