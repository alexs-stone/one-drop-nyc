// This page belongs only to the project-owned example, never to partner data.
const page=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>One Drop · Sample gauge</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f5ee;color:#103f40;font:16px/1.55 system-ui,sans-serif}main{margin:0 auto;padding:28px 24px 56px;max-width:840px}header,footer,section{display:flex;gap:18px;align-items:center;justify-content:space-between;flex-wrap:wrap}header,footer{border-bottom:1px solid #b8cfca;padding-bottom:16px}header b{font:30px Georgia;letter-spacing:-1.6px}header span{background:#ffe9c4;color:#714006;border-radius:20px;padding:6px 14px;font-size:14px}
h1{font:clamp(41px,8vw,70px)/1.05 Georgia;letter-spacing:-.045em;margin:48px 0 16px;max-width:640px}
p{max-width:650px;margin:0 0 22px}section{gap:12px;align-items:stretch;margin:28px 0}article{flex:1 1 265px;padding:20px 24px;background:#fff;border:1px solid #c7d9d4;border-radius:18px}article b{font-size:14px}article strong{display:block;font:42px Georgia;margin:12px 0;color:#006e72}article small{display:block;color:#436466;font-size:14px}
a{color:#006566;text-underline-offset:3px}a.go{display:inline-block;background:#085956;color:white;border-radius:30px;padding:13px 20px;text-decoration:none;font-weight:600}footer{border:0;border-top:1px solid #b8cfca;margin-top:36px;padding-top:18px;font-size:14px}details{margin-top:23px}summary{font-weight:600;cursor:pointer}details p{margin:10px 0;font-size:15px}
</style></head>
<body><main>
<header><b>One Drop</b><span>Project demo · Synthetic data</span></header>
<h1>What if two gauges disagree?</h1>
<p>One Drop runs this read-only example on a separate site. Its invented readings let you test a disagreement without altering the original records. This site has no independent operator or live sensors.</p>
<section aria-label="Two synthetic examples">
<article><b>Beach 84th · 29 Sep 2023</b><strong>39.5 cm</strong><small>Same sensor ID as the Queens archive. Check the saved 42.29 cm reading and investigate the conflict.</small></article>
<article><b>GBLIV-7 · 1 Jul 2025</b><strong>18.2 cm</strong><small>Fictional station on a different day. Its reading gives context only. The two depths cannot be compared directly.</small></article>
</section>
<a class="go" href="https://onedrop-nyc.pages.dev/?example=gauge">Try the comparison in One Drop ↗</a>
<details open><summary>How it works</summary><p>Choose Discover to inspect the Agent Card. Allow read requests one sampled maximum. To involve AI, prepare a comparison and review the attached reading before sending. Reading this demo alone never contacts a model.</p></details>
<footer><a href="/.well-known/agent-card.json">Inspect Agent Card</a><a href="https://github.com/alexs-stone/one-drop-nyc/tree/main/archive-kit/agent">Run your own agent ↗</a></footer>
</main></body></html>`;
export function example(request,respond){
 if(new URL(request.url).pathname!=='/'||!['GET','HEAD'].includes(request.method))return respond(request);
 return new Response(request.method==='HEAD'?null:page,{headers:{
  'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
 }});
}
