// Pure browser module, measurements in meters. No side effects.
export function summarize(before, after, labels) {
  const validArray = (value) => Array.isArray(value) && value.length >= 1 && value.length <= 32;
  if (![before, after, labels].every(validArray)) {
    throw new TypeError('Expected three arrays with 1 to 32 entries.');
  }
  const n = before.length;
  if (after.length !== n || labels.length !== n) {
    throw new TypeError('Arrays must have equal lengths.');
  }

  const seen = new Set();
  const rows = [];
  for (let i = 0; i < n; i++) {
    if (!Object.hasOwn(before, i) || !Object.hasOwn(after, i) || !Object.hasOwn(labels, i)) {
      throw new TypeError('Sparse arrays are not allowed.');
    }
    const b = before[i], a = after[i], label = labels[i];
    if (typeof b !== 'number' || !Number.isFinite(b) || b < 0 || b > 100 ||
        typeof a !== 'number' || !Number.isFinite(a) || a < 0 || a > 100) {
      throw new RangeError('Measurements must be finite numbers from 0 to 100 meters.');
    }
    if (typeof label !== 'string' || label.length === 0 || seen.has(label)) {
      throw new TypeError('Labels must be unique, nonempty strings.');
    }
    seen.add(label);
    const beforeCm = Math.round(b * 1000) / 10;
    const afterCm = Math.round(a * 1000) / 10;
    const deltaCm = Number((afterCm - beforeCm).toFixed(1));
    rows.push({ label, beforeCm, afterCm, deltaCm });
  }

  const largestDelta = Math.max(...rows.map((row) => Math.abs(row.deltaCm)));
  return {
    rows,
    largest: largestDelta === 0 ? [] : rows
      .filter((row) => Math.abs(row.deltaCm) === largestDelta)
      .map((row) => row.label),
  };
}
