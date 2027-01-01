// Only the production investigator's bundled module uses this local fetch binding.
// The host page, standalone archives and the upstream source tree are untouched.
// The runtime still reads, validates and consumes the actual three Responses.
export function discoveryTransport(sites, send, Bridge) {
  const peers = new Map(sites.map(site => [new URL(site.origin).host, site]));
  const active = new Map();
  const readers = new Map();
  // Pre-connect a new execution frame only after the approved catalog is
  // validated. Overlap its handshake with archive planning, never a data read.
  const prepared=new Map();
  let run;
  let recovered = new Set();

  function frame(site) {
    const client = new Bridge(site.origin + '/bridge/action-bridge.html', site.name);
    const lifetime = new AbortController();
    return {
      client,
      signal: lifetime.signal,
      close() {
        if (lifetime.signal.aborted) return;
        lifetime.abort();
        client.dispose();
      }
    };
  }

  async function connect(owner, popup, timeout, afterConnect) {
    const deadline = new AbortController();
    const signal = AbortSignal.any([owner.signal, deadline.signal]);
    const message = popup ? 'Archive manual window timed out.' : 'Archive bridge handshake timed out.';
    const timer = setTimeout(() => deadline.abort(Error(message)), timeout);
    let abort;
    try {
      signal.throwIfAborted();
      const interrupted = new Promise((_, reject) => {
        abort = () => reject(signal.reason);
        signal.addEventListener('abort', abort, {once:true});
      });
      const connecting = (async () => {
        await owner.client.connect(popup, signal);
        signal.throwIfAborted();
        return afterConnect?.();
      })();
      const result = await Promise.race([interrupted, connecting]);
      signal.throwIfAborted();
      return result;
    } catch (error) {
      owner.close();
      throw error;
    } finally {
      clearTimeout(timer);
      if (abort) signal.removeEventListener('abort', abort);
    }
  }

  function discard(id) {
    const entry = prepared.get(id);
    if (!entry) return;
    prepared.delete(id);
    entry.owner.close();
  }

  function prepare(job) {
    const {site,turn,approved} = job;
    if (!turn || turn !== run || job.controller.signal.aborted ||
        !approved(site.id) || prepared.has(site.id)) return;
    const owner = frame(site);
    const ready = connect(owner, false, 4500);
    // Keep a failed handshake available for the reader to recover on demand.
    ready.catch(() => {});
    prepared.set(site.id, {owner, turn, ready});
  }
  function stop(job, finished = true) {
    job.controller.abort();
    job.pending.clear();
    if (finished) active.delete(job.site.origin);
  }
  function cancel(event) {
    const id = event.type === 'drop:withdraw' ? event.detail : event.type === 'drop:case-remove' ? event.detail.key : null;
    for(const key of prepared.keys())if(!id||key===id)discard(key);
    for (const [controller,key] of readers) if (!id || key===id) controller.abort();
    for (const job of active.values()) if (!id || job.site.id === id) stop(job, false);
  }
  function bind(engine, approved, lifecycle = window, preview, onRecover) {
    let turn;
    engine.trace.addEventListener('event', ({detail: span}) => {
      if (span.kind === 'run' && (span.phase === 'start' || span.phase === 'end')) {
        if (span.phase === 'end' && span.id !== run) return;
        run=span.phase==='start'?span.id:null;
        recovered = new Set();
        for(const key of prepared.keys())discard(key);
        for (const controller of readers.keys()) controller.abort();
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
        active.set(site.origin, {site, turn, registry:engine.actions, preview, onRecover, spans: new Set([span.id]), approved, controller: new AbortController(), pending: new Map()});
      } else if (span.phase === 'end' && prior?.spans.delete(span.id) && !prior.spans.size) {
        stop(prior);
      }
    });
    for (const event of ['pagehide','drop:city','drop:withdraw','drop:case-remove']) {
      lifecycle.addEventListener(event, cancel);
    }
  }
  async function exchange(site, approved, signal, operation, onRecover, payload) {
    const turn = run;
    const budget = recovered;
    const check = () => {
      if (signal.aborted || budget !== recovered || !approved(site.id))
        throw Error('Archive permission ended.');
    };
    check();
    const entry = operation === 'execute' ? prepared.get(site.id) : null;
    if (entry && entry.turn !== turn) throw Error('Archive permission ended.');
    if (entry) prepared.delete(site.id);
    let owner = entry?.owner ?? frame(site);
    const close = () => owner.close();

    async function reconnect(popup, timeout, afterConnect) {
      check();
      owner = frame(site);
      return connect(owner, popup, timeout, afterConnect);
    }

    async function sendRequest() {
      check();
      const result = await owner.client.request(operation, payload);
      check();
      return result;
    }

    signal.addEventListener('abort', close, {once:true});
    try {
      try {
        await (entry ? entry.ready : connect(owner, false, 4500));
      } catch (error) {
        check();
        let failed = true;
        let failure = error;
        if (turn != null && !budget.has(site.id)) {
          budget.add(site.id);
          onRecover?.(site.id, operation, turn);
          try {
            await reconnect(false, 10000);
            failed = false;
          } catch (retryError) {
            check();
            failure = retryError;
          }
        }
        if (failed) {
          if (operation !== 'catalog') throw failure;
          return await reconnect(true, 12000, sendRequest);
        }
      }
      return await sendRequest();
    } catch (error) {
      check();
      throw error;
    } finally {
      signal.removeEventListener('abort', close);
      close();
    }
  }

  function reader(site, approved, onRecover) {
    return async (args,{requestId,signal,slyData})=>{
      const controller=new AbortController();
      readers.set(controller,site.id);
      try{
        const cancel=signal?AbortSignal.any([controller.signal,signal]):controller.signal;
        return await exchange(site,approved,cancel,'execute',onRecover,{name:'read_record',args,requestId,slyData:slyData||{}});
      }finally{readers.delete(controller)}
    };
  }
  // Only restart a failed, anonymous public metadata GET. Never replay
  // actions, records or provider traffic. Share the single retry with frames.
  async function metadata(job, url, options) {
    const budget = recovered;
    for (let attempt=0; ; attempt++) {
      const deadline=new AbortController();
      const timer=setTimeout(()=>deadline.abort(new DOMException('Metadata timeout','TimeoutError')),attempt?10000:5500);
      const signal=AbortSignal.any([options.signal,deadline.signal]);
      let response;
      try {
        response=await send(url,{...options,priority:'high',signal});
        if(![408,502,503,504].includes(response.status))return response;
      } catch (error) {
        if(options.signal.aborted || !(error instanceof TypeError || error.name==='TimeoutError'))throw error;
      } finally {clearTimeout(timer)}
      if(options.signal.aborted || !job.approved(job.site.id) || budget!==recovered)
        throw Error('Archive permission ended.');
      if(!job.turn || job.turn!==run || budget.has(job.site.id)){
        if(response)return response;
        throw Error('Archive metadata unavailable.');
      }
      budget.add(job.site.id);
      response?.body?.cancel().catch(()=>{});
      job.onRecover?.(job.site.id,'metadata',run);
      if(options.signal.aborted || !job.approved(job.site.id) || budget!==recovered)
        throw Error('Archive permission ended.');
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
      const manifest = metadata(job,input,options);
      for (const file of [network, '/links.json']) {
        const task = metadata(job,u.origin + file, file === network ? options : {...options,cache:'no-store'});
        // A later step may never run if the manifest fails. Retain the original
        // rejection for the caller, without an unhandled rejection on cancellation.
        task.catch(() => {});
        job.pending.set(file, task);
      }
      if (!Bridge || !job.registry) return manifest;
      // The four archive bridge paths are fixed at build time. Start only the
      // official read-only catalog handshake under the approved discovery.
      // Its registry coalesces the runtime's own load for the same scope.
      // No action, record, user text or model call is sent by this step.
      const scope = {base:u.origin,network:job.site.name};
      const bridge = './bridge/action-bridge.html';
      const key = scope.base+'::'+scope.network;
      const registry = job.registry;
      // Only metadata is eligible for reuse. Never cache a grant or a read.
      const catalog = registry.remoteLoads?.has(key) ? null :
        exchange(job.site,job.approved,job.controller.signal,'catalog',job.onRecover);
      catalog?.catch(()=>{});
      return manifest.then(async response=>{
        if (!response.ok) return response;
        const data = await response.clone().json();
        const entry = data.networks?.find(n=>n.name===scope.network);
        if (entry?.hocon !== './'+scope.network+'.network.json' || data.actions?.bridge !== bridge ||
            data.actions.version !== 1 || data.actions.agentTools?.length !== 1 ||
            data.actions.agentTools[0] !== 'read_record') throw Error('Unexpected archive definition.');
        // A release-matched public sample can be shown while the SDK loads
        // the bridge. It is never a receipt, an action argument or an answer.
        if(job.site.preview&&job.turn===run&&!job.controller.signal.aborted&&job.approved(job.site.id)&&
           response.headers.get('X-One-Drop-Sample')===job.site.preview)
          job.preview?.(job.site.id,job.site.preview,job.turn);
        // Join here so a failed handshake cannot trigger a second discovery.
        // Keep the original Response for the vendor's own policy checks.
        const definitions=await catalog;
        if(job.controller.signal.aborted||!job.approved(job.site.id))throw Error('Archive permission ended.');
        if(catalog && !registry.remoteLoads?.has(key)){
          const definition=definitions?.[0];
          if(!Array.isArray(definitions)||definitions.length!==1||definition?.name!=='read_record'||
             definition.effect!=='read'||definition.availability!=='bridge')
            throw Error('Unexpected archive catalog.');
          // The bridge itself filters callerOrigins before sending the catalog
          // and checks it again when executing. The wire format omits that list.
          registry.register(scope,definition,reader(job.site,job.approved,job.onRecover));
          // Reuse the SDK's successful load for this exact origin and network.
          (registry.remoteLoads??=new Map()).set(key,Promise.resolve());
          registry.onChange?.();
        }
        prepare(job);
        return response;
      });
    }
    const task = job.pending.get(u.pathname);
    if (!task) return send(input, init);
    job.pending.delete(u.pathname);
    return task;
  }
  return {request, bind};
}
