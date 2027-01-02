import {intentAnswer} from './intent.mjs';
import {checkFact,focusSources,yearOf} from './facts.mjs';
import {unsafeClaim,tidyAnswer} from '../source/claim-guard.mjs';
import {peakPairs} from './peak-pairs.mjs';
import {receiptLine} from './progress.mjs';

export const sources={street:'City Records',bay:'Water',rain:'Atmosphere',drain:'Infrastructure'};
export const dates={2024:'20 Sep 2024',2023:'29 Sep 2023'};
export function describePair({year,deltaSeconds:d}){
 const order=d<0?'street first':d>0?'bay first':'same sample time';
 return dates[year]+' · '+Math.abs(d)+' seconds apart · '+order;
}

// The ledger accepts only records from this run. The chart and manual reads
// are separate, even when they happen to describe the same historical event.
export function ledger(rows,records,pending=false){
 const accepted={},observations=[],requests=[];
 for(const [id,label] of Object.entries(sources)){
  const state=rows?.[id]?.state;
  if(!state)continue;
  requests.push({id,label,state});
  const value=records.get(id);
  if(!value || !(state==='answer'||(pending&&state==='record')))continue;
  const line=receiptLine(id,value);
  if(!line)continue;
  accepted[id]=value;
  observations.push(label+' · '+line);
 }
 const pairs=peakPairs(accepted.street,accepted.bay);
 const comparison=pairs.map(describePair);
 const two=!!pairs.length;
 if(pairs.length===2 && pairs[0].deltaSeconds*pairs[1].deltaSeconds<0)
  comparison.push('The order of the sampled peaks reverses between events.');
 const ny=observations.length>0&&!Object.values(accepted).some(r=>r.caseId);
 const hypothesis=ny&&two?'Higher bay water could slow gravity drainage. This is a model hypothesis.':'';
 const limits=[];
 if(ny){
  if(two&&pairs.length===1&&(accepted.street?.comparison||accepted.bay?.comparison))
   limits.push('The other date lacks a matched pair. No change in order can be inferred.');
  if(two)limits.push('With 6-minute bay sampling, the gap cannot prove a cause or travel time.');
  else if(rows.street||rows.bay)limits.push('Both peak records are required to verify a gap.');
  if(accepted.rain)limits.push('A daily airport reading cannot rule out local rain.');
  if(accepted.drain)limits.push('An inventory cannot establish a blockage. Look for a time-matched inspection or flow measurement.');
 }
 for(const r of Object.values(accepted))if(r.caseId&&r.record?.limit)limits.push(r.record.limit);
 return {records:accepted,ny,requests,observations,pairs,comparison,hypothesis,limits};
}

export function sections(view){
 return [
  ['Observed',view.observations],
  ['Calculated',view.comparison],
  ['Hypothesis',view.hypothesis?[view.hypothesis]:[]],
  ['Unresolved',view.limits]
 ];
}

export function evidenceText(view){
 return sections(view).filter(([,lines])=>lines.length).map(([title,lines])=>title+' · '+lines.join('\n')).join('\n\n');
}

