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
 if(/\bthrough\b|\bup to\b|\bcutoff\b|为止|截止|含截止/i.test(q))return 'through';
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
  if(/^(?:omit|exclude|drop|remove|minimum|maximum|min|max|low|lowest|highest|mean|average|initial|final|observations|prior|immediate|peak|any|among|greatest|smallest|great|the|a|this|that|on|at|for|in|was|is|any|first|last|recorded|actual|measured|observed|nearest|closest|earliest|latest|previous|next|what|which|and|or|both|of|only|sampled|local|my|our|same|new|show|compare|find|check|get|ask|give|me|see|read|records|from|to|before|after|edt|utc|am|pm|floodnet|exact|each|every|verified|historical|available|requested|other)$/i.test(word))continue;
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
 const [first,last]=clocks;
 const dir=direction(q);
 if(last&&last.t<first.t)return unsupported(zh);
 const {elsewhere}=site;
 const ids=site.ids.length||elsewhere?site.ids:['street','bay'].filter(id=>records[id]);
 if(!ids.length&&!elsewhere)return zh?'本轮没有可核实的测站采样。':'No time series was returned this turn.';
 const lines=ids.flatMap(id=>{
  const p=records[id]?.points;
  if(!Array.isArray(p)||!p.length||!p.every(row=>Array.isArray(row)&&typeof row[0]==='string'&&valid.test(row[0])&&Number.isFinite(row[1])))
   return [label(id)+(zh?' · 本轮无记录':' · unavailable this turn')];
  const points=p.filter(([at])=>inWindow(at));
  if(!stats.length&&dir==='through'&&/every|each|all |set of|values|measurements|readings|observations|所有|每条|各自|汇总|有哪些|列出/i.test(q)){
   const rows=points.filter(([time])=>seconds(time)<=first.t);
   return [label(id)+' · '+rows.length+' '+(zh?'条记录，含截止时间':'samples through cutoff')+'\n'+rows.map(([time,n])=>time+' EDT · '+value(id,n)).join('\n')];
  }
  if(!stats.length)return (dir==='both'?['before','after']:[dir]).map(side=>sampleLine(id,points,first.t,side,zh));
  const selected=points.filter(([at])=>{
   const t=seconds(at);
   if(last)return t>=first.t&&t<=last.t;
   if(!first)return true;
   return {before:t<first.t,through:t<=first.t,after:t>first.t,from:t>=first.t,nearest:t===first.t,both:true}[dir];
  });
  return statisticLines(id,selected,stats,zh);
 });
 if(elsewhere)lines.push((/(?:\b86(?:th)?\b|86\s*街)/i.test(q)?'Beach 86th · ':'')+missingStreet(zh));
 const span=first?first.target+(last?'–'+last.target:''):'08:30–13:30';
 const qualifier=stats.length&&first&&!last?({before:'strictly before',through:'through',after:'strictly after',from:'from',nearest:'at',both:'around'})[dir]+' ':'';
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
 const q=question.normalize('NFKC').replace(/(\d{1,2})[点时](\d{2})分?/g,'$1:$2'),zh=/[\u4e00-\u9fff]/.test(q);
 if(!records||/\b(?:model|simulation|simulated|scenario|caus\w*|why|blockage|blocked|clogged|undo|forecast|predict\w*|tomorrow|yesterday|today|live|now)\b|模拟|模型|因果|为什么|堵塞|明天|预测|实时|今天/i.test(q))return '';
 const idsWanted=/(?:inlets?|drains?|catch basins?|排水口|雨水口)/i.test(q)&&/\b(?:ids?|identifiers?|numbers?|codes?|identify)\b|编号|标识|口ID/i.test(q);
 const parts=[];
 const times=[...q.matchAll(timePattern)];
 const site=stations(q),stats=statistics(q);
 const rain=/\brain(?:fall)?\b|JFK|降雨|雨量/i.test(q);
 const peak=/\bpeak\b|峰/i.test(q);
 if(/(?<!\d)2023(?!\d)/.test(q)){
  const summaryOnly=zh?'2023 年 9 月 29 日只有峰值摘要，无法核对逐点读数。':'Only peak summaries are available for 29 Sep 2023. No individual readings can be verified for that date.';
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
 if(peak&&!times.length)return '';
 const readingAsked=/nearest|closest|before|after|as of|\bby\b|(?:record|read|sample|depth|level|elevation|measur)\w*.*\bat\b|最近|最接近|读数|实测|记录|采样|水深|水位|潮位|前后/i.test(q);
 // Exact, second-resolved observation reports can retain their verified wording.
 if(site.ids.length===1&&site.ids[0]==='street'&&direction(q)==='nearest'&&times.length===1&&times[0][3]&&dateFits(q,'2024')&&!site.elsewhere&&!stats.length&&!idsWanted&&!rain&&!zones(q).length&&records.street?.points?.some(p=>p[0]===times[0][0]))return '';
 if((!rain||site.ids.length||site.elsewhere)&&(stats.length||times.length&&(readingAsked||site.ids.length||site.elsewhere))){
  const interval=stats.length&&times.length===2&&
   /\b(?:between|from)\b[^:]*\d:\d\d.*\b(?:and|to)\b|\d:\d\d.*(?:至|到|[–—]|(?:\bto\b|-)\s*\d{1,2}:)/i.test(q);
  if(times.length<=1||interval||/\d:\d{2}(?::\d{2})?[+−-]\d{2}:\d{2}/.test(q))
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
