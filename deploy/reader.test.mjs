import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createReader} from '../archive-kit/reader/client.mjs';
const root='https://lab.example/open/v1/';
const kit=createReader(root,async(u,init)=>{
 assert(u.href.startsWith(root));assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');
 return new Response(readFileSync(new URL('../dist/lab'+u.pathname,import.meta.url)));
});
test('standalone four-tool kit reproduces the public record without a model',async()=>{
 const {records}=await kit.get_flood_evidence();
 assert.equal(records.street.points.length,52);assert.equal(records.bay.points.length,51);
 assert.deepEqual((await kit.compare_peak_times()).pairs.map(p=>p.deltaSeconds),[-76,805]);
 assert.equal((await kit.test_sample_sensitivity({station:'street',time:'10:28:44'})).trial.deltaSeconds,868);
 assert.equal((await kit.test_sample_sensitivity({station:'bay',time:'10:30:00'})).trial.deltaSeconds,284);
 await assert.rejects(()=>kit.test_sample_sensitivity({station:'street',time:'10:30:00'}));
 assert.match(readFileSync('dist/lab/_headers','utf8'),/\/open\/v1\/\*\n  Access-Control-Allow-Origin: \*/);
});
test('static drainage lookup uses identical reference storm for all 94 cells',async()=>{
 const {referenceCm,afterCm,deltaFromReferenceCm}=await kit.compare_drainage_scenario({cell:82,time:'10:54',drain:30});
 assert.deepEqual([referenceCm,afterCm,deltaFromReferenceCm],[44.2,44.4,0.2]);
 for(let drain=0;drain<=150;drain+=5)assert(Number.isFinite((await kit.compare_drainage_scenario({cell:94,time:'13:30',drain})).afterCm));
 for(const delta of [{time:'13:31'},{cell:0},{drain:99},{drain:'../'}])await assert.rejects(()=>kit.compare_drainage_scenario({time:'10:54',cell:2,drain:65,...delta}));
});
