import test from 'node:test';
import assert from 'node:assert/strict';
import { gateway } from './request.mjs';
import origins from '../prod-origins.json' with { type: 'json' };

const target = 'https://guest.example/v1/chat/completions';
const sample = {
  model: 'models/gemini-3.8-flash', stream: true,
  messages: [{ role: 'system', content: 'You guide One Drop’s New York flood investigation.' },
    { role: 'user', content: 'What sources are in the collection?' }],
};
const make = (body = sample, headers = {}, url = target) => new Request(url, {
  method: 'POST', body: JSON.stringify(body),
  headers: { Origin: origins.lab, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.3', ...headers },
});
const allowed = async () => ({ allowed: true, retryAfter: 0 });
const secret = 'only-in-the-service';
const sse = () => new Response('data: [DONE]\n\n', { headers: { 'Content-Type': 'text/event-stream' } });

test('only the five published sites can preflight a guest chat', async () => {
  for (const origin of Object.values(origins)) {
    const r = await gateway(new Request(target, { method: 'OPTIONS', headers: { origin } }));
    assert.equal(r.status, 204);
    assert.equal(r.headers.get('access-control-allow-origin'), origin);
    assert.equal(r.headers.get('access-control-allow-headers'), 'Content-Type');
  }
  for (const origin of ['null', 'https://unrelated.example', origins.lab + '.invalid']) {
    const r = await gateway(make(sample, { Origin: origin }));
    assert.equal(r.status, 403);
    assert.equal(r.headers.get('access-control-allow-origin'), null);
  }
});

test('reject unrelated operations, visitor credentials, media and bad bodies before spending', async () => {
  let attempts = 0;
  for (const req of [
    make(sample, {}, target + '?api_key=x'), make(sample, {}, target + '/other'),
    make(sample, { authorization: 'Bearer visitor' }), make(sample, { 'x-goog-api-key': 'visitor' }),
    make({ ...sample, model: 'other' }), make({ ...sample, messages: [{ role: 'user', content: 'hi' }] }),
    make({ ...sample, messages: [...sample.messages, { role: 'user', content: [{ type: 'image_url' }] }] }),
    make({ ...sample, extra: 'a'.repeat(100000) }), make({ ...sample, tools: [{ type: 'other' }] }),
  ]) {
    const res = await gateway(req, secret, () => attempts++, sse);
    assert([400,404].includes(res.status));
  }
  assert.equal(attempts, 0);
});

test('quota rejection, missing credential and storage failure never call the model', async () => {
  let sent = 0;
  const send = () => { sent++; return sse(); };
  const r = await gateway(make(), secret, () => ({ allowed: false, retryAfter: 121 }), send);
  assert.equal(r.status, 429);
  assert.equal(r.headers.get('retry-after'), '121');
  assert.equal((await gateway(make(), '', allowed, send)).status, 503);
  assert.equal((await gateway(make(), secret, () => { throw Error('down'); }, send)).status, 503);
  assert.equal(sent, 0);
});

test('the fixed destination receives only allowed fields and Gemini tool signatures survive', async () => {
  const sent = [];
  const tool = { type: 'function', function: { name: 'read', arguments: '{}' }, id: '1',
    extra_content: { google: { thought_signature: 'keep-this' } } };
  const r = await gateway(make({ ...sample, max_tokens: 999999, reasoning_effort: 'high', n: 20, arbitrary: 'ignored',
    messages: [...sample.messages, {role: 'assistant', content: null, tool_calls: [tool]},
      {role: 'tool', name: 'read', tool_call_id: '1', content: 'one result'}] }), secret,
    hash => { sent.push(hash); return allowed(); },
    (url, init) => { sent.push({ url, init }); return sse(); });
  assert.equal(r.status, 200);
  assert.match(sent[0], /^[0-9a-f]{32}$/);
  const { url, init } = sent[1];
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
  assert.equal(init.redirect, 'manual');
  assert.equal(init.headers.Authorization, 'Bearer ' + secret);
  const payload = JSON.parse(init.body);
  assert.deepEqual(payload.messages[2].tool_calls, [tool]);
  assert.equal(payload.n, 1);
  assert.equal(payload.max_tokens, 4096);
  assert.equal(payload.reasoning_effort, 'low');
  assert.equal(payload.arbitrary, undefined);
  assert.equal(r.headers.get('authorization'), null);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(await r.text(), 'data: [DONE]\n\n');
});

test('never relay upstream failures, redirects or private headers', async () => {
  for (const status of [200, 302, 401, 429, 500]) {
    const r = await gateway(make(), secret, allowed, () => new Response(secret,
      { status, headers: { 'Location': 'https://no.example', 'x-test': secret } }));
    assert.equal(r.status, status === 429 ? 429 : 502);
    assert.equal(r.headers.get('location'), null);
    assert.equal(r.headers.get('x-test'), null);
    assert(!(await r.text()).includes(secret));
  }
});

test('no quota bypass through client or server fields', async () => {
 const denied=()=>({allowed:false,retryAfter:60});
 assert.equal((await gateway(make({...sample,GUEST_QUOTA:'off'}),secret,denied,sse)).status,429);
 assert.equal((await gateway(make(),secret,allowed,sse,'off')).status,503);
});

test('judging mode lifts only the local budget, with explicit server configuration',async()=>{
 const reject=()=>{throw Error('unexpected budget lookup')};
 assert.equal((await gateway(make(),secret,reject,sse,'judging')).status,200);
 assert.equal((await gateway(make(),'',reject,sse,'judging')).status,503);
 assert.equal((await gateway(make({...sample,model:'invalid'}),secret,reject,sse,'judging')).status,400);
});
