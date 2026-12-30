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
  gap:/(?:76秒|1分(?:钟)?16秒|76s)/i.test(s),
  limitation:/cannot|doesnot|donot|insufficient|noproof|notprove|不能|无法|不可|不足|不等于|不代表|不能够|不能说明|证据有限|未能|并非|并不|不能证明|不支持|无从|没有证据|不能据此|不构成/i.test(s)
 }
}
export function lacksBayFacts(answer){
 return !/(1\.57886|1\.58(?!\d)|10:30|76秒|1分(?:钟)?16秒|76s|1min16s)/i.test(clean(answer))
}
