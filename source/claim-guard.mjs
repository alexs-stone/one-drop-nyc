// Explicit contradictions in this educational case, not a general fact checker.
// Check assertions individually. A disclaimer elsewhere cannot cure an assertion.
const cause = /\b(?:backflow|backwash|backed up|reverse flow|tidal|tides?|bay|coastal|surge|drains?|drainage|pipes?|sewers?|inlets?|clog\w*|block\w*|obstruct\w*|rain(?:fall)?|downpour|precipitation|storm)\b/i;
const attribution = /\b(?:caus(?:e[ds]?|ing)|trigger(?:ed|s)?|drove|led to|due to|driven by|responsible for|result(?:ed|s) (?:from|in)|explains?|proved?|proves|confirm(?:s|ed)?|establish(?:es|ed)?|demonstrat(?:e[sd]?)|culprit|primarily|mainly|most likely|dominant|ruled? out|rules out)\b/i;
const denied = /\b(?:no (?:direct |clear |conclusive )?(?:proof|evidence|way)|not|never|cannot|can't|couldn't|doesn't|don't|didn't|isn't|wasn't|insufficient|unable|inconclusive|unproven|unknown|too (?:coarse|sparse)|neither|whether|uncertain)\b/i;
const chineseCause = /倒灌|倒流|回流|海湾|潮汐|潮位|海水|高潮|下雨|无雨|堵塞|堵住|堵了|堵死|淤堵|降雨|雨量|暴雨|大雨|排水/;
const chineseDeny = /不能|不能够|无法|不足以|并非|没有证据|不证明|不代表|不等于|未能|未证实|不能据此|不可|难以|不能排除|尚不|并不|是否|不清楚|未知|不能确定/;
function assertion(clause) {
  const s = clause.trim();
  if (!s || /[?？]$/.test(s)) return false;
  if (chineseCause.test(s) || /76\s*秒/.test(s)) {
    if (chineseDeny.test(s) || /假设|假如|如果|模拟中|模型中/.test(s)) return false;
    if (chineseCause.test(s) && /主因|主要|导致|造成|引发|证明|证实|确定|必然|肯定|排除|源于|归因|引起|就是|确实|很可能|发生了倒灌|雨水口堵了/.test(s)) return true;
    if (/(?:当地|街口|街角|本地|那条街|当地街道).{0,6}(?:没(?:有)?下雨|无雨|没有降雨)/.test(s) || /76\s*秒.{0,10}(?:传播时间|水流时间|流到)|(?:传播时间|水流时间|流到).{0,10}76\s*秒/.test(s)) return true;
  }
  if (/\bdid not rain (?:here|locally)\b/i.test(s) && !/cannot|could not|whether|does not/i.test(s)) return true;
  if (denied.test(s) || /^(?:if |assuming |suppose |in (?:this|the) (?:simulation|model)\b)/i.test(s)) return false;
  const measured = /(?:confirm(?:s|ed)?|establish(?:es|ed)?)\s+(?:the )?(?:[0-9]|a trace|an? (?:daily|hourly|observed|sampled)|that .*?recorded|the (?:presence|existence|location) of)/i;
  if (measured.test(s) && !/caus|led to|backflow|block|clog|primary/i.test(s)) return false;
  return (cause.test(s) && attribution.test(s)) ||
    /\b(?:backflow (?:occurred|happened)|(?:drain|inlet|grate|pipe)s? (?:was|were|is|are) (?:definitely |clearly )?(?:clogged|blocked)|(?:no|zero) rain(?:fall)? (?:fell )?(?:here|locally|on (?:the |this )?(?:street|beach)|at (?:the |this )?(?:street|corner|beach))|(?:it )?did not rain (?:here|locally))\b/i.test(s) ||
    /(?:76\s*(?:s\b|seconds?).{0,32}(?:travel time|transit time|flow time)|(?:travel time|transit time|water (?:took|traveled|travelled)).{0,32}76\s*(?:s\b|seconds?))/i.test(s);
}
export function unsafeClaim(text) {
  const plain = String(text ?? '').normalize('NFKC').replace(/[*_`]/g,'').replace(/’/g,"'");
  return plain.split(/(?<=[.!?。！？;；,])\s*|\n+|\s*(?:,?\s*\b(?:but|yet|however|although|though|even if|nevertheless|whereas|despite|and)\b[, ]*|但是|然而|可是|不过|同时|但|尽管|虽然)\s*/i)
    .some(assertion);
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
export function reviewAnswers(engine, currentEvidence=()=>[], missingBay=()=>false) {
  const run = engine.runTurn.bind(engine);
  engine.runTurn = async (question, options) => {
    const result = await run(question,options);
    if (!result) return result;
    // A missing record may be restated in other units or words. Never try to
    // redact just known numeric spellings. Build this reply from receipts only.
    const stale = missingBay();
    if (!stale && !result.text) return result;
    const blocked = unsafeClaim(result.text);
    let text = cleanAnswer(result.text || '');
    if (stale) {
      const limitation = /[\u4e00-\u9fff]/.test(question)
        ? '本轮未取得海湾记录，无法核实海湾峰值或两个峰值的时间差。'
        : 'The Water archive was unavailable for this question. I cannot verify the bay peak or the gap between the samples.';
      text = [limitation,...currentEvidence()].join('\n\n');
    } else if (blocked) {
      const message = /[\u4e00-\u9fff]/.test(question)
        ? '证据核对 · 已隐藏超出记录范围的归因。现有记录无法确定积水主因、倒灌路径或管道是否堵塞。时间差也不等于水流传播时间。'
        : 'Evidence check · A causal claim was withheld. These records cannot establish a main cause, a backflow route or a blocked drain. Sample timing cannot establish travel time.';
      text = [message,...currentEvidence()].join('\n\n');
    }
    if (!stale && text === result.text) return result;
    // The presentation, if any, is a validated runtime object. Keep its metadata
    // in history while replacing only the leading answer text.
    const last = engine.history.at(-1);
    if(stale||blocked){
      if(last?.role==='assistant')last.content=text;
      return {...result,text,presentation:null,privateData:null};
    }
    if (last?.role === 'assistant' && last.content.startsWith(result.text)) last.content = text + last.content.slice(result.text.length);
    return {...result,text};
  };
}
