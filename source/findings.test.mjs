import assert from 'node:assert/strict';
import test from 'node:test';
import {modelOffset,peakTitle} from './findings.mjs';
test('sample placement uses the clock window without fabricating an outside endpoint',()=>{
 for(const t of ['08:29:59','13:30:01','08:59:60','08:60:00',null])assert.equal(modelOffset(t),null);
 assert.equal(modelOffset('08:30:00'),0);assert.equal(modelOffset('13:30:00'),300);
 assert.equal(modelOffset('08:42:00'),12);assert.equal(Math.round(modelOffset('10:28:44')),119);
});
test('a reversal requires complete events with strictly opposite signs',()=>{
 const first={year:2024,deltaSeconds:-76},second={year:2023,deltaSeconds:805};
 assert.match(peakTitle([first,second]),/reversed/);
 assert.match(peakTitle([first,{...second,deltaSeconds:-1}]),/held/);
 assert.match(peakTitle([first,{...second,deltaSeconds:0}]),/tie/);
 for(const rows of [[],[first],[first,first]])assert.equal(peakTitle(rows),'');
});
