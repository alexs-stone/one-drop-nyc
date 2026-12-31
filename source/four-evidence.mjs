import {unsafeClaim} from './claim-guard.mjs';
// A valid read must follow that archive's grant, even when other calls overlap.
export function complete(sources, events){
 if(!Array.isArray(sources)||!sources.length||!Array.isArray(events))return false;
 const state=new Map(),steps=['allow','fetch','read','return'];
 for(const id of sources){
  if(typeof id!=='string'||!id.trim()||state.has(id))return false;
  state.set(id,0);
 }
 for(const event of events){
  if(!Array.isArray(event)||event.length!==2)return false;
  const [id,phase]=event,n=state.get(id);
  if(n===undefined||n===steps.length||steps[n]!==phase)return false;
  state.set(id,n+1)
 }
 return [...state.values()].every(n=>n===steps.length)
}

const clean=s=>String(s).normalize('NFKC').replace(/[\s*_]/g,'');
export function checkAnswer(answer){
 const s=clean(answer);
 return {
  street:/56\.01(?:0+)?(?:cm|厘米|公分)/i.test(s)&&/10:28:44/.test(s),
  bay:/1\.57(?:886|89|9)|1\.58/.test(s)&&/NAVD88/i.test(s)&&/10:30/.test(s),
  interval:/(?:6|六)-?(?:min|分钟)/i.test(s),
  rain:/JFK|肯尼迪/i.test(s)&&/微量|痕量|微降水|trace/i.test(s),
  inlets:/(?:10|十)(?:mapped|stormwater|catchbasin|个|处|座|只|条|雨水|进水|排水|口|处进水|inlet)/i.test(s),
  gap:gapPattern.test(s),
  limitation:limitation(s) && !unsafeClaim(answer),
  noContradiction:!unsafeClaim(answer)
 }
}
// A wording check for a short answer, not a semantic verification of causality.
const gapPattern=/(?<!\d)(?:76秒|1分(?:钟)?16秒|76s|1min(?:ute)?16s)/i;
function limitation(s){
 const denial=/(?:cannot|can't|can’t|doesnot|doesn['’]t|donot|didnot|insufficientto|unableto|wouldnot|willnot|notableto|notpossibleto)(?:alone|byitself|initself|directly|definitively|independently|reliably|conclusively|onitsown)?(?:prove|establish|confirm|infer|attribute|demonstrate|show|determine|identify|verify|indicate|pinpoint|conclude)|(?:noproof|noevidence|notproof|notestablished|unproven|doesnotimply|doesnotmean)/i;
 const chinese=/(?:不能|无法|不可|不足以|不等于|不代表|未能|并非|并不|不支持|无从|没有证据|不构成|不能够)(?:据此|直接|单独|由此|仅凭此|充分)?(?:说明|表明|证明|认定|确定|确认|断定|判断|推断|推导|导致|归因|因果|倒灌|回流|堵塞)/;
 const subject=/caus|backflow|block|route|flow|pipe|travel|drain|tide|timing|clog|因果|原因|倒灌|回流|堵塞|管道|水流|路径|流向/i;
 return s.split(/[.!?。！？;；]/).some(clause=>subject.test(clause)&&(denial.test(clause)||chinese.test(clause)));
}
export function lacksBayFacts(answer){
 const s=clean(answer);
 return !gapPattern.test(s)&&!/(?:1\.57(?:886|89|9)|1\.58|10:30)/i.test(s);
}
