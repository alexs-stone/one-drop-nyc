const labels = {
  street: /\b(?:street|beach(?: 84th)?|floodnet|city records|road(?:way)?|curb(?:side)?)\b|积水|水深|街道|街区|路面|路边|街面|街站|街头|街峰|街侧|路侧/,
  bay: /\b(?:bay|inwood|usgs|tide|tidal|navd\s*88)\b|海湾|湾站|湾区|湾峰|湾侧|湾水位|潮位|潮汐/,
  rain: /\b(?:jfk|airport|noaa|atmosphere|rain(?:fall|ed|ing)?|precipitation|trace)\b|机场|降雨|雨量|下雨|无雨|没雨/,
  drain: /\b(?:infrastructure|drains?|inlets?|catch basins?)\b|排水口|雨水口|进水口|排水井/,
};
const peak = /\b(?:peak(?:s|ed)?|max(?:imum)?|deepest|highest|topped out)\b|峰|最高|最大|最深/;
const early = /\b(?:before|earlier|leads?|led|first|followed by)\b|早于?|先于?|领先/;
const late = /\b(?:after|later|lags?|lagged|followed(?! by))\b|晚于?|迟于?|滞后/;
const simultaneous = /\bsimultaneous(?:ly)?\b|同时/;
const gap = /\b(?:apart|difference|gap|separated)\b|相差|时差|间隔/;
const trace = /\btrace\b|微量|痕量|迹量/;
const dry = /\b(?:no (?:measurable )?(?:rain(?:fall)?|precipitation)|did(?:n't| not) rain|dry|zero rain|no rain fell|none fell)\b|无雨|没(?:有)?下雨|未下雨|未降雨|无降雨|零降雨|没有降雨/;
const unsupported = /\d|[零〇一二两三四五六七八九十百千万]+\s*(?:厘米|公分|毫米|米|秒|分钟|小时|个|处)|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)[- ]+(?:mapped )?(?:c?m\b|mm\b|centimet|millimet|met(?:er|re)|seconds?|minutes?|hours?|drains?|inlets?|samples?)/;
const normalize = text => String(text ?? '').normalize('NFKC').toLowerCase().replace(/[−–]/g, '-');
const sources = text => Object.keys(labels).filter(key => labels[key].test(text));

function extract(text, pattern, parse) {
  const values = [];
  const rest = text.replace(pattern, (...match) => {
    values.push(parse(...match));
    return ' ';
  });
  return { values, rest };
}

function dates(text) {
  const full = extract(text,
    /(?<!\d)(20\d{2})\s*(?:[-/.]|年)\s*(\d{1,2})\s*(?:[-/.]|月)\s*(\d{1,2})(?:日|号)?|\bsep(?:t(?:ember)?)?\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b|\b(\d{1,2})\s+sep(?:t(?:ember)?)?\.?\s+(20\d{2})\b/g,
    (_, year, month, day, enDay, enYear, dayFirst, yearLast) =>
      [Number(year ?? enYear ?? yearLast), Number(month ?? 9), Number(day ?? enDay ?? dayFirst)]);
  const partial = extract(full.rest,
    /(?<![\d:.])(\d{1,2})\s*(?:月|\/)\s*(\d{1,2})(?:日|号)?|\bsep(?:t(?:ember)?)?\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/g,
    (_, month, day, enDay) => [null, Number(month ?? 9), Number(day ?? enDay)]);
  const years = extract(partial.rest, /(?<![\d.])(20\d{2})(?!\d|\.\d)(?:年)?/g,
    (_, year) => [Number(year), null, null]);
  return { rest: years.rest, values: [...full.values, ...partial.values, ...years.values] };
}

function inYear(dates, year) {
  return dates.every(([y, month, day]) =>
    (y === null || y === year) &&
    (month === null || (month === 9 && day === (year === 2024 ? 20 : 29))));
}

function seconds(time) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time ?? '')) return NaN;
  const [h, m, s] = time.split(':').map(Number);
  return h * 3600 + m * 60 + s;
}

function times(text) {
  return extract(text,
    /(?<!\d)(上午|下午|晚上|凌晨)?\s*(\d{1,2})(?::|点|时)\s*(\d{1,2})(?:(?::|分)\s*(\d{1,2})秒?|分)?\s*([ap]\.?m\b\.?)?(?!\d)/g,
    (_, period, hour, minute, second, meridiem) => {
      let h = Number(hour);
      if (period || meridiem) {
        if (h < 1 || h > 12) return NaN;
        h = h % 12 + (/下午|晚上|^p/.test(period ?? meridiem) ? 12 : 0);
      }
      const m = Number(minute);
      const s = Number(second ?? 0);
      return h < 24 && m < 60 && s < 60 ? h * 3600 + m * 60 + s : NaN;
    });
}

