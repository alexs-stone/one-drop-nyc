// Only the production investigator's bundled module uses this local fetch binding.
// The host page, standalone archives and the upstream source tree are untouched.
// The runtime still reads, validates and consumes the actual three Responses.
import {recordTransfers,transferKey} from './transfer.mjs';

export function discoveryTransport(sites, send, Bridge) {
  const transfers=recordTransfers(send);
  const standby=new Set();
  const parallel=new Map(),caseFiles=new Map();
  const peers = new Map(sites.map(site => [new URL(site.origin).host, site]));
  const active = new Map();
  const readers = new Map();
  // Pre-connect a new execution frame only after the approved catalog is
  // validated. Overlap its handshake with archive planning, never a data read.
  const prepared=new Map();
  let run;
  let recovered = new Set();
  const metadataRetries = new Set();
  const registrations = new Map();

  function frame(site, alternate=standby.has(site.id)) {
    const path='/bridge/action-bridge.html'+(alternate?'?standby=1':'');
    const client = new Bridge(site.origin + path, site.name);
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
    const ready = connect(owner, false, 10000);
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
    transfers.clear(id);
    if(id)caseFiles.delete(id);else caseFiles.clear();
    for(const key of prepared.keys())if(!id||key===id)discard(key);
    for (const [controller,key] of readers) if (!id || key===id) controller.abort();
    for (const job of active.values()) if (!id || job.site.id === id) stop(job, false);
  }
  function bind(engine, approved, lifecycle = window, preview, onRecover, allowTransfer) {
    let turn;
    engine.trace.addEventListener('event', ({detail: span}) => {
      if (span.kind === 'run' && (span.phase === 'start' || span.phase === 'end')) {
        if (span.phase === 'end' && span.id !== run) return;
        run=span.phase==='start'?span.id:null;
        recovered = new Set();
        metadataRetries.clear();
        transfers.clear();
        parallel.clear();caseFiles.clear();
        standby.clear();
        for(const key of prepared.keys())discard(key);
        for (const controller of readers.keys()) controller.abort();
        for (const job of active.values()) if (span.phase === 'start' || job.turn === span.id) stop(job, false);
        if (span.phase === 'start') {
          turn = span.id;
          // The SDK caches remote sessions. Refresh only our own execution
          // closure, never mutate the entry held by a previously prepared plan.
          for(const [ref,owned] of registrations){
            if(engine.actions.entries.get(ref)!==owned.entry){registrations.delete(ref);continue}
            owned.entry={...owned.entry,execute:reader(owned.site,approved,onRecover,owned.supportsTransfer,owned.supportsCase)};
            engine.actions.entries.set(ref,owned.entry);
          }
        }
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
        active.set(site.origin, {site, turn, registry:engine.actions, preview, onRecover, allowTransfer, spans: new Set([span.id]), approved, controller: new AbortController(), pending: new Map()});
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
    const primary = entry?.owner ?? frame(site);
    let owner = primary, spare, timer;
    const close = () => {
      clearTimeout(timer);
      primary.close();
      spare?.close();
      owner.close();
    };

    async function handshake() {
      const ready = entry?.ready ?? connect(primary, false, 10000);
      if (turn == null || budget.has(site.id)) return ready;
      // A slow connection may be about to finish. Race only the empty
      // handshakes. Neither frame gets a request until the loser is disposed.
      const first = ready.then(() => primary);
      // The approved four-site guide can spend a few seconds on a slow
      // catalog before the remaining read/analysis budget disappears.
      const separate=operation==='catalog'&&parallel.has(site.id);
      const slow = new Promise(resolve => {timer=setTimeout(resolve,separate?2750:4500)});
      try {
        if (await Promise.race([first.catch(() => null),slow])) return;
        check();
        if (budget.has(site.id)) return await ready;
        budget.add(site.id);
        onRecover?.(site.id, operation, turn);
        check();
        // A second navigation to the exact same URL can queue behind the
        // stalled first request. Use a separate cache key for the empty
        // standby catalog, then reuse only the winning shell for execution.
        spare = frame(site,separate);
        const other = connect(spare, false, 10000).then(() => spare);
        try {
          owner = await Promise.any([first,other]);
        } catch (e) {
          throw e.errors?.[1] ?? e;
        }
        (owner === primary ? spare : primary).close();
        check();
        if(separate&&owner===spare)standby.add(site.id);
      } finally {clearTimeout(timer)}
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
        await handshake();
      } catch (error) {
        check();
        if (operation !== 'catalog') throw error;
        owner = frame(site);
        return await connect(owner,true,12000,sendRequest);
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

  function reader(site, approved, onRecover, supportsTransfer, supportsCase) {
    const generation = recovered;
    return async (args,{requestId,signal,slyData})=>{
      if(!run || generation!==recovered || signal?.aborted || !approved(site.id))
        throw Error('Archive permission ended.');
      const controller=new AbortController();
      readers.set(controller,site.id);
      try{
        const cancel=signal?AbortSignal.any([controller.signal,signal]):controller.signal;
        const data={...slyData};
        delete data[transferKey];delete data.dropCaseV1;
        if(parallel.has(site.id)){
          const scope=parallel.get(site.id);
          if(scope==='ny'){
            if(!supportsTransfer||Object.keys(args).length)throw Error('Archive transfer not supported.');
            const text=await transfers.take(site,run,cancel);
            if(!text||generation!==recovered||cancel.aborted||!approved(site.id))
              throw Error('Archive transfer expired.');
            data[transferKey]=text;
          }else{
            if(Object.keys(args).length!==1||!Object.hasOwn(args,'caseId')||args.caseId!==scope||!caseFiles.has(site.id))
              throw Error('Wrong or expired city transfer.');
            const file=caseFiles.get(site.id);
            caseFiles.delete(site.id);
            // A missing header or older action uses the regular publisher GET.
            // An invalid supplied file must fail verification, never retry.
            if(supportsCase&&file!==null)data.dropCaseV1=file;
          }
        }
        return await exchange(site,approved,cancel,'execute',onRecover,{name:'read_record',args,requestId,slyData:data});
      }finally{readers.delete(controller)}
    };
  }
  // Only restart a failed, anonymous public metadata GET. Never replay
  // actions, records or provider traffic. Each public file may retry once per turn, independently of the iframe.
  async function metadata(job, url, options) {
    const budget = recovered;
    const file = url;
    for (let attempt=0; ; attempt++) {
      const deadline=new AbortController();
      const timer=setTimeout(()=>deadline.abort(new DOMException('Metadata timeout','TimeoutError')),attempt?5500:10000);
      const signal=AbortSignal.any([options.signal,deadline.signal]);
      let response;
      try {
        response=await send(url,{...options,priority:'high',signal});
        if(![408,502,503,504].includes(response.status)){
          // Keep the deadline through the body of these small static files.
          // Give the SDK the untouched original Response for validation.
          if(response.ok)await response.clone().arrayBuffer();
          if(options.signal.aborted || budget!==recovered || !job.approved(job.site.id))
            throw Error('Archive permission ended.');
          deadline.signal.throwIfAborted();
          return response;
        }
      } catch (error) {
        if(options.signal.aborted)throw error;
        if(!deadline.signal.aborted&&!(error instanceof TypeError || error.name==='TimeoutError'))throw error;
        response=undefined;
      } finally {clearTimeout(timer)}
      if(options.signal.aborted || !job.approved(job.site.id) || budget!==recovered)
        throw Error('Archive permission ended.');
      if(!job.turn || job.turn!==run || metadataRetries.has(file)){
        if(response)return response;
        throw Error('Archive metadata unavailable.');
      }
      metadataRetries.add(file);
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
      const transferScope=Bridge&&job.registry&&job.turn&&job.turn===run&&job.site.integrity&&job.allowTransfer?.(job.site.id);
      if(transferScope===true||transferScope==='ny'||transferScope==='hk'){
        if(transferScope===true||transferScope==='ny')transfers.begin(job.site,run);
        else options.cache='no-store';
        parallel.set(job.site.id,transferScope===true?'ny':transferScope);
      }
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
        // This is untrusted transport. Only the publisher's action can turn
        // these bytes into a receipt for this grant, turn and exact case.
        if(transferScope==='hk'){
          if(job.turn!==run||job.controller.signal.aborted||!job.approved(job.site.id))throw Error('City transfer expired.');
          const file=response.headers.get('X-One-Drop-Case');
          if(file!==null&&(!file||file.length>1800))throw Error('Invalid city file.');
          caseFiles.set(job.site.id,file);
        }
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
          const supportsTransfer=definition.slyData?.reads?.includes(transferKey)===true;
          const supportsCase=definition.slyData?.reads?.includes('dropCaseV1')===true;
          const ref=registry.register(scope,definition,reader(job.site,job.approved,job.onRecover,supportsTransfer,supportsCase));
          const entry=registry.entries?.get(ref);
          if(entry)registrations.set(ref,{entry,site:job.site,supportsTransfer,supportsCase});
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
