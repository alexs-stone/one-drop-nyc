// Only the current, accepted archive receipts belong here. No scene defaults.
const seconds=t=>t.split(':').reduce((n,k)=>60*n+Number(k),0);
const valid=/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;
const pad=n=>String(n).padStart(2,'0');
const zoneOffsets={EDT:0,ET:0,EST:1,UTC:-4,GMT:-4,PDT:3,PT:3,PST:4,CDT:1,CST:2,MDT:2,MST:3};
function clock(q,m){
 const [,hour,min,sec,half]=m;
 const ampm=half?.toLowerCase().replaceAll('.','')||(/下午|傍晚|晚上/.test(q)?'pm':/上午|凌晨/.test(q)?'am':'');
 let h=Number(hour);
 if(ampm){
  if(!h||h>12)return null;
  h=h%12+(ampm==='pm'?12:0);
 }
 const zone=q.match(/\b(EDT|ET|EST|UTC|GMT|PDT|PT|PST|CDT|CST|MDT|MST|CEST|CET|AEST|AEDT|EEST|EET|WEST|NZDT|NZST|AKDT|AKST|BST|HKT|IST|JST|KST|Pacific(?: standard| daylight)? time|Eastern(?: standard| daylight)? time)\b/i)?.[1]?.toUpperCase();
 if(/(?:UTC|GMT)\s*[+−-]|北京时间|香港时间|\b(?:London|Tokyo|Beijing|local to|Sydney)\b/i.test(q))return null;
 const offset=zone?.startsWith('PACIFIC')?(zone.includes('STANDARD')?4:3):zone?.startsWith('EASTERN')?(zone.includes('STANDARD')?1:0):zoneOffsets[zone||'EDT'];
 if(!Number.isFinite(offset))return null;
 h+=offset;
 const target=pad(h)+':'+min+(sec?':'+sec:'');
 return {target,t:h*3600+Number(min)*60+Number(sec||0)};
}

