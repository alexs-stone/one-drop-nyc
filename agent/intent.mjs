// Resolve these questions against the relevant row, not against any value in
// the source. The caller supplies only receipts accepted in the current turn.
const seconds=t=>t.split(':').reduce((n,k)=>60*n+Number(k),0);
const valid=/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;
export function intentAnswer({records},question){
 const q=question.normalize('NFKC'),zh=/[\u4e00-\u9fff]/.test(q);
 if(!records||/2023|\b(?:model|simulation|simulated|scenario|peak|maximum|caus\w*|why|blockage|blocked|clogged|undo|forecast|predict\w*|tomorrow|yesterday|today|live|now|UTC|GMT|EST)\b|模拟|模型|峰|因果|为什么|堵塞|明天|预测|实时|今天/i.test(q))return '';
 if(/(?:\b(?:jan|feb|mar|apr|may|jun|jul|aug|oct|nov|dec)[a-z]*\s+\d|(?:20\d\d[-/年])?\d{1,2}[-/月]\d{1,2}|\bsep(?:t(?:ember)?)?\s+\d|\d+\s+sep)/i.test(q.replace(/(?:2024[-/年])?0?9[-/月]20|20\s+sep(?:t(?:ember)?)?|sep(?:t(?:ember)?)?\s+20/ig,'')))return '';
 const date=q.match(/\b20\d\d\b/g);
 if(date?.some(x=>x!=='2024')||/\b20\d\d[-/]\d/.test(q)&&!q.includes('2024-09-20'))return '';
 const check=zh?'本轮档案核对':'App check · current receipts only';
 if(/(?:inlets?|drains?|catch basins?|排水口|雨水口)/i.test(q)&&/\b(?:ids?|identifiers?|numbers?|codes?)\b|编号|标识/i.test(q)){
  const ids=records.drain?.ids;
  if(!Array.isArray(ids)||!ids.length||ids.some(id=>typeof id!=='string'||!/^CB\d{6}$/.test(id))||new Set(ids).size!==ids.length)
   return zh?'本轮没有可核实的排水口编号。':'No verified inlet IDs are available this turn.';
  return check+'\nInfrastructure · '+(zh?ids.length+' 个登记排水口，事发时状态未知。':ids.length+' mapped inlets · condition during the flood unknown.')+'\n'+ids.join(', ');
 }
 const times=q.match(/(?<!\d)(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?![\d:])/g);
 if(times?.length!==1||!/nearest|closest|(?:record|read|sample|depth|level|elevation|measur)\w*.*\bat\b|最近|最接近|读数|实测|记录|采样|水深|水位/i.test(q))return '';
 if(/\brain(?:fall)?\b|JFK|降雨|雨量/i.test(q))return '';
 const target=times[0],t=seconds(target.length===5?target+':00':target);
 if(t<30600||t>48600)return zh?'所选时间不在纽约档案窗口内。':'That time is outside the Queens observation window.';
 const ids=[];
 if(/street|floodnet|beach 84|city records|街|路面|水深/i.test(q))ids.push('street');
 if(/bay|inwood|USGS|water archive|海湾|湾站|潮位/i.test(q))ids.push('bay');
 if(!ids.length)ids.push(...['street','bay'].filter(id=>records[id]));
 if(!ids.length)return zh?'本轮没有可核实的测站采样。':'No time series was returned this turn.';
 const lines=ids.map(id=>{
  const label=id==='street'?'City Records · Beach 84th':'Water · Inwood';
  const p=records[id]?.points;
  if(!Array.isArray(p)||!p.length||!p.every(row=>Array.isArray(row)&&valid.test(row[0])&&Number.isFinite(row[1])))
   return label+(zh?' · 本轮无记录':' · unavailable this turn');
  const gap=r=>Math.abs(seconds(r[0])-t);
  const r=p.reduce((a,b)=>gap(a)<gap(b)||gap(a)===gap(b)&&a[0]<b[0]?a:b);
  const value=id==='street'?r[1].toFixed(2)+' cm':r[1]+' m NAVD88';
  const match=gap(r)?(zh?'最近采样，相差 '+gap(r)+' 秒':'nearest sample, '+gap(r)+' seconds away'):(zh?'精确采样':'exact sample');
  return label+' · '+r[0]+' EDT · '+value+' ('+match+')';
 });
 return check+'\n20 Sep 2024 · '+target+' EDT\n'+lines.join('\n');
}
