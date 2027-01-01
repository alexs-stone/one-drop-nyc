// Explicit contradictions in this educational case, not a general fact checker.
// Check assertions individually. A disclaimer elsewhere cannot cure an assertion.
const cause = /\b(?:backflow|backwash|backed up|reverse flow|tidal|tides?|bay|coastal|surge|drains?|drainage|pipes?|sewers?|inlets?|clog\w*|block\w*|obstruct\w*|rain(?:fall)?|downpour|precipitation|storm)\b/i;
const attribution = /\b(?:caus(?:e[ds]?|ing)|trigger(?:ed|s)?|drove|led to|due to|because(?: of)?|driven by|responsible for|results? of|result(?:ed|s) (?:from|in)|explains?|culprit|primarily|mainly|most likely|dominant|ruled? out|rules out)\b/i;
const chineseCause = /倒灌|倒流|回流|海湾|潮汐|潮位|海水|高潮|下雨|无雨|堵塞|堵住|堵了|堵死|淤堵|降雨|雨量|暴雨|大雨|排水/;
const limitation = /\b(?:no (?:\w+ ){0,2}(?:proof|evidence|way)|insufficient|inconclusive|unproven|unknown|uncertain|unable|too (?:coarse|sparse)|whether)\b|\b(?:cannot|could not|can't|couldn't|doesn't|don't|didn't|isn't|wasn't|not|never)\s+(?:(?:conclusively|definitively|necessarily|yet|directly|the|a|been)\s+)*(?:prove|confirm|establish|demonstrate|infer|determine|rule out|mean|imply|show|cause[ds]?|responsible|due to|blocked|clogged|occur|happen|travel time|transit time)\b/i;
const chineseLimitation = /无法|没有证据|尚不清楚|并非|未知|是否|(?:不能|不足以|未能|尚未|难以|不|未)(?:据此|直接|明确|完全)*(?:证明|证实|确定|判断|推断|排除|代表|等于|表明)/;
// Keep hypothetical antecedents and model scope with the statement they qualify.
const conditional = /^(?:if\b|even if\b|assuming\b|suppos(?:e|ing)\b|假设|假如|如果|若)|\s(?:if|assuming)\b[^,，]*$|(?:模拟|模型)中|\b(?:in|under) (?:this|the|a) (?:simulation|model)\b/i;
const question = /^(?:was|were|is|are|did|does|do|could|can|would|what|why|how)\b.*\?$|(?:吗|么)[?？]?$/i;

function assertion(clause) {
  const s = clause.trim();
  if (!s || conditional.test(s) || question.test(s)) return false;
  if (limitation.test(s) || chineseLimitation.test(s)) return false;
  if (/\b(?:may|might|could|possibly|perhaps|potentially|hypothetically|hypothesis|hypothetical)\b|\b(?:possible|potential|plausible)\s+(?:cause|factor|explanation|scenario|route)\b/i.test(s) ||
      /可能(?:是|由|导致|造成|发生|存在|有|的)|或许|也许|假说|猜测/.test(s.replace(/很可能/g, ''))) return false;

  if (chineseCause.test(s) &&
      /主因|所致|所造成|归咎于|主要(?:由|是|因为)|(?:是|正是)?因为|由于|导致|造成|引发|的结果|源于|归因|引起|很可能|排除|发生了倒灌|(?:排水口|雨水口|管道|格栅)(?:已经|确实|被)?(?:堵了|堵住了|堵塞了)|(?:证明|证实|确定).*(?:倒灌|倒流|回流|堵塞)|(?:海水|水流|洪水|积水).*(?:经由|通过|沿着).*(?:排水|管道|街)/.test(s)) return true;
  if (/(?:当地|街口|街角|本地|那条街|当地街道).{0,6}(?:没(?:有)?下雨|无雨|没有降雨)/.test(s) ||
      (/\d+(?:\.\d+)?\s*(?:秒|分钟)/.test(s) && /传播时间|水流时间|水.*(?:到达|抵达|流到|流入)/.test(s))) return true;

  return /\b(?:street|block|neighbou?rhood|corner|beach 84th)\b.*\b(?:stayed|remained|was|is)\s+(?:completely |entirely )?dry\b|(?:街区|街道|当地|街口).{0,10}(?:完全干燥|没有降水|没下雨|滴雨未下)/i.test(s) ||
    (cause.test(s) && attribution.test(s)) ||
    /\b(?:prov(?:e[ds]?|ing)|confirm(?:s|ed)?|establish(?:es|ed)?|demonstrat(?:e[sd]?))\b.*\b(?:backflow|backwash|reverse flow|(?:blocked|clogged) (?:drains?|inlets?|pipes?|grates?))\b/i.test(s) ||
    /\b(?:backflow (?:occurred|happened)|(?:drain|inlet|grate|pipe)s? (?:was|were|is|are) (?:definitely |clearly )?(?:clogged|blocked)|(?:no|zero) rain(?:fall)? (?:fell )?(?:here|locally|on (?:the |this )?(?:street|beach)|at (?:the |this )?(?:street|corner|beach))|did not rain (?:here|locally))\b/i.test(s) ||
    /\b(?:water|flow)\b.*\b(?:flowed|ran|came|moved|traveled|travelled|backed up)\b.*\b(?:from|through|via|out of)\b.*\b(?:bay|drains?|pipes?|sewers?|inlets?)\b/i.test(s) ||
    (/\b\d+(?:\.\d+)?\s*(?:s\b|secs?\b|seconds?\b|minutes?\b)/i.test(s) &&
      /\b(?:travel time|transit time|flow time|water (?:took|traveled|travelled|reached|arrived|got to|flowed))\b/i.test(s));
}

export function unsafeClaim(text) {
  const plain = String(text ?? '').normalize('NFKC').replace(/[*_\x60]/g, '').replace(/’/g, "'")
    // Preserve the subject and predicate around an aside that excludes an alternative.
    .replace(/[,，—–(]\s*(?:not\s+(?!just\b|only\b|merely\b)|而非)[^,，—–()\n]+[,，—–)]/gi, ' ')
    .replace(/\bnot\s+(?:just|only|merely)\b|不仅仅?|不只是/g, '');
  return plain.split(/(?<=[。!?！？;；])|\.(?!\d)|\n+|\b(?:but|yet|however|although|though|nevertheless|whereas|despite)\b|但是|然而|可是|不过|但|尽管|虽然/i)
    .some(sentence => {
      const s = sentence.replace(/^[\s,，:：—–]+/, '');
      if (conditional.test(s) || question.test(s)) return false;
      return assertion(s) || s.split(/[,，:：—–]|\band\b|同时/i).some(assertion);
    });
}
const fields = {
  beforeCm:'starting depth',afterCm:'new depth',referenceCm:'storm baseline',
  deltaFromReferenceCm:'change from the storm baseline',deltaFromPriorCm:'change from the last setting',
  referenceDepthCm:'storm baseline', website_undo_scene:'Undo',website_set_scene:'Adjust scene',
  website_read_scene:'Read scene',website_compare_scene:'Compare scenes',nearestInlet:'nearest inlet',
  selectedChange:'selected cell', matchesReferenceExceptDrain:'only drainage differs from the storm baseline',
  onlyDrainChanged:'only drainage changed',caseId:'case'
};
export function cleanAnswer(text) {
  return text.replace(/\s*\(`?(?:website_undo_scene|beforeCm|afterCm|referenceCm|matchesReferenceExceptDrain is true|onlyDrainChanged is true)`?\)/g,'')
    .replace(/`?\b(?:selectedChange\.)?([a-zA-Z_]+)\b`?/g,(full,key)=>Object.hasOwn(fields,key)?fields[key]:full);
}
// This wrapper applies to the host's chat only. Keep the engine's next turn
// consistent with the visible answer, without changing the vendor runtime.
export function reviewAnswers(engine, currentEvidence=()=>[], missingBay=()=>false, report=()=>'', takeReading=()=>null ) {
  const run = engine.runTurn.bind(engine);
  engine.runTurn = async (question, options) => {
    // Capture the displayed attachment once for this turn, independently of
    // the editable prompt and browser undo history.
    const reading=takeReading();
    const result = await run(reading?reading.label+'. '+question:question,options);
    if (!result) return result;
    // A missing record may be restated in other units or words. Never try to
    // redact just known numeric spellings. Build this reply from receipts only.
    const stale = missingBay();
    const receiptAnswer=report(question,cleanAnswer(result.text||''));
    const extra=reading?.report();
    if (!stale && !result.text && !receiptAnswer && !extra) return result;
    const blocked = unsafeClaim(result.text);
    let text = cleanAnswer(result.text || '');
    if (stale) {
      const limitation = /[\u4e00-\u9fff]/.test(question)
        ? '本轮未取得海湾记录，无法核实海湾峰值或两个峰值的时间差。'
        : 'The Water archive was unavailable for this question. I cannot verify the bay peak or the gap between the samples.';
      text = [limitation,...currentEvidence()].join('\n\n');
    } else if (receiptAnswer) {
      text=receiptAnswer;
    } else if (blocked) {
      const message = /[\u4e00-\u9fff]/.test(question)
        ? '证据核对 · 已隐藏超出记录范围的归因。现有记录无法确定积水主因、倒灌路径或管道是否堵塞。时间差也不等于水流传播时间。'
        : 'Evidence check · A causal claim was withheld. These records cannot establish a main cause, a backflow route or a blocked drain. Sample timing cannot establish travel time.';
      text = [message,...currentEvidence()].join('\n\n');
    }
    if(extra&&!stale){
      // Never let model prose override the attachment verdict. Retain
      // bounded inspection steps and separately scoped model starting depths.
      const next=text.split(/(?<=[。！？!?])\s*|(?<=\.)\s+|\n/).map(s=>s.trim()).filter(s=>
        /^(?:(?:check|inspect|request|review|verify) (?:the )?(?:original (?:files?|records?)|coverage times?|timestamps?|sample windows?|sampling windows?|calibration)|(?:请)?(?:核对|检查|索取)(?:原始记录|原始文件|时间戳|采样窗口|校准记录))[.。]?$/i.test(s)||
        /^(?:模拟起点(?:是|为)|(?:my |the )?simulation starts at )\s*\d+(?:\.\d+)?\s*(?:cm|厘米)[.。]?$/i.test(s)&&/模拟|simulation/i.test(question));
      text=[extra,...next,...currentEvidence()].join('\n\n');
    }
    if (!stale && !blocked && !receiptAnswer && !extra && text === result.text) return result;
    // The presentation, if any, is a validated runtime object. Keep its metadata
    // in history while replacing only the leading answer text.
    const last = engine.history.at(-1);
    if(stale||blocked||receiptAnswer||extra){
      if(last?.role==='assistant')last.content=text;
      return {...result,text,presentation:null,privateData:null};
    }
    if (last?.role === 'assistant' && last.content.startsWith(result.text)) last.content = text + last.content.slice(result.text.length);
    return {...result,text};
  };
}
