const bridgePages = new Set(['/bridge/action-bridge', '/bridge/action-bridge.html']);
const bridgeFiles = new Set([
  '/runtime/action-bridge.js',
  '/record.js',
  '/bridge/agent-manifest.json',
  '/bridge/bridge-actions.js',
]);

export function bridgeTiming(row) {
  // A fixed guide requests approvals before the first analyst runs.
  const start = row.guideStartMs ?? row.calls.find(call => call.turn === 1)?.ms;
  const answer = row.answers[0]?.ms;
  if (!Number.isFinite(start) || !Number.isFinite(answer) || answer < start) {
    throw new RangeError('Invalid first-turn observation window');
  }

  const sites = new Map();
  for (const { id, permit, ms } of row.decisions) {
    if (permit !== true || ms < start || ms > answer) continue;
    if (!Number.isFinite(ms) || sites.has(id)) {
      throw new RangeError('Invalid first-turn approval');
    }
    sites.set(id, { consentMs: ms, frames: [], records: 0, active: null });
  }

  let count = 0;
  for (const resource of row.resources) {
    const { id, file, at, end, status, error, method = 'GET' } = resource;
    if (method !== 'GET' || at < start || at > answer) continue;
    if (!Number.isFinite(at)) throw new RangeError('Invalid resource arrival');
    const site = sites.get(id);
    if (!site) throw new RangeError(`Unapproved site: ${id}`);
    if (at < site.consentMs) throw new RangeError(`Contact before consent: ${id}`);
    count++;

    if (file === '/record.json') {
      site.records++;
      site.active = null;
      continue;
    }
    if (bridgePages.has(file)) {
      site.active = { fileCount: 0, start: at, end: at, complete: true };
      site.frames.push(site.active);
    } else if (!bridgeFiles.has(file)) {
      continue;
    }

    const frame = site.active;
    if (!frame) continue;
    frame.fileCount++;
    frame.start = Math.min(frame.start, at);
    if (status === 200 && !error && Number.isFinite(end) && end >= at && end <= answer) {
      frame.end = Math.max(frame.end, end);
    } else {
      frame.complete = false;
    }
  }

  const perSite = Object.fromEntries(Array.from(sites, ([id, { frames, records }]) => [
    id,
    {
      frames: frames.map(frame => ({
        fileCount: frame.fileCount,
        spanMs: frame.complete ? frame.end - frame.start : null,
      })),
      records,
    },
  ]));
  return { count, perSite };
}
