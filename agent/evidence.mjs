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
 const streetPeaks={};
 if(accepted.street?.points?.length)streetPeaks['2024-09-20']=accepted.street.points.reduce((a,b)=>a[1]>=b[1]?a:b)[1];
 if(accepted.street?.comparison)streetPeaks['2023-09-29']=accepted.street.comparison.value;
 return {streetPeaks,ny,requests,observations,pairs,comparison,hypothesis,limits};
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

// The numerical answer to a peak / causation inquiry comes from validated
// receipts, even if an otherwise fluent summary invents a value or a cause.
export function checkedReport(view,question,reply){
 if(!view)return '';
 const asked=String(question);
 const unavailable=view.requests.some(r=>['deny','fail','withdraw'].includes(r.state));
 const gap=/peak times?|time (?:difference|gap)|seconds apart|gap between|峰值时间|峰值相差|时间差|两峰|相隔|间隔/i;
 const cause=/cause|culprit|explain the .*flood|backflow|blame|proof|why .*flood|倒灌|归因|主因|原因|引发|导致/i;
 const priorStudy=/2023|both (?:dates|events|years)|two (?:storms|events)|历年|两年|两场|往年|跨年|两次/i.test(asked);
 const order=/\b(?:peaks?|peaked|crest(?:ed)?|(?:street|bay) (?:was |came )?(?:first|earlier|later))\b|峰|谁先|哪个先|先后顺序/i;
 const peakStudy=cause.test(asked)||priorStudy||order.test(asked)||/compare .*storm/i.test(asked);
 const unverifiedTime=/\b(?:seconds? apart|gap (?:of|is|was)|time difference|peaks? (?:were|are))\b|相差|传播时间|\b(?:76|805)\s*(?:seconds?|s\b|秒)|七十六秒/i.test(reply);
 const specificScene=/my current .*scene|simulat|drain capacity|cell \d|模型格|模拟/i.test(asked);
 const sequencing=/谁先|哪个先|先到峰|先达峰|先后|早于|晚于|(?:street|bay).{0,28}(?:before|after|earlier|later|first)|(?:first|before|after|earlier|later).{0,28}(?:street|bay)|(?:peak|crest).{0,28}(?:first|earlier|later)/i;
 if(specificScene&&(sequencing.test(asked)||sequencing.test(reply)||gap.test(asked)||unverifiedTime)){
  const note=/[\u4e00-\u9fff]/.test(asked)?'模拟中的峰值顺序需要两条同一时间窗的完整模拟序列。实测记录不能代替模拟结果。':'A simulated peak order needs two simulated time series over the same window. Historical samples cannot establish that order.';
  return [note,view.ny?'Historical records only\n'+evidenceText(view):''].filter(Boolean).join('\n\n');
 }
 if(!view.ny){
  if(gap.test(asked)||unverifiedTime||sequencing.test(asked)||sequencing.test(reply)||!specificScene&&(priorStudy||order.test(asked)||order.test(reply))||unavailable&&peakStudy)
   return /[\u4e00-\u9fff]/.test(asked)?'本轮缺少配对记录，无法核实峰值、先后顺序或时间差。':'App check · This request lacks both records needed to verify the peaks, their order or the gap.';
  return '';
 }
 if(!unavailable&&!gap.test(asked)&&!unverifiedTime&&!((peakStudy||order.test(reply)||sequencing.test(asked)||sequencing.test(reply))&&!specificScene))return '';
 const zh=/[\u4e00-\u9fff]/.test(asked);
 const note=unavailable?(zh?'部分档案未返回，未采用原始回答。':'Some records were unavailable. The draft answer was replaced.'):'';
 const missingPrior=priorStudy&&!view.pairs.some(p=>p.year===2023);
 const prior=missingPrior?(zh?'缺少 2023 年配对记录，无法比较两次事件的先后顺序。':'No matched 2023 pair was returned. The two events cannot be compared.'):'';
 const explanation=view.pairs.length===2&&view.comparison.length===3
  ?(zh?'两个事件的采样顺序相反，单凭时间无法推断水从哪里来。':'The peaks switch order. Timing alone cannot establish which way the water moved.'):'';
 return [(zh?'应用核对 · 仅据本轮档案计算':'App calculation · current receipts only'),note,prior,explanation,evidenceText(view)].filter(Boolean).join('\n\n');
}
