import test from "node:test";
import assert from "node:assert/strict";
import { storageStep } from "./storage.mjs";

test("连续步骤守恒，吸收后分为截流和旁通", () => {
  let stored = 0;
  let totalInflow = 0;
  let totalOutflow = 0;
  for (const rain of [12, 24, 6]) {
    const result = storageStep({ rain, soak: 25, area: 1, capacity: 2, diversion: 50, stored });
    assert.equal(result.inflow, rain / 8);
    assert.equal(result.outflow, result.overflow + result.bypass);
    assert.equal(result.stored + result.outflow - stored, result.inflow);
    stored = result.stored;
    totalInflow += result.inflow;
    totalOutflow += result.outflow;
  }
  assert.equal(stored + totalOutflow, totalInflow);
});

test("零容量时尝试截流的水全部溢出", () => {
  assert.deepEqual(storageStep({ rain: 6, soak: 0, area: 1, capacity: 0, diversion: 50, stored: 0 }), {
    inflow: 1, intercepted: 0, overflow: 0.5, bypass: 0.5, stored: 0, outflow: 1
  });
});

test("恰好装满时不算溢出", () => {
  assert.deepEqual(storageStep({ rain: 6, soak: 0, area: 1, capacity: 1, diversion: 100, stored: 0 }), {
    inflow: 1, intercepted: 1, overflow: 0, bypass: 0, stored: 1, outflow: 0
  });
});

test("池内余量不足时，剩余尝试入池量溢出", () => {
  assert.deepEqual(storageStep({ rain: 12, soak: 0, area: 1, capacity: 2, diversion: 75, stored: 1 }), {
    inflow: 2, intercepted: 1, overflow: 0.5, bypass: 0.5, stored: 2, outflow: 1
  });
});

test("拒绝范围外或非有限的输入", () => {
  const valid = { rain: 1, soak: 0, area: 1, capacity: 1, diversion: 0, stored: 0 };
  for (const [key, value] of [
    ["rain", -1], ["rain", Infinity], ["soak", -1], ["soak", 101],
    ["area", -1], ["capacity", -1], ["diversion", -1], ["diversion", 101],
    ["stored", -1], ["stored", 2], ["stored", NaN]
  ]) {
    assert.throws(() => storageStep({ ...valid, [key]: value }), RangeError, `${key}=${value}`);
  }
});