function direction(q){
 if(/at or before|on or before|no later than|\bby\s+\d|as of|截至|不晚于|及之前|含.*之前/i.test(q))return 'through';
 if(/at or after|on or after|no earlier than|不早于|及之后/i.test(q))return 'from';
 if(/\bbefore\b|prior to|earlier than|之前|以前|此前|早于|\d前/i.test(q))return 'before';
 if(/\bafter\b|later than|之后|以后|晚于|\d后/i.test(q))return 'after';
 return 'nearest';
}
function otherStreet(q){
 // A named street needs its own observation. Avoid treating "last street
 // reading" or "the street" as an address.
 const addresses=q.matchAll(/\b([a-z]+)\s+(street|avenue|road|drive|boulevard|ave|blvd|rd)\b/gi);
 for(const [,word,street] of addresses){
  if(/^(?:the|a|this|that|on|at|for|in|was|is|any|first|last|recorded|actual|measured|observed|nearest|closest|earliest|latest|previous|next|what|which|and|or|both|of|only|sampled|local|my|our|same|new|show|compare|find|check|get|ask|give|me|see|read|records|from|to|before|after|edt|utc|am|pm|floodnet|exact|each|every|verified|historical|available|requested|other)$/i.test(word))continue;
  if(/^[A-Z]/.test(word)||street.toLowerCase()!=='street'||/\b(?:on|at|for|in)\s+[a-z]+\s+street\b/i.test(q)||/^(?:main|elm|oak|wall|broad|high|canal|church)$/i.test(word))return true;
 }
 return false;
}
function reading(records,q,zh,m,context=q){
 const unsupported=zh?'这份纽约档案仅支持 2024 年 9 月 20 日 08:30–13:30 EDT。请核对日期及时间。':'Only 20 Sep 2024, 08:30–13:30 EDT is covered. Check the date, time and zone.';
 const rest=context.replace(/(?:2024[-/年])?0?9[-/月]20|20\s+sep(?:t(?:ember)?)?\b|sep(?:t(?:ember)?)?\s+20\b/ig,'');
 if(/(?<!\d)(?!2024)\d{4}(?!\d)|\d{1,2}[-/月]\d{1,2}|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d|\d+\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(rest))return unsupported;
 const parsed=clock(q,m);
 if(!parsed||parsed.t<30600||parsed.t>48600)return unsupported;
 const {t,target}=parsed,dir=direction(q);
 const elsewhere=otherStreet(q)||/\b(?:beach\s+)?(?!84(?:th)?\b)\d{1,3}(?:st|nd|rd|th)\s*(?:street|st\b)|\bbeach\s+(?!84\b|84th\b)\d{1,3}(?:st|nd|rd|th)?\b|\bchannel (?:dr|drive)\b|\brockaway (?:freeway|fwy)\b|(?<!\d)(?!84)\d{1,3}\s*街/i.test(q);
 const ids=[];
 if(elsewhere||/street|floodnet|beach 84|city records|街|路面|水深/i.test(q))ids.push('street');
 if(/bay|inwood|USGS|water archive|海湾|湾站|潮位/i.test(q))ids.push('bay');
 if(!ids.length)ids.push(...['street','bay'].filter(id=>records[id]));
 if(!ids.length)return zh?'本轮没有可核实的测站采样。':'No time series was returned this turn.';
 const lines=ids.map(id=>{
  if(elsewhere&&id==='street')return zh?'所问街道没有实测数据。这份档案只覆盖 Beach 84th Street。':'No street sensor record for that location in this archive. Only Beach 84th Street is covered.';
  const label=id==='street'?'City Records · Beach 84th':'Water · Inwood';
  const p=records[id]?.points;
  if(!Array.isArray(p)||!p.length||!p.every(row=>Array.isArray(row)&&valid.test(row[0])&&Number.isFinite(row[1])))
   return label+(zh?' · 本轮无记录':' · unavailable this turn');
  const eligible=p.filter(([at])=>{
   const d=seconds(at)-t;
   return {before:d<0,through:d<=0,after:d>0,from:d>=0,nearest:true}[dir];
  });
  if(!eligible.length)return label+(zh?' · 所选方向没有采样':' · no sample on the requested side of that time');
  const gap=r=>Math.abs(seconds(r[0])-t);
  const r=eligible.reduce((a,b)=>gap(a)<gap(b)||gap(a)===gap(b)&&a[0]<b[0]?a:b);
  const value=id==='street'?r[1].toFixed(2)+' cm':r[1]+' m NAVD88';
  const side=seconds(r[0])<t;
  const kind=dir==='nearest'?(zh?'最近采样':'nearest sample'):side?(zh?'此前最后一条':'last earlier sample'):(zh?'之后第一条':'first later sample');
  const match=gap(r)?kind+(zh?'，相差 '+gap(r)+' 秒':', '+gap(r)+' seconds away'):(zh?'精确采样':'exact sample');
  return label+' · '+r[0]+' EDT · '+value+' ('+match+')';
 });
 return '20 Sep 2024 · '+target+' EDT\n'+lines.join('\n');
}
export function intentAnswer({records},question){
 const q=question.normalize('NFKC'),zh=/[\u4e00-\u9fff]/.test(q);
 if(!records||/\b(?:model|simulation|simulated|scenario|peak|maximum|caus\w*|why|blockage|blocked|clogged|undo|forecast|predict\w*|tomorrow|yesterday|today|live|now)\b|模拟|模型|峰|因果|为什么|堵塞|明天|预测|实时|今天/i.test(q))return '';
 const idsWanted=/(?:inlets?|drains?|catch basins?|排水口|雨水口)/i.test(q)&&/\b(?:ids?|identifiers?|numbers?|codes?)\b|编号|标识/i.test(q);
 const parts=[];
 const times=[...q.matchAll(/(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?(?![\d:])(?:\s*([ap]\.?m\.?)(?![a-z]))?/gi)];
 if(times.length&&/nearest|closest|before|after|as of|\bby\b|(?:record|read|sample|depth|level|elevation|measur)\w*.*\bat\b|最近|最接近|读数|实测|记录|采样|水深|水位|潮位/i.test(q)&&!(/\brain(?:fall)?\b|JFK|降雨|雨量/i.test(q))){
  if(times.length===1)parts.push(reading(records,q,zh,times[0]));
  else{
   const clauses=q.split(/\band\b|[，,;；？?]|和|以及|及/i).filter(c=>/\d:\d\d/.test(c));
   const ambiguous=clauses.length!==times.length||times.length>4||
    /\b(?:UTC|GMT|EST|PDT|PST|CDT|CST|MDT|MST|BST|CEST|CET|ET|PT|HKT|IST|JST|KST|Pacific|Eastern)\b|时间|上午|下午|晚上|\d\s*[ap]\.?m/i.test(q.replace(/\bEDT\b/gi,''));
   if(ambiguous)parts.push(zh?'请将各个时间和测站分开提问，使用 EDT。':'Ask about each time and station separately in EDT.');
   else clauses.forEach((c,i)=>parts.push(reading(records,c,zh,times[i],q)));
  }
 }
 if(idsWanted){
  const ids=records.drain?.ids;
  if(!Array.isArray(ids)||!ids.length||ids.some(id=>typeof id!=='string'||!/^CB\d{6}$/.test(id))||new Set(ids).size!==ids.length)
   parts.push(zh?'本轮没有可核实的排水口编号。':'No verified inlet IDs are available this turn.');
  else parts.push('Infrastructure · '+(zh?ids.length+' 个登记排水口，事发时状态未知。':ids.length+' mapped inlets · condition during the flood unknown.')+'\n'+ids.join(', '));
 }
 return parts.length?[(zh?'本轮档案核对':'App check · current receipts only'),...parts].join('\n'):'';
}
