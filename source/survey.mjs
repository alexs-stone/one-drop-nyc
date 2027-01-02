// Pure functions. Each row has a unique integer id, local x/y metres and depthCm integer.
// Group EXACT coordinates only. Do not merge depths, average, or mutate inputs.
export function locations(rows) {
  const groups = new Map();
  for (const row of rows) {
    const key = row.x + ',' + row.y;
    if (!groups.has(key)) groups.set(key, { x: row.x, y: row.y, rows: [] });
    groups.get(key).rows.push(row);
  }
  for (const group of groups.values()) group.rows.sort((a, b) => a.id - b.id);
  return [...groups.values()];
}

export function nearest(rows, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const place of locations(rows)) {
    const metres = Math.hypot(place.x - x, place.y - y);
    if (metres < bestDistance) {
      bestDistance = metres;
      best = { ...place, metres };
    }
  }
  return best;
}

export function summary(rows) {
  if (rows.length === 0) return null;
  const depths = rows.map(row => row.depthCm).sort((a, b) => a - b);
  const middle = Math.floor(depths.length / 2);
  const median = depths.length % 2
    ? depths[middle]
    : (depths[middle - 1] + depths[middle]) / 2;
  return {
    count: rows.length,
    places: locations(rows).length,
    low: depths[0],
    high: depths[depths.length - 1],
    median,
  };
}
