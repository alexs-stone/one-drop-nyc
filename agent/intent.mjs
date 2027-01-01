import {peakPairs} from './peak-pairs.mjs';

// Canonicalize just the clock. In particular "10 am" and "10:00 am"
// must take exactly the same path, including conversion to local time.
function normalize(question){
 return String(question).normalize('NFKC')
  .replace(/(\d{1,2})[点时](?:(\d{1,2})分?)?/g,(_,h,m)=>h+':'+pad(m||0))
  .replace(/(?<![\d:])(\d{1,2})(?=\s*[ap]\.?m\.?(?![a-z]))/gi,'$1:00')
  .replace(/\b(\d{1,2})\s*o['’]clock\b/gi,'$1:00')
  .replace(/\b(?:12\s+)?noon\b|中午(?!\s*\d)/gi,'12:00');
}
const dayPart=/\b(?:morning|afternoon|evening|overnight|midnight)\b|早晨|傍晚|下午|上午|凌晨|晚上/i;
const clarify=zh=>zh?'请确认站点、时间范围和统计方式，暂时无法完整核对这些条件。':'Please clarify the station, time window and statistic. I cannot verify all of these constraints.';
const wrongPlace=/\b(?:Brooklyn|Bronx|Manhattan|Staten Island|New Jersey)\b|布鲁克林|曼哈顿|布朗克斯/i;
const yearSummary=zh=>zh?'2023 年 9 月 29 日只有峰值摘要，无法核对逐点读数。':'Only peak summaries are available for 29 Sep 2023. No individual readings can be verified for that date.';
function validSeries(p){
 return Array.isArray(p)&&p.length>0&&p.every(row=>Array.isArray(row)&&typeof row[0]==='string'&&valid.test(row[0])&&Number.isFinite(row[1]));
}
const asksSeconds=q=>/\b(?:how many seconds|seconds apart|difference in seconds)\b|相差多少秒|间隔多少秒/i.test(q);
function specialStat(q){
 if(asksSeconds(q))return null;
 if(/inlet count|how many (?:mapped )?(?:inlets?|drains?|in the inventory)|排水口数量/i.test(q))return null;
 const count=/\b(?:how many|count|number of (?:street |bay )?(?:readings|samples|observations))\b|多少条|几条|几次|多少次|计数/i.test(q);
 const second=/\b(?:second|2nd)[ -]+(?:highest|largest|greatest)\b|第二高|次高/i.test(q);
 if(/\b(?:median|percentile|standard deviation|second[ -]+lowest|(?:third|fourth|fifth|\d+(?:th|rd|nd|st))[ -]+(?:highest|lowest|largest|smallest))\b|中位数|标准差|第三高/i.test(q)&&!second)return {unsupported:true};
 if(second)return count?{unsupported:true}:{second:true};
 if(!count)return null;
 if(!/(?:readings?|observations?|samples?|depth|height|levels?|street|bay|记录|水深|水位|采样|街道|读数)/i.test(q))return null;
 const terms=[...q.matchAll(/(?:exceed(?:s|ed|ing)?|above|greater than|over|more than|超过|高于|大于|>)\s*(\d+(?:\.\d+)?)\s*(cm|centimet(?:er|re)s?|厘米|m|met(?:er|re)s?|米)(?![a-z])/gi)];
 if(terms.length!==1||/at least|no more|not (?:exceed|above|over)|(?:不|未)(?:超过|高于|大于)|below|less than|低于|小于/i.test(q))return {unsupported:true};
 const [,raw,unit]=terms[0];
 return {threshold:Number(raw),unit:/^c|厘米/i.test(unit)?'cm':'m'};
}
function specialResult(id,rows,stat,zh){
 if(stat.second){
  const n=[...new Set(rows.map(x=>x[1]))].sort((a,b)=>b-a)[1];
  if(n===undefined)return zh?'没有第二个不同的读数。':'No second distinct value in this interval.';
  return (zh?'第二高':'Second highest distinct value')+' · '+value(id,n)+' · '+rows.filter(x=>x[1]===n).map(x=>x[0]).join(', ')+' EDT';
 }
 if(stat.unit!==(id==='street'?'cm':'m')||!Number.isFinite(stat.threshold))return clarify(zh);
 const n=rows.filter(x=>x[1]>stat.threshold).length;
 return n+(zh?' 条读数超过 ':' samples above ')+stat.threshold+' '+stat.unit;
}
function boundaryLabel(dir,zh){
 return (zh?{before:'早于',through:'截至',after:'晚于',from:'起始于',nearest:'时刻',both:'前后'}:
  {before:'strictly before',through:'through',after:'strictly after',from:'from',nearest:'at',both:'around'})[dir];
}
function cutoffTest(q){
 return /\b(?:before|after|until|since|as of|through|earlier than|later than|by\s+\d|at or before|at or after)\b|之前|之后|以前|以后|截至|截止|[0-9][前后]/i.test(q);
}
export function restrictedClock(question){
 const q=normalize(question);
 return /[0-9]:[0-9]/.test(q)||dayPart.test(q)||cutoffTest(q);
}
// Compute the requested paired window before constructing any full-event
// comparison. Limited archives can never be used as a time series.
export function windowOrder(records,question,challenge=false){
 const q=normalize(question),zh=/[\u4e00-\u9fff]/.test(q);
 if(!restrictedClock(q))return '';
 const site=stations(q);
 const compare=site.ids.length===2||/\b(?:which|who|order|gap|earlier peak|peaked first)\b|哪个|谁|先后/i.test(q);
 const sequence=/\b(?:first|earlier(?! than)|lead|order|gap)\b|先|更早|相差/i.test(q);
 if(!challenge&&!(compare&&sequence&&/peak\w*|highest|maximum|峰|最高/i.test(q)))return '';
 const times=[...q.matchAll(timePattern)],dir=direction(q);
 const prior=/2023/.test(q),both=prior&&/2024/.test(q);
 if(prior&&!both)return yearSummary(zh);
 const scope=q.replace(/29\s+Sep(?:tember)?\s*,?\s*2023|Sep(?:tember)? 29,? 2023|2023[-/]09[-/]29|2023年9月29日|2023/gi,'');
 // A full-window request attached to 2024 outranks a time on the
 // other date. Without an explicit shared window never borrow that time.
 const clauses=q.split(/\b(?:and|versus|vs)\b|[;；，,]|与|和/i);
 const fullRecent=both&&clauses.some(c=>/2024/.test(c)&&!/2023/.test(c)&&!restrictedClock(c)&&/全程|整个|whole|full (?:window|event|record)/i.test(c));
 const shared=both&&/(?:both (?:dates|events|years)|两年(?:均|都)|2023\s*年?\s*(?:and|和|与)\s*2024|2024\s*年?\s*(?:and|和|与)\s*2023)/i.test(q);
 const side={before:t=>t<0,through:t=>t<=0,after:t=>t>0,from:t=>t>=0}[dir];
 if(times.length!==1||!side||!dateFits(scope,'2024')||wrongPlace.test(q)||stations(q).elsewhere||
   (both&&!fullRecent&&!shared)||
   /#\d|omit |exclude |移除|排除第|[0-9] (?:cm|m)\b/i.test(q))return clarify(zh);
 const at=clock(q,times[0]);
 if(!at||at.t<30600||at.t>48600)return unsupported(zh);
 const line=both?yearSummary(zh)+'\n':'';
 const series=id=>{
  const p=records[id]?.points;
  return {points:validSeries(p)?p.filter(([t])=>inWindow(t)&&(fullRecent||side(seconds(t)-at.t))):[]};
 };
 const [pair]=peakPairs(series('street'),series('bay'));
 if(!pair)return line+(zh?'该时间范围需要本轮街道与海湾两站的读数。':'Both Street and Bay need current readings in this window. The order is unknown.');
 const lead=pair.deltaSeconds>0?'Bay':'Street';
 const gap=Math.abs(pair.deltaSeconds);
 const result=!gap?(zh?'采样同时达到峰值':'Same sample time'):zh?(lead==='Bay'?'海湾':'街道')+'早 '+gap+' 秒':lead+' first by '+gap+' s';
 const boundary=fullRecent?'08:30–13:30':boundaryLabel(dir,zh)+' '+at.target;
 return line+'20 Sep 2024 · '+boundary+' EDT\n'+result+' · Street '+pair.streetTime+' · Bay '+pair.bayTime+' EDT.\n'+
  (zh?'仅比较采样峰值，无法推断流向。':'Sampled peaks only. This cannot establish flow direction.')+
  (challenge?(zh?' 未做逐条排除试验。':' No omission test was run.'):'');
}
// Only the current, accepted archive receipts belong here. No scene defaults.
const seconds=t=>t.split(':').reduce((n,k)=>60*n+Number(k),0);
const valid=/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;
const pad=n=>String(n).padStart(2,'0');
const zoneOffsets={EDT:0,ET:0,EST:1,UTC:-4,GMT:-4,PDT:3,PT:3,PST:4,CDT:1,CST:2,MDT:2,MST:3};
const zonePattern=/\b(EDT|ET|EST|UTC|GMT|PDT|PT|PST|CDT|CST|MDT|MST|CEST|CET|AEST|AEDT|EEST|EET|WEST|NZDT|NZST|AKDT|AKST|BST|HKT|IST|JST|KST|Pacific(?: standard| daylight)? time|Eastern(?: standard| daylight)? time)\b/gi;
const unsupportedZone=/(?:UTC|GMT)\s*[+−-]|\d:\d{2}(?::\d{2})?\s*[+−-]\d{2}(?::?\d{2})\b|北京时间|香港时间|\b(?:London|Tokyo|Beijing|local to|Sydney)\b/i;
function zones(q){
 const named=[...q.matchAll(zonePattern)].map(match=>match[1].toUpperCase());
 if(/\d:\d{2}(?::\d{2})?Z\b/i.test(q))named.push('UTC');
 return [...new Set(named)];
}
function clock(q,m){
 const [,hour,min,sec,half]=m;
 const ampm=half?.toLowerCase().replaceAll('.','')||(/下午|傍晚|晚上/.test(q)?'pm':/上午|凌晨/.test(q)?'am':'');
 let h=Number(hour);
 if(ampm){
  if(!h||h>12)return null;
  h=h%12+(ampm==='pm'?12:0);
 }
 const zone=zones(q)[0];
 if(unsupportedZone.test(q)||zones(q).length>1)return null;
 const offset=zone?.startsWith('PACIFIC')?(zone.includes('STANDARD')?4:3):zone?.startsWith('EASTERN')?(zone.includes('STANDARD')?1:0):zoneOffsets[zone||'EDT'];
 if(!Number.isFinite(offset))return null;
 h+=offset;
 const target=pad(h)+':'+min+(sec?':'+sec:'');
 return {target,t:h*3600+Number(min)*60+Number(sec||0)};
}

function direction(q){
 if(/before or after|either before/i.test(q))return 'nearest';
 if(/immediately preced|earlier that day|\d\s*前(?!后)/i.test(q)&&!/之后|后|follow/i.test(q))return 'before';
 if(/\bafter\b.*\bcutoff\b/i.test(q))return 'after';
 if(/earlier than.*\blater\b/i.test(q))return 'both';
 if(/前后/.test(q)&&/最接近|哪条/.test(q))return 'nearest';
 if(/\bbefore\b.*\bafter\b|\bpreced\w*.*\bfollow\w*|\beither side\b|\bon each side\b|\bbracket\w*|(?:之前|以前|\d前).*?(?:之后|以后|\d后)|两侧/i.test(q))return 'both';
 if(/截止时间之后|截至时间之后|过后/.test(q))return 'after';
 if(/\b(?:through|until)\b|\bup to\b|\bcutoff\b|为止|截止|含截止/i.test(q))return 'through';
 if(/\bbefore\s+(?:and|&)\s+after\b|前后|之前\s*(?:及|和|与|以及)\s*之后/i.test(q))return 'both';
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
  if(/^(?:count|omit|exclude|drop|remove|minimum|maximum|min|max|low|lowest|highest|mean|average|initial|final|observations|prior|immediate|peak|any|among|greatest|smallest|great|the|a|this|that|on|at|for|in|was|is|any|first|last|recorded|actual|measured|observed|nearest|closest|earliest|latest|previous|next|what|which|and|or|both|of|only|sampled|local|my|our|same|new|show|compare|find|check|get|ask|give|me|see|read|records|from|to|before|after|edt|utc|am|pm|floodnet|exact|each|every|verified|historical|available|requested|other)$/i.test(word))continue;
  if(/^[A-Z]/.test(word)||street.toLowerCase()!=='street'||/\b(?:on|at|for|in)\s+[a-z]+\s+street\b/i.test(q)||/^(?:main|elm|oak|wall|broad|high|canal|church)$/i.test(word))return true;
 }
 return false;
}
const timePattern=/(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?(?![\d:])(?:\s*([ap]\.?m\.?)(?![a-z]))?/gi;
const unsupported=zh=>zh?'这份纽约档案仅支持 2024 年 9 月 20 日 08:30–13:30 EDT。请核对日期及时间。':'Only 20 Sep 2024, 08:30–13:30 EDT is covered. Check the date, time and zone.';
const missingStreet=zh=>zh?'所问街道没有实测数据。这份档案只覆盖 Beach 84th Street。':'No street sensor record for that location in this archive. Only Beach 84th Street is covered.';
const label=id=>id==='street'?'City Records · Beach 84th':'Water · Inwood';
const value=(id,n)=>id==='street'?n.toFixed(2)+' cm':n+' m NAVD88';
const inWindow=at=>seconds(at)>=30600&&seconds(at)<=48600;
const dates=q=>[...q.matchAll(/(?<!\d)(?:(\d{4})[-/年])?(\d{1,2})[-/月](\d{1,2})(?!\d)|\b(\d{1,2})\s+(jan\w*|feb\w*|mar(?:ch)?|apr\w*|may|jun\w*|jul\w*|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*)\b|\b(jan\w*|feb\w*|mar(?:ch)?|apr\w*|may|jun\w*|jul\w*|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*)\s+(\d{1,2})(?!\d)|(?<!\d)\d{4}(?!\d)/gi)];
export const dateFits=(q,year)=>dates(q).every(([raw,y,month,day,d1,m1,m2,d2])=>{
 if(month)return (!y||y===year)&&Number(month)===9&&Number(day)===(year==='2023'?29:20);
 if(m1||m2)return /^sep/i.test(m1||m2)&&Number(d1||d2)===(year==='2023'?29:20);
 return raw===year;
});
export function stations(q){
 const named=/\bbeach\s+84(?:th)?\b|\b84(?:th)?\s*(?:street|st\b)|\bbeach\s+\d{1,3}(?:st|nd|rd|th)?\s*(?:and|&|or|和|与|及|、)\s*84(?:th)?\b|(?<![\d:])84\s*街/i.test(q);
 const sharedBeach=/\bbeach\s+84(?:th)?\s*(?:and|&|or|和|与|及|、)\s*(?!84\b|84th\b)\d{1,3}(?:st|nd|rd|th)?\b|\bbeach\s+(?!84\b|84th\b)\d{1,3}(?:st|nd|rd|th)?\s*(?:and|&|or|和|与|及|、)\s*84(?:th)?\b/i;
 const elsewhere=sharedBeach.test(q)||otherStreet(q)||/(?<![:\d])\b(?:beach\s+)?(?!84(?:th)?\b)\d{1,3}(?:st|nd|rd|th)?\s*(?:street|st\b)|\bbeach\s+(?!84\b|84th\b)\d{1,3}(?:st|nd|rd|th)?\b|\bchannel (?:dr|drive)\b|\brockaway (?:freeway|fwy)\b|(?<![\d:])(?!84\s*街)\d{1,3}\s*街/i.test(q);
 const ids=[];
 if(named||(!elsewhere&&/street|floodnet|city records|街|路面|水深/i.test(q)&&!/海湾水深/i.test(q)))ids.push('street');
 if(/bay|inwood|USGS|water archive|海湾|湾站|潮位/i.test(q))ids.push('bay');
 return {ids,elsewhere};
}
function statistics(q){
 q=q.replace(/\b(?:smallest|minimum|least|shortest)\s+time (?:gap|difference)\b/gi,'nearest');
 const stats=[];
 if(/\b(?:min(?:imum)?|lowest|smallest)\b|最低|最小|最浅/i.test(q))stats.push('min');
 if(/\b(?:max(?:imum)?|highest|greatest|largest|peak)\b|最高|最大|最深|峰/i.test(q))stats.push('max');
 if(/\b(?:average|mean)\b|平均|均值/i.test(q))stats.push('mean');
 if(/\b(?:range|spread)\b|范围|极差/i.test(q))stats.push('range');
 if(/\bextrem(?:es|a)\b|极值/i.test(q))stats.push(...['min','max'].filter(stat=>!stats.includes(stat)));
 return stats;
}
function sampleLine(id,points,t,dir,zh){
 const eligible=points.filter(([at])=>{
  const d=seconds(at)-t;
  return {before:d<0,through:d<=0,after:d>0,from:d>=0,nearest:true}[dir];
 });
 if(!eligible.length)return label(id)+(zh?' · 所选方向没有采样':' · no sample on the requested side of that time');
 const gap=r=>Math.abs(seconds(r[0])-t);
 const r=eligible.reduce((a,b)=>gap(a)<gap(b)||gap(a)===gap(b)&&a[0]<b[0]?a:b);
 const kind=dir==='nearest'?(zh?'最近采样':'nearest sample'):seconds(r[0])<t?(zh?'此前最后一条':'last earlier sample'):(zh?'之后第一条':'first later sample');
 const match=gap(r)?kind+(zh?'，相差 '+gap(r)+' 秒':', '+gap(r)+' seconds away'):(zh?'精确采样':'exact sample');
 return label(id)+' · '+r[0]+' EDT · '+value(id,r[1])+' ('+match+')';
}
// The waiting view and the final report share the clock, inclusive bounds
// and sample selection. Only call this for an explicit single-cutoff lookup.
export function cutoffSelection(question,points){
 const q=normalize(question),times=[...q.matchAll(timePattern)];
 const at=times.length===1&&clock(q,times[0]),dir=direction(q);
 if(!at||at.t<30600||at.t>48600||!['through','before'].includes(dir)||!validSeries(points))
  return {points:[],line:unsupported(false)};
 const eligible=points.filter(([time])=>inWindow(time)&&(dir==='through'?seconds(time)<=at.t:seconds(time)<at.t));
 return {points:eligible,line:sampleLine('street',eligible,at.t,dir,false)};
}
function statisticLines(id,points,stats,zh){
 if(!points.length)return [label(id)+(zh?' · 所选范围没有采样':' · no samples in the requested interval')];
 const min=points.reduce((a,b)=>b[1]<a[1]||b[1]===a[1]&&b[0]<a[0]?b:a);
 const max=points.reduce((a,b)=>b[1]>a[1]||b[1]===a[1]&&b[0]<a[0]?b:a);
 return stats.map(stat=>{
  const name={min:zh?'最低':'Minimum',max:zh?'最高':'Maximum',mean:zh?'平均':'Mean',range:zh?'范围':'Range'}[stat];
  const result={
   min:()=>value(id,min[1])+' · '+min[0]+' EDT',
   max:()=>value(id,max[1])+' · '+max[0]+' EDT',
   mean:()=>value(id,Number((points.reduce((sum,row)=>sum+row[1],0)/points.length).toFixed(6))),
   range:()=>value(id,min[1])+' – '+value(id,max[1])+' (Δ '+value(id,Number((max[1]-min[1]).toFixed(6)))+')'
  }[stat]();
  return label(id)+' · '+name+' · '+result;
 });
}
function intervalFor(q,times){
 if(times.length!==2)return null;
 const [a,b]=times;
 const left=q.slice(0,a.index),middle=q.slice(a.index+a[0].length,b.index),right=q.slice(b.index+b[0].length);
 function edge(before,after){
  if(/\b(?:at or after|on or after|from|since)\s*$/i.test(before)||/^\s*起/.test(after))return 'from';
  if(/\bafter\s*$/i.test(before)||/^\s*(?:之后|以后|后)/.test(after))return 'after';
  if(/\b(?:at or before|on or before|through)\s*$/i.test(before)||/^\s*为止/.test(after))return 'through';
  if(/\b(?:before|until)\s*$/i.test(before)||/^\s*(?:之前|以前|前)/.test(after))return 'before';
 }
 const first=edge(left,middle),last=edge(middle,right);
 const lower=op=>op==='from'||op==='after',upper=op=>op==='through'||op==='before';
 if(lower(first)&&upper(last))return {start:first==='from',end:last==='through'};
 if(upper(first)&&lower(last))return {start:last==='from',end:first==='through',reversed:true};
 if((/\b(?:between|from)\b/i.test(left)&&/\b(?:and|to)\b/i.test(middle))||/至|到|[–—]|(?:\bto\b|-)\s*$/i.test(middle))return {start:true,end:true};
 return null;
}
// Quantifiers belong to the readings, not to a second request for all
// inlet IDs. Word boundaries also keep "each" from matching "Beach".
function wantsSeries(q){
 const english=/\b(?:every|each|all|set of|list)\s+(?:(?:the|street|road|bay|recorded|water|depth)[ -]+)*(?:depths?|readings?|measurements?|observations?|values?|samples?)\b|\b(?:depth[ -]values|readings|measurements|observations|samples)\b/i;
 const chinese=/(?:所有|全部|每条|每个|列出|汇总|有哪些|完整的?)\s*(?:的|已记录的|街道|街面|道路|海湾|水位|街头)*(?:水深|水位|读数|测量|观测|采样)|(?:水深|水位|读数|采样)(?:数据|记录|观测值)?(?:有哪些|集合|清单)|(?:水深|读数)(?:和|及)各自/;
 return english.test(q)||chinese.test(q);
}
function reading(records,q,zh,times,stats,site,dateContext,clockContext=q){
 if(!dateFits(dateContext,'2024'))return unsupported(zh);
 const explicitZones=zones(clockContext);
 if(unsupportedZone.test(clockContext)||(!times.length&&explicitZones.length&&!clock(clockContext,['','09','00'])))return unsupported(zh);
 let contexts=[clockContext,clockContext];
 if(times.length===2&&explicitZones.length>1){
  const end=times[0].index+times[0][0].length;
  const connector=q.slice(end,times[1].index).search(/\b(?:and|to)\b|至|到|[–—-]/i);
  if(connector<0)return unsupported(zh);
  const boundary=end+connector;
  contexts=[q.slice(0,boundary),q.slice(boundary)];
  if(contexts.some(context=>zones(context).length!==1))return unsupported(zh);
 }
 const clocks=times.map((m,i)=>clock(contexts[i],m));
 if(clocks.some(c=>!c||c.t<30600||c.t>48600))return unsupported(zh);
 const edges=intervalFor(q,times);
 const [first,last]=edges?.reversed?[clocks[1],clocks[0]]:clocks;
 const dir=direction(q),stat=specialStat(q);
 if((stats.length||stat)&&dir==='both'&&!last)return clarify(zh);
 if(stat&&(!first&&cutoffTest(q)||first&&!last&&dir==='nearest'))return clarify(zh);
 if(last&&last.t<first.t&&!asksSeconds(q))return unsupported(zh);
 const {elsewhere}=site;
 const ids=site.ids.length||elsewhere?site.ids:['street','bay'].filter(id=>records[id]);
 if(!ids.length&&!elsewhere)return zh?'本轮没有可核实的测站采样。':'No time series was returned this turn.';
 const lines=ids.flatMap(id=>{
  const p=records[id]?.points;
  if(!validSeries(p))
   return [label(id)+(zh?' · 本轮无记录':' · unavailable this turn')];
  const points=p.filter(([at])=>inWindow(at));
  if(last&&asksSeconds(q)){
   const selected=clocks.map(c=>points.find(([t])=>seconds(t)===c.t));
   if(!selected.every(Boolean))return [label(id)+(zh?' · 需要两个精确采样时刻。':' · Both times need an exact reading.')];
   const gap=Math.abs(seconds(selected[1][0])-seconds(selected[0][0]));
   return [label(id)+' · '+selected.map(x=>x[0]).join(' / ')+' EDT · '+gap+(zh?' 秒':' seconds')];
  }
  if(!stat&&!stats.length&&dir==='through'&&wantsSeries(q)){
   const rows=points.filter(([time])=>seconds(time)<=first.t);
   const heading=label(id)+' · '+rows.length+' '+(zh?'条记录，含截止时间':'samples through cutoff');
   return ['\n'+[heading,...rows.map(([time,n])=>time+' EDT · '+value(id,n))].join('\n')+'\n'];
  }
  if(!stat&&!stats.length)return (dir==='both'?['before','after']:[dir]).map(side=>sampleLine(id,points,first.t,side,zh));
  const selected=points.filter(([at])=>{
   const t=seconds(at);
   if(last&&edges)return (edges.start?t>=first.t:t>first.t)&&(edges.end?t<=last.t:t<last.t);
   if(last)return false;
   if(!first)return true;
   return {before:t<first.t,through:t<=first.t,after:t>first.t,from:t>=first.t,nearest:t===first.t,both:true}[dir];
  });
  if(stat)return [label(id)+' · '+specialResult(id,selected,stat,zh)];
  return statisticLines(id,selected,stats,zh);
 });
 if(elsewhere)lines.push((/(?:\b86(?:th)?\b|86\s*街)/i.test(q)?'Beach 86th · ':'')+missingStreet(zh));
 const span=edges?(edges.start?'[':'(')+first.target+'–'+last.target+(edges.end?']':')'):
  first?first.target+(last?'–'+last.target:''):'08:30–13:30';
 const qualifier=(stats.length||stat)&&first&&!last?boundaryLabel(dir,zh)+' ':'';
 return '20 Sep 2024 · '+qualifier+span+' EDT\n'+lines.join('\n');
}
function comparisonPeak(records,site,zh){
 const ids=site.ids.length||site.elsewhere?site.ids:['street','bay'];
 const lines=ids.flatMap(id=>{
  const {at,value:n}=records[id]?.comparison??{};
  return typeof at==='string'&&valid.test(at)&&Number.isFinite(n)?
   [label(id)+' · '+(zh?'峰值':'Peak')+' · '+at+' EDT · '+value(id,n)]:[];
 });
 if(!lines.length)return zh?'本轮没有 2023 年峰值摘要。':'No 2023 peak summary was returned this turn.';
 if(site.elsewhere)lines.push(missingStreet(zh));
 return [(zh?'本轮档案核对':'App check · current receipts only'),'29 Sep 2023',...lines].join('\n');
}
export function intentAnswer({records},question){
 const q=normalize(question),zh=/[\u4e00-\u9fff]/.test(q);
 if(!records||/\b(?:model|simulation|simulated|scenario|caus\w*|why|blockage|blocked|clogged|undo|forecast|predict\w*|tomorrow|yesterday|today|live|now)\b|模拟|模型|因果|为什么|堵塞|明天|预测|实时|今天/i.test(q))return '';
 const idsWanted=/(?:inlets?|drains?|catch basins?|排水口|雨水口)/i.test(q)&&/\b(?:ids?|identifiers?|numbers?|codes?|identify)\b|编号|标识|口ID/i.test(q);
 const parts=[];
 const times=[...q.matchAll(timePattern)];
 const site=stations(q),stats=statistics(q);
 const interval=intervalFor(q,times);
 const rain=/\brain(?:fall)?\b|JFK|降雨|雨量/i.test(q);
 if(wrongPlace.test(q))return zh?'地点不匹配，档案里的 Beach 84th 位于皇后区，请确认地点。':'Location mismatch. This Beach 84th station is in Queens. Please confirm the location.';
 const stat=specialStat(q);
 if(dayPart.test(q)&&!times.length){
  if(/2023/.test(q)&&!/2024/.test(q))return yearSummary(zh);
  if(!rain&&(stats.length||stat||site.ids.length))return clarify(zh);
 }
 if(stat?.unsupported)return clarify(zh);
 if((stats.length||stat||times.length||site.ids.length)&&!idsWanted&&!rain){
  const leftovers=q.replace(timePattern,'');
  if(/(?:\d\s*:\s*\d|[0-9]+\s*[点时]|[0-9]+[.]\d+\s*(?:am|pm))/.test(leftovers)||
    (!times.length&&(cutoffTest(q)||/\b(?:between|around|from\s+\d|at\s+\d)\b|点半|时段/i.test(q)))||
    (stats.length&&/\b(?:excluding|except|omitting|only if|above|below|exceeded)\b|不含|除去|排除|高于|低于/i.test(q))||
    (stat&&/2023/.test(q))||
    (stat&&(times.length>1&&!interval||site.ids.length!==1||site.elsewhere||stats.some(x=>x!=='max'||!stat.second))))return clarify(zh);
 }
 if(times.length===2&&asksSeconds(q)){
  if(site.ids.length!==1||site.elsewhere||/2023|nearest|closest|before|after|附近|最近/i.test(q))return clarify(zh);
  return reading(records,q,zh,times,stats,site,q);
 }
 const paired=windowOrder(records,q,/\bchallenge (?:my|the|this|your) conclusion\b|逐条排除|挑战结论/i.test(q));
 if(paired)return paired;
 const peak=/\bpeak\b|峰/i.test(q);
 if(/(?<!\d)2023(?!\d)/.test(q)){
  const summaryOnly=yearSummary(zh);
  const multiYear=/(?<!\d)2024(?!\d)/.test(q);
  if(multiYear&&(times.length||(!rain&&stats.length&&!peak))){
   // Keep one shared clock or take each date's own clause. A time on a
   // different date may not become the cutoff for the 2024 series.
   const clauses=q.split(/\b(?:and|versus|vs\.?)\s+(?=[^;?]*(?:2023|2024))|[;；]|以及|和|与/i);
   const recent=clauses.filter(c=>c.includes('2024')&&!c.includes('2023'));
   const ctx=recent.length===1?recent[0]:q;
   const local=stations(ctx),localStats=statistics(ctx);
   const ownTimes=[...ctx.matchAll(timePattern)];
   const shared=times.length===1&&(!/[;；]/.test(q)&&/2023\s*年?\s*(?:and|or|vs\.?|和|与|、|&)\s*2024|2024\s*年?\s*(?:and|or|vs\.?|和|与|、|&)\s*2023/i.test(q));
   const cutoffs=ownTimes.length?ownTimes:shared?times:[];
   if((ctx===q&&!shared&&times.length)||cutoffs.length>1||(!cutoffs.length&&!localStats.length))
    return summaryOnly+'\nAsk about each date and time separately.';
   const scope=ctx.replace(/29\s+Sep(?:tember)?,?\s+2023|Sep(?:tember)? 29,? 2023|2023[-/]09[-/]29|2023年9月29日|2023/gi,'');
   const reading2024=reading(records,shared?q:ctx,zh,cutoffs,shared?stats:localStats,
    local.ids.length||local.elsewhere?local:site,scope);
   return summaryOnly+'\n'+reading2024;
  }
  if(times.length||stats.some(stat=>stat!=='max'))return summaryOnly;
  return !rain&&!times.length&&stats.length===1&&stats[0]==='max'&&dateFits(q,'2023')&&
   !/\b(?:compar\w*|versus|vs|both|between|before|after)\b|相比|比较|两年|之前|之后/i.test(q)&&
   clock(q,['','09','00'])?.t===32400?
   comparisonPeak(records,site,zh):'';
 }
 if(/\b(?:both years|two years|year[- ]over[- ]year|last year|previous year)\b|两年|去年|同比/i.test(q))return '';
 if(peak&&!times.length&&!stat)return '';
 const readingAsked=/nearest|closest|before|after|as of|\bby\b|(?:record|read|sample|depth|level|elevation|measur)\w*.*\bat\b|最近|最接近|读数|实测|记录|采样|水深|水位|潮位|前后/i.test(q);
 // Exact, second-resolved observation reports can retain their verified wording.
 if(site.ids.length===1&&site.ids[0]==='street'&&direction(q)==='nearest'&&times.length===1&&times[0][3]&&dateFits(q,'2024')&&!site.elsewhere&&!stats.length&&!idsWanted&&!rain&&!zones(q).length&&records.street?.points?.some(p=>p[0]===times[0][0]))return '';
 if((!rain||site.ids.length||site.elsewhere)&&(stat||stats.length||times.length&&(readingAsked||site.ids.length||site.elsewhere))){
  if(times.length<=1||(interval&&(stats.length||stat))||/\d:\d{2}(?::\d{2})?[+−-]\d{2}:\d{2}/.test(q))
   parts.push(reading(records,q,zh,times,stats,site,q));
  else{
   const clauses=q.split(/(?<!before )\band\b|[，,](?!\s*\d{4}\b)|[;；？?]|和|以及|及/i).filter(c=>/\d:\d\d/.test(c));
   if(clauses.length!==times.length||times.length>4)
    parts.push(zh?'请将各个时间和测站分开提问，使用 EDT。':'Ask about each time and station separately in EDT.');
   else clauses.forEach((c,i)=>{
    const sharedZones=zones(q);
    let clockContext=c;
    if(!zones(c).length&&sharedZones.length===1&&!unsupportedZone.test(q))clockContext+=' '+sharedZones[0];
    else if(!zones(c).length&&(sharedZones.length>1||unsupportedZone.test(q))){
     parts.push(unsupported(zh));
     return;
    }
    const local=stations(c),localStats=statistics(c);
    parts.push(reading(records,c,zh,[times[i]],localStats.length?localStats:stats,
     local.ids.length||local.elsewhere?local:site,dates(c).length?c:q,clockContext));
   });
  }
 }
 if(parts.length&&rain){
  parts.push(records.rain?.trace===true?'Atmosphere · JFK · 20 Sep 2024 · trace precipitation for the day. No street-level measurement.':'No daily JFK record returned this turn.');
 }
 if(idsWanted){
  const ids=records.drain?.ids;
  if(!Array.isArray(ids)||!ids.length||ids.some(id=>typeof id!=='string'||!/^CB\d{6}$/.test(id))||new Set(ids).size!==ids.length)
   parts.push(zh?'本轮没有可核实的排水口编号。':'No verified inlet IDs are available this turn.');
  else parts.push('Infrastructure · '+(zh?ids.length+' 个登记排水口，事发时状态未知，无法逐条对应读数。':ids.length+' mapped inlets · condition during the flood unknown. No per-reading inlet assignment.')+'\n'+ids.join(', '));
 }
 return parts.length?[(zh?'本轮档案核对':'App check · current receipts only'),...parts].join('\n'):'';
}
