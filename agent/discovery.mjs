// Only the production investigator's bundled module uses this local fetch binding.
// The host page, standalone archives and the upstream source tree are untouched.
// The runtime still reads, validates and consumes the actual three Responses.
export function discoveryTransport(sites, send) {
  const peers = new Map(sites.map(site => [new URL(site.origin).host, site]));
  const active = new Map();
  function stop(job, finished = true) {
    job.controller.abort();
    job.pending.clear();
    if (finished) active.delete(job.site.origin);
  }
  function cancel(event) {
    const id = event.type === 'drop:withdraw' ? event.detail : event.type === 'drop:case-remove' ? event.detail.key : null;
    for (const job of active.values()) if (!id || job.site.id === id) stop(job, false);
  }
  function bind(engine, approved, lifecycle = window) {
    let turn;
    engine.trace.addEventListener('event', ({detail: span}) => {
      if (span.kind === 'run' && (span.phase === 'start' || span.phase === 'end')) {
        for (const job of active.values()) if (span.phase === 'start' || job.turn === span.id) stop(job, false);
        if (span.phase === 'start') turn = span.id;
      }
      if (span.kind !== 'remote_fetch') return;
      const site = peers.get(span.peerOrigin);
      if (!site || span.url !== site.origin + '/' + site.name) return;
      const prior = active.get(site.origin);
      if (span.phase === 'start' && prior) {
        // A bare fetch URL has no span id. Reject overlapping discoveries
        // of this origin until both close, in either order.
        if (!prior.spans.has(span.id)) {
          prior.spans.add(span.id);
          stop(prior, false);
        }
      } else if (span.phase === 'start' && approved(site.id)) {
        active.set(site.origin, {site, turn, spans: new Set([span.id]), approved, controller: new AbortController(), pending: new Map()});
      } else if (span.phase === 'end' && prior?.spans.delete(span.id) && !prior.spans.size) {
        stop(prior);
      }
    });
    for (const event of ['pagehide','drop:city','drop:withdraw','drop:case-remove']) {
      lifecycle.addEventListener(event, cancel);
    }
  }
  function request(input, init) {
    // The runtime uses string URLs, GET and credentials:omit for these files.
    // Never touch action calls, records, headers, provider traffic or Request objects.
    if (!active.size || typeof input !== 'string' || !input.startsWith('https://') ||
        init?.credentials !== 'omit' || Object.keys(init).some(k => k !== 'credentials' && k !== 'cache')) {
      return send(input, init);
    }
    const u = new URL(input);
    const job = active.get(u.origin);
    if (!job || u.search || u.hash || u.username || u.password) return send(input, init);
    const network = '/' + job.site.name + '.network.json';
    if (!['/agent-manifest.json', network, '/links.json'].includes(u.pathname) ||
        init.cache !== (u.pathname === '/links.json' ? 'no-store' : undefined)) return send(input, init);
    if (job.controller.signal.aborted || !job.approved(job.site.id)) return Promise.reject(new Error('Archive permission ended.'));
    const options = {credentials:'omit', redirect:'error', signal:job.controller.signal};
    if (u.pathname === '/agent-manifest.json' && !job.started) {
      job.started = true;
      const manifest = send(input, options);
      for (const file of [network, '/links.json']) {
        const task = send(u.origin + file, file === network ? options : {...options,cache:'no-store'});
        // A later step may never run if the manifest fails. Retain the original
        // rejection for the caller, without an unhandled rejection on cancellation.
        task.catch(() => {});
        job.pending.set(file, task);
      }
      return manifest;
    }
    const task = job.pending.get(u.pathname);
    if (!task) return send(input, init);
    job.pending.delete(u.pathname);
    return task;
  }
  return {request, bind};
}
