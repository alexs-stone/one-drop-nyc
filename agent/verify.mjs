// Check an already running instance. No API key is passed to any check.
import {fileURLToPath} from 'node:url';
import {existsSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {reader,origins} from './origins.mjs';
const checker=process.argv[2]&&resolve(process.argv[2]);
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const queue=join(process.env.HOME||'','.t3/bin/t3-cpu');
const env=Object.fromEntries(['HOME','PATH','TMPDIR','T3_CPU_QUEUE','LANG'].filter(n=>process.env[n]).map(n=>[n,process.env[n]]));
function run(args){
 const q=env.T3_CPU_QUEUE&&existsSync(queue);
 const r=spawnSync(q?queue:process.execPath,q?['run','--',process.execPath,...args]:args,{encoding:'utf8',env});
 if(r.status!==0)throw Error((r.stderr||r.stdout||String(r.error)).slice(-1400));
 return r.stdout;
}
const report=[];
for(const [id,origin] of Object.entries(origins)){
 const manifest=await (await fetch(origin+'/agent-manifest.json')).json();
 const network=manifest.networks[0].name;
 const check=run(['agent/vendor/scripts/check_partner.mjs',origin+'/'+network,...(id==='lab'?[]:['--origin',reader])]);
 const outcome=check.split('\n').find(s=>s.startsWith('OK:'));
 assert(outcome,check);report.push(check);console.log(outcome);
 for(const path of ['/.well-known/nsdeploy.json','/.well-known/nsdeploy-agent.json','/agent-mcp.json','/links.json']){
  const r=await fetch(origin+path);assert(r.ok);assert.equal(r.headers.get('access-control-allow-origin'),'*');await r.json();
 }
 for(const path of ['/agent/build.mjs','/agent/origins.mjs','/source/app.js','/source/map-input/records.json','/serve.mjs','/.env','/runtime/%2e%2e%2fserve.mjs']){
  assert.equal((await fetch(origin+path)).status,404);
 }
 if(!checker)continue;
 const args=[checker,origin+'/','--local-site','--scripted-only','--json'];
 if(process.env.CHROME_BIN)args.push('--chrome',process.env.CHROME_BIN);
 const raw=run(args),result=JSON.parse(raw);
 assert.equal(result.result,'PASS');assert(!result.page.real_request.made);
 for(const code of ['P1','P3','P6',...(id==='lab'?['P5']:[])])assert.equal(result.checks.find(c=>c.code===code).status,'pass');
 writeFileSync('conformance/'+id+'-check.json',raw);
 console.log(id,result.result,result.page.chrome,'scripted only');
}
writeFileSync('conformance/partners.txt',report.join('\n'));
