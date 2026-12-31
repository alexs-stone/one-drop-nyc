import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeExperiment, nearestInlet } from './experiment.mjs';

test('loads reference rain and tide for a nonzero integer shift at zero rain', () => {
  const args = { shift: 2 };
  const current = { rain: 0 };
  const reference = { rain: 4, tide: 1.5 };
  const result = normalizeExperiment(args, current, reference);

  assert.deepEqual(result, {
    args: { shift: 2, rain: 4, tide: 1.5 },
    note: 'Loaded rain and tide assumptions from the reference scenario.'
  });
  assert.deepEqual(args, { shift: 2 });
  assert.deepEqual(current, { rain: 0 });
  assert.deepEqual(reference, { rain: 4, tide: 1.5 });
});

test('preserves an explicitly supplied tide while loading rain', () => {
  const result = normalizeExperiment({ shift: -1, tide: 9 }, { rain: 0 }, { rain: 3, tide: 2 });
  assert.deepEqual(result.args, { shift: -1, tide: 9, rain: 3 });
  assert.equal(result.note, 'Loaded rain assumptions from the reference scenario.');
});

test('explicit zero rain makes the shift ineffective and does not change args', () => {
  const args = { shift: 1, rain: 0 };
  const result = normalizeExperiment(args, { rain: 0 }, { rain: 7, tide: 2 });
  assert.deepEqual(result.args, args);
  assert.notEqual(result.args, args);
  assert.match(result.note, /no effect/i);
  assert.deepEqual(args, { shift: 1, rain: 0 });
});

test('does not load assumptions for zero or noninteger shifts, nonzero current rain, or reference mode', () => {
  for (const [args, current] of [
    [{ shift: 0 }, { rain: 0 }],
    [{ shift: 1.5 }, { rain: 0 }],
    [{ shift: 1 }, { rain: 2 }],
    [{ shift: 1, reference: true }, { rain: 0 }]
  ]) {
    const result = normalizeExperiment(args, current, { rain: 5, tide: 6 });
    assert.deepEqual(result.args, args);
    assert.equal(result.note, '');
  }
});

test('nearestInlet returns the closest valid point with distance rounded to one decimal', () => {
  assert.deepEqual(nearestInlet(0, 0, [
    { id: 'far', x: 5, y: 5 },
    { id: 'near', x: 1, y: 1 },
    { id: 'bad', x: NaN, y: 0 },
    { id: 'also-bad', x: 0, y: Infinity }
  ]), { id: 'near', x: 1, y: 1, metres: 1.4 });
});

test('nearestInlet handles ties and accepts finite negative coordinates', () => {
  assert.deepEqual(nearestInlet(-2, -3, [
    { id: 'first', x: -1, y: -3 },
    { id: 'second', x: -3, y: -3 }
  ]), { id: 'first', x: -1, y: -3, metres: 1 });
});

test('nearestInlet returns null when inputs or all inlet coordinates are invalid', () => {
  assert.equal(nearestInlet(NaN, 0, [{ id: 1, x: 0, y: 0 }]), null);
  assert.equal(nearestInlet(0, 0, [{ id: 1, x: '1', y: 0 }, null, { id: 2, x: 0, y: Infinity }]), null);
  assert.equal(nearestInlet(0, 0, []), null);
});
