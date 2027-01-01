export function summary(data) {
  const input = data && typeof data === 'object' ? data : {};
  const street = input.street && typeof input.street === 'object' ? input.street : null;
  const rain = input.rain && typeof input.rain === 'object' ? input.rain : null;
  const bay = input.bay && typeof input.bay === 'object' ? input.bay : null;
  const drain = input.drain && typeof input.drain === 'object' ? input.drain : null;

  const validNumber = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  const validTime = value => {
    if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(value)) return null;
    const [hours, minutes, seconds] = value.split(':').map(Number);
    return hours * 3600 + minutes * 60 + seconds;
  };

  const streetDepth = street && validNumber(street.peakCm) ? street.peakCm : null;
  const bayHeight = bay && validNumber(bay.highM) ? bay.highM : null;
  const streetSeconds = street ? validTime(street.time) : null;
  const baySeconds = bay ? validTime(bay.time) : null;
  const facts = [];
  let heading = 'Can we explain the flood?';
  if (streetDepth === null) {
    facts.push('A street record is needed to establish local flooding.');
  } else if (bayHeight === null || streetSeconds === null || baySeconds === null) {
    heading = 'The street record stands alone';
    facts.push('No timing comparison is possible without both dated peaks.');
  } else {
    const gap = Math.abs(streetSeconds - baySeconds);
    const span = [Math.floor(gap / 60) ? Math.floor(gap / 60) + ' min' : '', gap % 60 ? gap % 60 + ' s' : ''].filter(Boolean).join(' ');
    heading = '20 Sep 2024 · '+(gap ? 'Sample peaks ' + span + ' apart' : 'Same sample time');
    facts.push((gap ? (streetSeconds < baySeconds ? 'Street' : 'Bay') + ' peaked first in the records. ' : '') + 'Six-minute bay sampling cannot establish a travel time or a cause.');
  }
  if (rain?.trace === true) facts.push('A trace at JFK does not rule out rain here.');
  if (Number.isInteger(drain?.inlets) && drain.inlets >= 0) facts.push('Mapped inlets cannot prove a flow path.');
  const previous=[street,bay,rain].map(s=>s?.comparison);
  const [st,ba,ra]=previous;
  if(streetDepth!==null&&bayHeight!==null&&Number.isFinite(st?.value)&&Number.isFinite(ba?.value)&&Number.isFinite(ra?.mm)&&validTime(st.at)!==null&&validTime(ba.at)!==null&&streetSeconds!==null&&baySeconds!==null&&rain.trace){
    const gap=validTime(st.at)-validTime(ba.at);
    const comparison='29 Sep 2023 · '+ra.mm+' mm at JFK. Beach 84th peaked at '+st.value+' cm ('+st.at+'), '+Math.abs(gap)+' s '+(gap>0?'after':gap<0?'before':'apart from')+' the morning Inwood high ('+ba.value+' m NAVD88 at '+ba.at+'). On 20 Sep 2024 JFK reported only a trace, yet the street reached '+streetDepth+' cm. Daily airport rainfall cannot explain the difference on its own. Historical samples only. The simulator stays on 2024.';
    return {heading,detail:facts.join(' '),comparison};
  }
  return { heading, detail: facts.join(' ') };
}
