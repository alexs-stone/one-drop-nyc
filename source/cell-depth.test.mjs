import { test } from "node:test";
import assert from "node:assert/strict";
import { cellDepth } from "./cell-depth.mjs";

test("returns rounded depths and change for 0 / 44.2 / 44.4", () => {
  assert.deepEqual(cellDepth(0, 44.2, 44.4), {
    beforeCm: 0,
    referenceCm: 44.2,
    afterCm: 44.4,
    deltaFromReferenceCm: 0.2,
  });
});

test("preserves a nonzero prior depth", () => {
  assert.deepEqual(cellDepth(12.3, 44.2, 44.4), {
    beforeCm: 12.3,
    referenceCm: 44.2,
    afterCm: 44.4,
    deltaFromReferenceCm: 0.2,
  });
});

test("returns zero change when after equals reference", () => {
  assert.deepEqual(cellDepth(0, 44.2, 44.2), {
    beforeCm: 0,
    referenceCm: 44.2,
    afterCm: 44.2,
    deltaFromReferenceCm: 0,
  });
});

test("returns a negative change", () => {
  assert.deepEqual(cellDepth(0, 44.4, 44.2), {
    beforeCm: 0,
    referenceCm: 44.4,
    afterCm: 44.2,
    deltaFromReferenceCm: -0.2,
  });
});

test("rounds each depth before computing the change", () => {
  assert.deepEqual(cellDepth(1.26, 10.24, 10.36), {
    beforeCm: 1.3,
    referenceCm: 10.2,
    afterCm: 10.4,
    deltaFromReferenceCm: 0.2,
  });
});

test("does not return negative zero for a rounded zero change", () => {
  const result = cellDepth(0, 1.04, 1.03);

  assert.equal(result.deltaFromReferenceCm, 0);
  assert.equal(Object.is(result.deltaFromReferenceCm, -0), false);
});

test("rejects invalid model depths in each position", () => {
  for (const n of [-1, NaN, Infinity, -Infinity, "0", null, undefined]) {
    for (const data of [[n, 1, 2], [0, n, 2], [0, 1, n]]) {
      assert.throws(() => cellDepth(...data), RangeError);
    }
  }
});
