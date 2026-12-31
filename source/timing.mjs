export function timings(row) {
  const fail = (message) => { throw new RangeError(`Invalid timing trace: ${message}`); };
  const finite = (value) => typeof value === 'number' && Number.isFinite(value);
  if (!row || !Array.isArray(row.calls) || !Array.isArray(row.answers) || !Array.isArray(row.decisions) || !Array.isArray(row.resources)) {
    fail('expected calls, answers, decisions, and resources arrays');
  }

  const calls = row.calls.filter((call) => call?.turn === 1);
  if (calls.length === 0 || !row.answers[0] || !finite(row.answers[0].ms)) fail('missing first-turn call or answer');
  const start = calls[0].ms;
  if (!finite(start)) fail('invalid first call time');
  for (const call of calls) {
    if (!finite(call.ms) || !finite(call.end) || call.end < call.ms) fail('invalid call interval');
    if (call.ms < start) fail('call starts before the initial call');
  }
  calls.sort((a, b) => a.ms - b.ms || a.end - b.end);

  const answer = row.answers[0].ms;
  const models = calls.filter((call) => call.archive !== true);
  if (models.length < 2) fail('at least two non-archive calls are required');
  const firstModel = models[0];
  const lastModel = models[models.length - 1];
  const phase1End = firstModel.end;
  const phase2Start = lastModel.ms;
  if (answer < start || phase1End < start || phase2Start < phase1End || answer < phase2Start) {
    fail('phase boundaries are out of order');
  }
  if (calls.some((call) => call.ms < start || call.end > answer)) fail('call lies outside first-turn answer interval');
  if (models.some((call, index) => index > 0 && call.ms < models[index - 1].end)) fail('non-archive calls overlap');

  const approved = new Map();
  for (const decision of row.decisions) {
    if (decision?.permit !== true || decision.ms > answer) continue;
    if (typeof decision.id !== 'string' || !decision.id || !finite(decision.ms)) fail('invalid approved decision');
    if (approved.has(decision.id)) fail('duplicate approved id');
    if (decision.ms < start) fail('approved decision lies outside first-turn answer interval');
    approved.set(decision.id, decision.ms);
  }

  // Measure wall time, not the sum of overlapping download durations.
  const perSite = {};
  const delivered = [];
  for (const [id, consentMs] of approved) {
    const files = row.resources.filter(r => r.id === id && r.at <= answer);
    for (const r of files) {
      if (!finite(r.at) || r.at < consentMs) fail('invalid arrival or contact before consent');
      if (r.end != null && (!finite(r.end) || r.end < r.at)) fail('invalid resource interval');
    }
    const ok = r => r.status === 200 && !r.error && finite(r.end) && r.end <= answer;
    const metadata = files.filter(r => /^\/(agent-manifest|links|[a-z_]+\.network)\.json$/.test(r.file));
    const record = files.find(r => r.file === '/record.json' && ok(r));
    if (record) delivered.push(record.end);
    Object.defineProperty(perSite, id, {enumerable:true, value:{
      metadataMs: metadata.length === 3 && new Set(metadata.map(r=>r.file)).size === 3 && metadata.every(ok)
        ? Math.max(...metadata.map(r=>r.end)) - Math.min(...metadata.map(r=>r.at)) : null,
      recordMs: record ? record.end - record.at : null
    }});
  }
  // This is transport completion, not validation or the first visible UI update.
  const deliveredMs = approved.size && delivered.length === approved.size ? Math.max(...delivered) - start : null;

  const archives = calls.filter((call) => call.archive === true);
  const points = [];
  for (const call of archives) {
    if (call.ms === call.end) continue;
    points.push([call.ms, 1], [call.end, -1]);
  }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]); // End (-1) before start (+1): half-open intervals.
  let active = 0;
  let peak = 0;
  for (const [, delta] of points) {
    active += delta;
    peak = Math.max(peak, active);
  }

  return {
    elapsedMs: answer - start,
    planningMs: phase1End - start,
    archivesMs: phase2Start - phase1End,
    synthesisMs: answer - phase2Start,
    peak,
    deliveredMs,
    perSite,
  };
}
