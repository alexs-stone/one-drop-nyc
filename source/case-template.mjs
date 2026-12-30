// Compare local, already approved records without contacting any origin.
export function comparePeaks(street, gauge) {
 function peak(series) {
  if(!series?.source || !series.unit || !Array.isArray(series.samples) || !series.samples.length)
   throw new TypeError('Provide a source, unit and timestamped samples');
  let previous=-Infinity, best;
  for(const [iso,value] of series.samples){
   const ms=Date.parse(iso);
   if(!/(Z|[+-]\d\d:\d\d)$/.test(iso)||!Number.isFinite(ms)||ms<=previous||!Number.isFinite(value))
    throw new TypeError('Use strictly increasing timestamps with UTC offsets and finite values');
   previous=ms;
   if(!best||best.value<value)best={ms,iso,value,unit:series.unit,source:series.source};
  }
  return best;
 }
 const a=peak(street),b=peak(gauge);
 return {street:a,gauge:b,absoluteGapSeconds:Math.abs(a.ms-b.ms)/1000,
   limitation:'Sample timing alone cannot establish causation or flow direction.'};
}
