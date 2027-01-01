import assert from 'node:assert/strict';
import test from 'node:test';
import {nextCheck} from '../agent/journal.mjs';

test('recommendations are separate from the visible answer and history',()=>{
 for(const [token,id] of [['NEXT=timing (street and bay)','timing'],['NEXT=timing','timing'],
  ['**NEXT=Drainage** (inlet inventory)','drainage'],['- `next = rainfall`','rainfall']]){
  const r=nextCheck('Evidence.\r\n'+token);
  assert.equal(r.recommendation,id,token);
  assert.equal(r.clean,'Evidence.');
 }
});
test('no guest action comes from an unrecognized label or ordinary prose',()=>{
 const prose='Your draft mentioned NEXT=timing but the document did not.';
 assert.equal(nextCheck(prose).clean,prose);
 assert.equal(nextCheck(prose).recommendation,undefined);
 const r=nextCheck('Measured data.\nNEXT=delete\nVerify sources.');
 assert.equal(r.recommendation,undefined);
 assert.equal(nextCheck('NEXT=time_ing').recommendation,undefined);
 assert.equal(nextCheck('NEXT=drain_age').recommendation,undefined);
 assert.doesNotMatch(r.clean,/NEXT=/);
 assert.match(r.clean,/Measured data\.[\s\S]*Verify sources\./);
});
