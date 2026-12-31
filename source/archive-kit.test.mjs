import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generate,summarize} from '../archive-kit/generate.mjs';
import {validate} from './peer.mjs';
const input=new URL('../archive-kit/synthetic.json',import.meta.url);
test('independent kit generates a conflict without overwriting previous data',async t=>{
 const root=await mkdtemp(join(tmpdir(),'archive-check-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const dest=join(root,'standalone');
 await generate(input,dest);
 const read=async file=>JSON.parse(await readFile(join(dest,file),'utf8'));
 assert.deepEqual(await read('.well-known/one-drop.json'),{format:'one-drop/1',path:'/comparison.json'});
 assert.equal(validate(await read('comparison.json')),39.5);
 await assert.rejects(generate(input,dest),{code:'EEXIST'});
});
test('unrelated and ambiguous input rejected before publication',async()=>{
 const [row]=JSON.parse(await readFile(input,'utf8'));
 for(const patch of [{at:'2023-09-29T24:00:00-04:00'},{at:'2023-09-29T09:00:00Z'},{at:'2024-09-20T08:00:00-04:00'},{cm:'1'},{cm:-1},{cm:1001},{cm:NaN},{sensor:'other'}])assert.throws(()=>summarize([{...row,...patch}]));
 for(const rows of [[],[row,row],[null],{}])assert.throws(()=>summarize(rows));
});
