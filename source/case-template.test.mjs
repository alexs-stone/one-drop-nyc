import test from 'node:test';
import assert from 'node:assert/strict';
import {comparePeaks} from './case-template.mjs';
test('two independent gauges retain their own units and explicit offsets',()=>{
 const street={unit:'cm',source:'A',samples:[['2024-09-20T10:28:44-04:00',56.01]]};
 const gauge={unit:'m NAVD88',source:'B',samples:[['2024-09-20T14:30:00Z',1.57886]]};
 const x=comparePeaks(street,gauge);
 assert.equal(x.absoluteGapSeconds,76);assert.equal(x.gauge.unit,gauge.unit);
 assert.throws(()=>comparePeaks(street,null));
 assert.throws(()=>comparePeaks(street,{...gauge,samples:[['2024-09-20T10:30:00',2]]}));
});