function quantities(text) {
  return extract(text,
    /(?<![\d.])([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*(?:-\s*)?(cm\b|centimet(?:er|re)s?\b|厘米|公分|mm\b|millimet(?:er|re)s?\b|毫米|m\b|met(?:er|re)s?\b|米|hours?\b|hrs?\b|小时|minutes?\b|mins?\b|分钟|分|seconds?\b|secs?\b|秒钟?|(?:个\s*)?(?:排水口|雨水口|进水口|排水井)|(?:mapped\s+)?(?:drains?|inlets?|catch basins?)\b|(?:个\s*)?(?:样本|读数|测点)|(?:samples?|readings?|points?)\b)/g,
    (_, number, unit) => {
      const kind = /^(?:cm|centimet|厘米|公分)/.test(unit) ? 'street'
        : /^(?:mm|millimet|毫米)/.test(unit) ? 'rain'
        : /^(?:m$|met|米)/.test(unit) ? 'bay'
        : /^(?:h|小时)/.test(unit) ? 'hour'
        : /^(?:min|分)/.test(unit) ? 'minute'
        : /^(?:sec|秒)/.test(unit) ? 'second'
        : /样本|读数|测点|samples?|readings?|points?/.test(unit) ? 'count' : 'drain';
      return { value: Number(number), kind };
    });
}

const durationUnits = { hour: 3600, minute: 60, second: 1 };

function water(record, year, max) {
  if (year === 2023) {
    const prior = record?.comparison;
    return prior ? [[prior.at, prior.value]] : [];
  }
  const points = Array.isArray(record?.points) ? record.points : [];
  if (!max) return points;
  const best = points.reduce((a, b) =>
    !a || b[1] > a[1] || (b[1] === a[1] && seconds(b[0]) < seconds(a[0])) ? b : a, null);
  return best ? [best] : [];
}

function verifyPair(clause, year, durations, measurements, clock, view) {
  const row = Array.isArray(view?.pairs) ? view.pairs.find(item => item?.year === year) : null;
  const [street] = water(view?.records?.street, year, true);
  const [bay] = water(view?.records?.bay, year, true);
  if (!row || !street || !bay || measurements.length || clock.length ||
      row.streetTime !== street[0] || row.bayTime !== bay[0] ||
      row.streetValue !== street[1] || row.bayValue !== bay[1]) return false;

  const delta = seconds(row.streetTime) - seconds(row.bayTime);
  if (!Number.isFinite(delta) || delta !== row.deltaSeconds) return false;
  const streetAt = clause.search(labels.street);
  const bayAt = clause.search(labels.bay);
  const between = streetAt < 0 || bayAt < 0 ? ''
    : clause.slice(Math.min(streetAt, bayAt), Math.max(streetAt, bayAt));
  const before = early.test(between);
  const after = late.test(between);
  const same = simultaneous.test(clause);
  const ordered = early.test(clause) || late.test(clause);
  const outside = between ? clause.replace(between, ' ') : clause;
  if (early.test(outside) || late.test(outside)) return false;
  if ((ordered && (before === after || Math.sign(delta) !==
      (streetAt < bayAt ? 1 : -1) * (before ? -1 : 1))) ||
      (same && delta !== 0) || (!ordered && !same && !durations.length) ||
      durations.some(({ value }) => value < 0)) return false;
  const units = new Set(durations.map(({ kind }) => kind));
  const total = durations.reduce((sum, { value, kind }) => sum + value * durationUnits[kind], 0);
  return !durations.length || (units.size === durations.length && total === Math.abs(delta));
}

function checkClause(clause, context, view) {
  const explicit = sources(clause);
  const date = dates(clause);
  const clock = times(date.rest.replace(/\bbeach\s*84(?:th)?\b|(?:海滩)?84(?:号)?街/g,' '));
  const { values, rest } = quantities(clock.rest.replace(/\bnavd\s*88\b/g, ' '));
  const durations = values.filter(({ kind }) => kind in durationUnits);
  const measurements = values.filter(({ kind }) => !(kind in durationUnits));
  const hasTrace = trace.test(clause);
  const hasDry = dry.test(clause) && !/cannot (?:exclude|rule out)|does not (?:mean|prove)|不能(?:证明|排除)|不代表/.test(clause);
  const hasOrder = early.test(clause) || late.test(clause) || simultaneous.test(clause) || gap.test(clause);
  const waterSources = explicit.filter(key => key === 'street' || key === 'bay');
  const relative = hasOrder && (waterSources.length === 2 || peak.test(clause) || (waterSources.length && (context.order || /(?:street|bay|街道|海湾).{0,20}(?:was first|came first|先到|先达)/.test(clause))));
  const pairedContext = context.sources.includes('street') && context.sources.includes('bay');
  const pair = (relative && waterSources.length > 0) || (hasOrder && (waterSources.length === 2 || (pairedContext && (peak.test(clause) || durations.length)))) ||
    (durations.length && (relative || peak.test(clause) || waterSources.length === 2 || pairedContext));
  const unitSources = [...new Set(measurements.map(({kind}) => kind).filter(kind => kind !== 'count'))];
  const source = pair ? 'pair' : explicit.length === 1 ? explicit[0]
    : explicit.length > 1 ? (hasDry || hasTrace ? 'rain' : 'unknown')
    : context.sources.length === 1 ? context.sources[0]
    : unitSources.length === 1 ? unitSources[0] : 'unknown';

  if (/\b(?:same (?:depth|reading|amount|on|as)|(?:was|is) the same|unchanged (?:peak|depth)|order (?:did not|didn't) (?:change|reverse))\b|两年相同|两次一样|顺序没有变化/.test(clause)) return 'unknown';
  if (!values.length && !clock.values.length && !unsupported.test(rest) &&
      !hasTrace && !hasDry && !relative && !pair &&
      !(date.values.length && (explicit.length || peak.test(clause) || !date.values.every(d=>[2023,2024].some(y=>inYear([d],y)))))) return 'ok';
  if (unsupported.test(rest) ||
      /\b(?:not|never|neither|isn't|wasn't|lga|ewr|laguardia|newark|central park|brooklyn|manhattan|hong kong|yorkshire|msl|ngvd\s*29|utc|gmt|est|pst|cst|pdt)\b|并非|不是|未达到|拉瓜迪亚|纽瓦克|中央公园/.test(clause))
    return source;

  const dateHints = date.values.length ? date.values : context.dates;
  if (date.values.length && context.dates.length &&
      ![2024,2023].some(y=>inYear(date.values,y)&&inYear(context.dates,y)) &&
      !context.both) return source;
  const eligible = [2024, 2023].filter(year => inYear(dateHints, year));
  const year = dateHints.length ? (eligible.length === 1 ? eligible[0] : null) : 2024;
  if (source === 'unknown' || year === null || hasDry) return hasDry ? 'rain' : source;
  if (source === 'pair')
    return verifyPair(clause, year, durations, measurements, clock.values, view) ? 'ok' : 'pair';

  const record = view?.records?.[source];
  if (!record || durations.length || relative ||
      measurements.some(({ kind }) => kind !== source && kind !== 'count')) return source;
  if (source === 'rain') {
    if (clock.values.length || explicit.some(key => key !== 'rain') ||
        /\b(?:neighbou?rhood|citywide|everywhere|local(?:ly)?|block|corner)\b/.test(clause)) return 'rain';
    if (year === 2024) return hasTrace && record.trace === true && !measurements.length ? 'ok' : 'rain';
    return !hasTrace && measurements.length === 1 && measurements[0].kind === 'rain' &&
      measurements[0].value === record.comparison?.mm ? 'ok' : 'rain';
  }
  if (source === 'drain') {
    const condition = /\b(?:working|operational|functioning|blocked|clogged|clear|broken|failed)\b|畅通|堵塞|正常运行|失效|损坏/;
    return !date.values.length && !hasTrace && !clock.values.length && measurements.length === 1 &&
      measurements[0].kind === 'drain' && Array.isArray(record.ids) &&
      measurements[0].value === record.ids.length && !condition.test(clause) ? 'ok' : 'drain';
  }

  const readings = measurements.filter(({ kind }) => kind === source);
  const counts = measurements.filter(({ kind }) => kind === 'count');
  if (hasTrace || readings.length > 1 || clock.values.length > 1 || counts.length > 1 ||
      counts.some(({ value }) => value !== (year === 2023 ? record.comparison?.n : record.points?.length)))
    return source;
  if (!clock.values.length && !readings.length) return counts.length ? 'ok' : source;
  return water(record, year, peak.test(clause) || context.max || !clock.values.length).some(([at, value]) =>
    Number.isFinite(value) && Number.isFinite(seconds(at)) &&
    (!readings.length || value === readings[0].value) &&
    (!clock.values.length || seconds(at) === clock.values[0])) ? 'ok' : source;
}

export function focusSources(question){
  return sources(normalize(question));
}

// Carry a date heading through its paragraph, never across chat turns.
export function yearOf(text) {
  const values=dates(normalize(text)).values;
  if(!values.length)return null;
  return [2024,2023].find(y=>inYear(values,y))??'ambiguous';
}
export function checkFact(sentence, question, view, inheritedYear) {
  let input = normalize(sentence).replace(/[*_\x60]/g,'');
  const cadence=/\b(?:six|6)[ -]minute (?:bay )?sampl(?:es|ing)\b|海湾每\s*[6六]\s*分钟采样(?:一次)?/;
  if (cadence.test(input) && !labels.street.test(input)) {
    const points=view.records.bay?.points;
    if(!points || points.length<2 || !points.slice(1).every(([t],i)=>seconds(t)-seconds(points[i][0])===360)) return 'bay';
    input=input.replace(cadence,'bay sampling');
  }
  const prompt = normalize(question);
  const hints=dates(prompt).values;
  const context = { sources: sources(prompt), dates: inheritedYear?[[inheritedYear,null,null]]:hints,
    max: peak.test(prompt), order:peak.test(prompt)||early.test(prompt)||late.test(prompt)||gap.test(prompt), both: /2023.*2024|2024.*2023|both (?:years|dates|events)|两场|两年/.test(prompt) };
  for (const clause of input.split(/\s*[;。！？]\s*/)) {
    const result = checkClause(clause, context, view);
    if (result !== 'ok') return result;
  }
  return 'ok';
}
