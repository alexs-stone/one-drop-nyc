import assert from 'node:assert/strict';
import test from 'node:test';
import {gzipSync} from 'node:zlib';
import {packPoints,unpackPoints} from './mesh-codec.mjs';
import mesh from './mesh.json' with {type:'json'};

test('The browser decodes every water point exactly and reduces compressed size',()=>{
 const packed=packPoints(mesh.pts);
 assert.deepEqual(unpackPoints(packed),mesh.pts);
 assert.ok(gzipSync(packed).length<gzipSync(JSON.stringify(mesh.pts)).length*.75);
});
test('Column deltas survive both byte boundaries, reversals and empty data',()=>{
 const rows=[[-155,-111,0,0,0,65535],[100,144,255,255,255,0],[-155,-111,0,0,0,256]];
 assert.deepEqual(unpackPoints(packPoints(rows)),rows);
 assert.deepEqual(unpackPoints(packPoints([])),[]);
 for(const r of [[],[0,0,0,0,0,65536],[0,0,-1,0,0,0],[0,0,0,.01,0,0]])assert.throws(()=>packPoints([r]));
 assert.throws(()=>unpackPoints('AQ=='));
});