// Each accepted line is independent of the model's citations and earlier turns.
// Keep the interpretation separate from the archive values it relies on.
const sequence=/谁先|哪个先|先到峰|先达峰|先后|早于|晚于|(?:street|bay).{0,30}(?:before|after|earlier|later|first)|(?:first|before|after|earlier|later).{0,30}(?:street|bay)|(?:peak|crest).{0,25}(?:first|earlier|later)/i;
const gap=/both peaks|peak times|gap in seconds|time (?:difference|gap)|seconds? apart|gap between|gap (?:of|is|was)|峰值相差|时间差|两峰|相隔|间隔|相差|传播时间/i;
const twoDates=/both (?:dates|events|years|storms)|two (?:storms|events|years)|历年|两年|两场|往年|跨年|两次|2023.*2024|2024.*2023/i;
const modelScope=/my current .*scene|simulat|drain capacity|cell \d|模型格|模拟|场景|场景格|试算/i;
const sceneLine=/\b(?:scene|scenarios?|simulation|simulated|baseline|storm|cell|prior settings|starting depth|new depth|drain capacity|district drainage|drainage effect|change in depth|depth change|previous settings)\b|模拟|试算|场景|基准|模型格|格点/i;
const observation=/actual(?:ly)?|real.world|field reading|观测值|实际|真实|实况|observed|recorded|historical|measured|archive|floodnet|inwood|usgs|jfk|airport|city records|atmosphere|infrastructure|mapped inlets|street peak|bay (?:elevation|peak)|NAVD|\b20(?:23|24)\b|实测|观测|历史|档案|机场|记录|排水口数量/i;
const reading=/\d|\b(?:trace|zero|one|two|three|four|five|six|seven|eight|nine|ten|twenty|hundred)\b|[零一二三四五六七八九十百千万两]+(?:个|处|座|米|秒|厘米|公分|毫米)|痕量|微量/i;
function sentences(draft){
 // Never evaluate the contents of Markdown targets as dates or measurements.
 // The journal supplies fresh citations for exactly the archives that answered.
 return draft.replace(/\[([^\]\n]*)\]\(https?:\/\/[^)\n]+\)/gi,'$1')
  .replace(/https?:\/\/[^\s）)]+/gi,'').split(/(?<=[。！？!?;；])|(?<=\.)(?=\s|$)|\n+/)
  .map(s=>s.trim()).filter(Boolean);
}
function cityAnswer(view,asked,draft,city,guided){
 // Numerical filters cannot detect a false instrument, construction date or
 // location described in prose. Only current archive receipts supply facts.
 const replies=Object.entries(view.records).filter(([,r])=>r.caseId===city);
 const zh=/[\u4e00-\u9fff]/.test(asked);
 const available=new Set(replies.map(([id])=>id));
 const missing=view.requests.filter(r=>!available.has(r.id)).map(r=>r.label);
 const wantsSurvey=/\b(?:deep|depths?|maxima|survey|flood marks?|sensor|minute)\b|水深|實測|实测|洪痕|传感器|感測器|积水|積水/i.test(asked);
 const wantsTank=/\b(?:tank|storage|construction|morse park)\b|蓄洪|调蓄|調蓄|蓄水|水池|摩士/i.test(asked);
 const lines=[];
 if(missing.length)lines.push((zh?'本轮未获得以下档案 · ':'Unavailable this turn · ')+missing.join(', '));
 if(!guided&&wantsSurvey)lines.push(available.has('street')?
  (zh?'调查记录的是整场暴雨的最高水深，无法确认所选格点某一分钟的积水。':'The survey gives event maxima. It cannot verify a depth at a selected cell or minute.'):
  (zh?'本轮未读到城市档案的水深调查。':'Survey depths require a City Records reply this turn.'));
 if(!guided&&wantsTank)lines.push(available.has('bay')?
  (zh?'工程在这场暴雨之后才开工。蓄洪效果只能在假设情景中比较。':'Construction started after this storm. The tank comparison is hypothetical.'):
  (zh?'本轮缺少工程档案，无法核实蓄洪池的时间和容量。':'The Water record is needed to check the project date and capacity.'));
 for(const [id,{record:r}] of replies)lines.push(sources[id]+' · '+r.text+' '+r.limit);
 if(!guided&&replies.length){
  // Allow a small set of non-factual follow-up actions, never arbitrary prose.
  const next=sentences(draft).find(x=>/^(?:Ask for the original report|Check the original timestamps|Review the survey method|Compare the two simulations)\.$/i.test(x));
  if(next)lines.push(next);
 }
 return lines.join('\n\n')||(zh?'本轮没有可核实的档案。请说明要查询的地点、雨量、水深或蓄洪池。':'No matching archive answered this question. Ask about rainfall, survey depths, drainage or tank capacity.');
}
function sourceLine(id,row,year,zh){
 const lead=sources[id]+' · ';
 if(id==='drain')return lead+(zh?row.ids.length+' 个登记排水口，状况未知。':receiptLine(id,row));
 const prior=year===2023;
 if(prior&&!row.comparison)return '';
 const date=zh?(prior?'2023 年 9 月 29 日':'2024 年 9 月 20 日'):dates[year];
 if(id==='rain')return lead+date+' · JFK '+(zh?'日降雨量 ':'daily ')+(prior?row.comparison.mm+' mm':zh?'微量':'trace');
 const [at,value]=prior?[row.comparison.at,row.comparison.value]:row.points.reduce((a,b)=>a[1]>=b[1]?a:b);
 const site=id==='street'?'Beach 84th':'Inwood';
 return lead+date+' · '+site+' '+(zh?'采样峰值 ':'sample maximum ')+value+(id==='street'?' cm':' m NAVD88')+' · '+at+' EDT';
}
export function checkedReport(view,question,reply,city='ny',guided=false){
 if(!view)return '';
 const asked=String(question),draft=String(reply||''),zh=/[\u4e00-\u9fff]/.test(asked);
 if(city!=='ny')return cityAnswer(view,asked,draft,city,guided);
 const unavailable=view.requests.some(r=>['deny','fail','withdraw'].includes(r.state));
 if(unavailable){
  const missing=view.requests.filter(r=>r.state!=='answer').map(r=>r.label).join(', ');
  return [(zh?'本轮未取得可核实的档案回复 · ':'Verified replies unavailable this turn · ')+missing,intentAnswer(view,asked)||evidenceText(view)].filter(Boolean).join('\n\n');
 }
 const scoped=intentAnswer(view,asked);
 if(scoped)return scoped;
 const controls=/\b(?:controls?|undo)\b|撤销/i.test(asked)&&!observation.test(asked);
 const simulated=modelScope.test(asked)||controls;
 const pairQuestion=sequence.test(asked)||gap.test(asked);
 if(simulated&&(pairQuestion||/(?:peak|crest|峰)/i.test(draft)&&(sequence.test(draft)||gap.test(draft))))
  return zh?'模拟中的峰值顺序需要两条同一时间窗的完整模拟序列。实测记录不能代替模拟结果。':'A simulated peak order needs two simulated time series over the same window. Historical samples cannot establish that order.';
 const both=twoDates.test(asked);
 const questionYear=yearOf(asked);
 // A stray historical heading must not replace the question's event.
 const requested=both?[2024,2023]:[questionYear===2023?2023:2024];
 if(!questionYear&&!both&&yearOf(draft)===2023)requested.push(2023);
 const focus=focusSources(asked);
 const singleSeries=focus.length===1&&!pairQuestion;
 const pairNeeded=pairQuestion||both&&!singleSeries&&/peak|order|earlier|street.*bay|峰|先后|对比|both (?:events|dates)/i.test(asked);
 const full=pairNeeded&&(/both peaks|all four|4.site|four.site|四站|四个档案/i.test(asked)||both);
 const keep=[],replace=new Set();
 let reverseFlow=false,causal=false,activeYear;
 for(const part of sentences(draft).flatMap(line=>{
  if(!simulated||!sceneLine.test(line)||!observation.test(line))return [line];
  // Split only across explicit scope changes. Keep hypothesis clauses intact.
  return line.split(/[,，]\s*(?=(?:(?:but|while|the|and)\s+|而|但|街道)*(?:actual|observed|recorded|historical|simulat|实测|实际|历史|模拟|观测))/i);
 })){
  const year=yearOf(part);
  if(year)activeYear=year;
  if(/^[#*\s]*(?:in\s+)?20\d\d\s*年?[\s*.:：。]*$/i.test(part)){
   replace.add('unknown');continue;
  }
  if(/\b(?:backflow(?:ing|ed)?|backwash|reverse (?:pipe )?flow|flow(?:ed|ing)? back|backed up through)\b|倒灌|回流/i.test(part)&&
     !/\b(?:cannot|can't|doesn't|no|not|without|unverified|unknown|unproven)\b|无法|没有|不能|尚未/i.test(part)){
   reverseFlow=true;
   continue;
  }
  if(unsafeClaim(part)){
   causal=true;
   if(/rain|airport|dry|jfk|雨|机场/i.test(part))replace.add('rain');
   if(/drain|inlet|grate|堵塞|排水口/i.test(part))replace.add('drain');
   continue;
  }
  // A mention of a model in the question never authorizes an unlabelled
  // historical measurement. Only a clearly scoped scene line can bypass it.
  if(simulated&&!observation.test(part)&&!sequence.test(part)&&!gap.test(part)&&
     (sceneLine.test(part)||controls&&!view.requests.length&&!/street|bay|rain|inlet|街|湾|雨|排水/i.test(part))){
   keep.push(part);continue;
  }
  if(activeYear&&questionYear&&!both&&activeYear!==questionYear&&reading.test(part)){
   replace.add('unknown');continue;
  }
  const context=questionYear&&!both?null:activeYear;
  const issue=checkFact(part,asked,view,context);
  if(issue!=='ok'){replace.add(issue);continue}
  if(full&&reading.test(part)&&!/\b(?:cannot|request|ask|check|because|inspect|uncertain)\b|不能|无法|建议/i.test(part))continue;
  keep.push(part);
 }
 const asksForStreet=/city records|floodnet|(?:street|road|beach 84th)\s+(?:water\s+|sampled\s+)?(?:peak|depth|sensor|gauge|record|observation)|(?:observed|measured|historical|actual|recorded).{0,28}(?:street|beach 84th|depth|flood)|(?:市政|城市)档案|街(?:道|站|面)?(?:水深|实测|观测|记录|峰值)|(?:实测|观测).{0,12}(?:水深|积水|街)/i.test(asked);
 const missingStreet=simulated&&asksForStreet&&!view.records.street&&view.records.rain&&view.records.drain;
 if(missingStreet)replace.add('street');
 const correction=replace.size>0||causal||reverseFlow;
 const pair=pairNeeded||replace.has('pair');
 if(!full&&!pair&&!correction)return '';
 const lines=[];
 if(reverseFlow)lines.push(zh?'教学模型中出现高水位时，重力排水可能变慢。模型不模拟管道倒灌，档案也无法证实倒灌。':'High bay water could slow gravity drainage. The teaching model has no reverse pipe flow. The observations cannot verify backflow.');
 if(causal)lines.push(zh?'证据核对 · 已隐藏超出记录范围的归因。现有记录无法确定积水主因或传播路径。':'Evidence check · A causal claim was withheld. These records cannot establish a cause or a flow path.');
 if(pair&&!view.pairs.length)lines.push(zh?'本轮缺少配对记录，无法核实先后顺序或时间差。':'This request lacks both records needed to verify peak order or a gap.');
 else if(pair&&requested.includes(2023)&&!view.pairs.some(p=>p.year===2023))
  lines.push(zh?'缺少 2023 年配对记录，无法判断当年的先后顺序。':'No matched 2023 pair was returned. The order for that event is unknown.');
 const includeAll=full||replace.has('unknown')||pair&&correction;
 // A street name in a cell address isn't a request for a street reading.
 // Keep checking all numeric claims, but do not invent a failed lookup.
 const fieldOnly=simulated&&!pair&&!asksForStreet&&view.records.rain&&view.records.drain&&
  !view.requests.some(r=>r.id==='street');
 const ids=fieldOnly&&correction?Object.keys(view.records):
  singleSeries&&!pair&&correction?focus:
  includeAll?Object.keys(view.records):[...replace].filter(id=>Object.hasOwn(sources,id));
 if(missingStreet&&!ids.includes('street'))ids.push('street');
 if(pair&&view.pairs.length)for(const id of ['street','bay'])if(!ids.includes(id))ids.push(id);
 for(const id of ids){
  const row=view.records[id];
  for(const year of id==='drain'?[2024]:requested){
   const line=row&&sourceLine(id,row,year,zh);
   if(line)lines.push(line);
   else lines.push(sources[id]+' · '+year+(zh?' 年没有本轮可核实的读数。':' reading unavailable this turn.'));
  }
 }
 if(pair||full){
  const pairs=view.pairs.filter(p=>requested.includes(p.year));
  for(const p of pairs)lines.push(zh?p.year+' 年 · '+(p.deltaSeconds<0?'街道先达峰':p.deltaSeconds>0?'海湾先达峰':'同时达峰')+' · 相差 '+Math.abs(p.deltaSeconds)+' 秒':describePair(p));
  if(pairs.length===2&&pairs[0].deltaSeconds*pairs[1].deltaSeconds<0)
   lines.push(zh?'两次事件的采样峰值顺序相反。':'The order of the sampled peaks reverses between events.');
  if(pairs.length)lines.push(zh?'海湾每 6 分钟采样一次。时间差不能证明因果或传播时间。':'With 6-minute bay sampling, the gap cannot prove a cause or travel time.');
 }
 if(ids.includes('rain'))lines.push(zh?'机场日雨量无法排除街区局地降雨。':'A daily airport reading cannot rule out local rain.');
 if(ids.includes('drain'))lines.push(zh?'登记信息不能证明堵塞，需要同期检查记录。':'An inventory cannot establish a blockage. Request a time-matched inspection.');
 if(!lines.length&&correction)lines.push(zh?'本轮无可核实该说法的记录。':'No record from this request supports that measurement.');
 if(!lines.length)return '';
 return [tidyAnswer(keep.join('\n')),(zh?'应用核对 · 仅据本轮档案':'App check · current receipts only')+'\n'+lines.join('\n')].filter(Boolean).join('\n\n');
}
