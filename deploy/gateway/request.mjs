import origins from '../prod-origins.json' with { type: 'json' };

const sites = new Set(Object.values(origins));
const provider = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const limit = 96 * 1024;
const encoder = new TextEncoder();

async function clientId(ip, secret) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode('onedrop-client-v1:' + ip));
  return Array.from(new Uint8Array(digest).slice(0, 16), n => n.toString(16).padStart(2, '0')).join('');
}

async function readRequest(req) {
  if (!req.body || Number(req.headers.get('content-length')) > limit) return null;
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let body = '', length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) { await reader.cancel(); return null; }
    body += decoder.decode(value, { stream: true });
  }
  return JSON.parse(body + decoder.decode());
}

function modelRequest(data) {
  if (!data || data.model !== 'models/gemini-3.8-flash' || data.stream !== true) return null;
  const { messages, tools } = data;
  if (!Array.isArray(messages) || messages.length < 2 || messages.length > 64 ||
      messages[0]?.role !== 'system' || typeof messages[0].content !== 'string' ||
      !/You (guide One Drop’s New York flood investigation|guide three historical flood investigations|are the (City Records|Water|Atmosphere|Infrastructure) archivist)\./.test(messages[0].content) ||
      !messages.some(m => m?.role === 'user')) return null;

  const clean = [];
  for (const [i, m] of messages.entries()) {
    if (!m || (i && !['assistant', 'user', 'tool'].includes(m.role))) return null;
    if (!(typeof m.content === 'string' || (m.content === null && m.role === 'assistant'))) return null;
    const msg = { role: m.role, content: m.content };
    if (m.role === 'tool') {
      if (typeof m.tool_call_id !== 'string' || typeof m.name !== 'string') return null;
      msg.tool_call_id = m.tool_call_id;
      msg.name = m.name;
    }
    if (m.role === 'assistant' && m.tool_calls) {
      if (!Array.isArray(m.tool_calls) || !m.tool_calls.every(c => c?.type === 'function' &&
        typeof c.id === 'string' && typeof c.function?.name === 'string' &&
        typeof c.function.arguments === 'string')) return null;
      msg.tool_calls = m.tool_calls.map(({ id, type, function: fn, extra_content }) => {
        const call = { id, type, function: { name: fn.name, arguments: fn.arguments } };
        // Gemini requires the original signature on the round trip following a tool call.
        const signature = extra_content?.google?.thought_signature;
        if (typeof signature === 'string') call.extra_content = { google: { thought_signature: signature } };
        return call;
      });
    }
    clean.push(msg);
  }
  // Gemini counts reasoning against the completion budget. Keep room for the actual answer.
  const body = { model: data.model, messages: clean, stream: true, max_tokens: 4096, reasoning_effort: 'low', n: 1 };
  if (tools) {
    if (!Array.isArray(tools) || tools.length > 24 || !tools.every(t => t?.type === 'function' &&
      typeof t.function?.name === 'string' && typeof t.function.parameters === 'object')) return null;
    body.tools = tools.map(t => ({ type: 'function', function: {
      name: t.function.name, description: t.function.description, parameters: t.function.parameters
    } }));
    body.tool_choice = 'auto';
  }
  return body;
}

export async function gateway(req, secret, take, send, quotaMode = 'limited') {
  const url = new URL(req.url);
  const origin = req.headers.get('Origin');
  if (url.pathname !== '/v1/chat/completions' || url.search) return new Response(null, { status: 404 });
  if (!sites.has(origin)) return new Response(null, { status: 403 });
  const cors = {
    'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', 'Content-Type': 'text/plain; charset=utf-8',
  };
  const reply = (status, text, extra) => new Response(text, { status, headers: { ...cors, ...extra } });
  if (req.method === 'OPTIONS') return reply(204, null, {
    'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '600',
  });
  if (req.method !== 'POST') return reply(405, 'POST required.');
  if (req.headers.has('authorization') || req.headers.has('x-goog-api-key') ||
      req.headers.has('x-api-key') || req.headers.has('content-encoding') ||
      !/^application\/json(?:;|$)/i.test(req.headers.get('content-type') || '')) return reply(400, 'Invalid request.');
  const unavailable = 'Guest AI is unavailable. Use the evidence below or add your own key in AI model settings.';
  if (!secret) return reply(503, unavailable);
  let payload;
  try { payload = modelRequest(await readRequest(req)); } catch { payload = null; }
  if (!payload) return reply(400, 'Unsupported or oversized request. Start a new chat with a shorter question.');
  try {
    if (!['limited','judging'].includes(quotaMode)) return reply(503, unavailable);
    if (quotaMode === 'limited') {
      const ip = req.headers.get('CF-Connecting-IP');
      if (!ip) return reply(503, unavailable);
      const quota = await take(await clientId(ip, secret));
      if (!quota.allowed) return reply(429,
        'Guest limit reached. Read the archives without AI, or try again in ' + Math.ceil(quota.retryAfter / 60) + ' min or use your own key.',
        { 'Retry-After': String(quota.retryAfter) });
    }
    const result = await send(provider, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(45000),
      headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!result.ok || !result.headers.get('content-type')?.includes('text/event-stream')) {
      await result.body?.cancel();
      return result.status === 429 ? reply(429, 'Gemini is at capacity. Read the archives without AI or use your own key.')
        : reply(502, unavailable);
    }
    return reply(200, result.body, { 'Content-Type': 'text/event-stream; charset=utf-8' });
  } catch { return reply(503, unavailable); }
}
