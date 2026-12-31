import {test} from 'node:test';
import assert from 'node:assert/strict';
import {originOf,validate} from './peer.mjs';
import {readFileSync} from 'node:fs';
test('only public-style HTTPS origins without credentials or paths',()=>{
 for(const host of ['http://archive.org','https://example.org/x','https://127.1','https://[::1]','https://example.local','https://x:y@example.org','https://localhost','https://example.org?x'])
  assert.throws(()=>originOf(host));
 assert.equal(originOf('https://example.org/'),'https://example.org');
});
test('reject unrelated sensors, units, dates and nonphysical inputs',()=>{
 const v=JSON.parse(readFileSync(new URL('../archive-kit/comparison.json',import.meta.url)));
 assert.equal(validate(v),42.29);
 for(const x of [{unit:'m'},{date:'2024-09-20'},{sensor:'other'},{peak:null},{peak:-1},{peak:Infinity}])assert.throws(()=>validate({...v,...x}));
});
