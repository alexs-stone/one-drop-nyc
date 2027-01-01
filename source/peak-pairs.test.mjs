import test from "node:test";
import assert from "node:assert/strict";
import { peakPairs } from "../agent/peak-pairs.mjs";

const receipt = (points, comparison) => ({ points, comparison });

test("missing either station returns an empty array", () => {
  assert.deepEqual(peakPairs(undefined, receipt([["08:00:00", 1]])), []);
  assert.deepEqual(peakPairs(receipt([["08:00:00", 1]]), null), []);
});

test("each year requires valid samples from both stations", () => {
  const street = receipt([["08:00:00", 4]], { at: "09:00:00", value: 7 });
  const bay = receipt([], { at: "09:30:00", value: 2 });
  assert.deepEqual(peakPairs(street, bay), [{
    year: 2023,
    streetTime: "09:00:00",
    bayTime: "09:30:00",
    deltaSeconds: -1800,
    streetValue: 7,
    bayValue: 2,
  }]);
});

test("an invalid point invalidates only the 2024 result", () => {
  const street = receipt([["08:00:00", 4], ["24:00:00", 5]], {
    at: "09:00:00",
    value: 7,
  });
  const bay = receipt([["07:00:00", 9]], {
    at: "09:30:00",
    value: 2,
  });
  assert.deepEqual(peakPairs(street, bay), [{
    year: 2023,
    streetTime: "09:00:00",
    bayTime: "09:30:00",
    deltaSeconds: -1800,
    streetValue: 7,
    bayValue: 2,
  }]);
});

test("2024 peaks choose maximum value, breaking ties at the earliest time", () => {
  const result = peakPairs(
    receipt([["12:00:00", 8], ["10:00:00", 8], ["09:00:00", 3]]),
    receipt([["11:00:00", 6], ["08:00:00", 6]]),
  );
  assert.deepEqual(result, [{
    year: 2024,
    streetTime: "10:00:00",
    bayTime: "08:00:00",
    deltaSeconds: 7200,
    streetValue: 8,
    bayValue: 6,
  }]);
});

test("delta keeps its sign when station ordering is reversed", () => {
  const result = peakPairs(
    receipt([["06:15:00", 3]]),
    receipt([["07:45:00", 5]]),
  );
  assert.equal(result[0].deltaSeconds, -5400);
});

test("same time produces a zero delta", () => {
  const result = peakPairs(
    receipt([["08:20:30", 1]]),
    receipt([["08:20:30", 2]]),
  );
  assert.equal(result[0].deltaSeconds, 0);
});

test("2023 comparison samples are independent of 2024 point peaks", () => {
  const street = receipt([["12:00:00", 100]], {
    at: "01:00:00",
    value: 1,
  });
  const bay = receipt([["02:00:00", 200]], {
    at: "23:00:00",
    value: 2,
  });
  const result = peakPairs(street, bay);
  assert.deepEqual(result.map(({ year, streetTime, bayTime, deltaSeconds }) =>
    ({ year, streetTime, bayTime, deltaSeconds })), [
    { year: 2024, streetTime: "12:00:00", bayTime: "02:00:00", deltaSeconds: 36000 },
    { year: 2023, streetTime: "01:00:00", bayTime: "23:00:00", deltaSeconds: -79200 },
  ]);
});

test("invalid comparison time or value omits only 2023", () => {
  const result = peakPairs(
    receipt([["08:00:00", 1]], { at: "24:00:00", value: 2 }),
    receipt([["09:00:00", 3]], { at: "09:00:00", value: 4 }),
  );
  assert.deepEqual(result.map((row) => row.year), [2024]);
});

test("inputs are not mutated", () => {
  const street = receipt([["08:00:00", 1]], { at: "09:00:00", value: 2 });
  const bay = receipt([["07:00:00", 3]], { at: "10:00:00", value: 4 });
  const before = structuredClone([street, bay]);
  peakPairs(street, bay);
  assert.deepEqual([street, bay], before);
});
