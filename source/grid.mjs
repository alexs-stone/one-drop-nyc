export function createGrid({ width, height, mask, unit }) {
  const size = width * height;
  const inset = 1e-10;
  const diagonal = Math.SQRT2;
  const directions = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];
  let costs, parents, seen, closed;
  let search = 0;

  // In grid space, cell boundaries have integer coordinates.
  const grid = value => value / unit + 0.5;
  const world = value => (value - 0.5) * unit;

  function walkable(col, row) {
    return col >= 0 && col < width && row >= 0 && row < height
      && mask[row * width + col] === 1;
  }

  function open(x, y) {
    return walkable(Math.floor(grid(x)), Math.floor(grid(y)));
  }

  function nearest(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    if (open(x, y)) return [x, y];

    const gx = grid(x);
    const gy = grid(y);
    let best = Infinity;
    let point = null;
    for (let row = 0; row < height; row++) {
      const py = Math.max(row, Math.min(gy, row + 1));
      if (Math.abs(py - gy) > best) continue;
      for (let col = 0; col < width; col++) {
        if (!walkable(col, row)) continue;
        const px = Math.max(col, Math.min(gx, col + 1));
        const distance = Math.hypot(px - gx, py - gy);
        if (point && distance >= best) continue;
        best = distance;
        // A cell excludes its upper edges. Stay inside it after conversion.
        const wx = world(Math.max(col+inset, px === col + 1 ? px - inset : px));
        const wy = world(Math.max(row+inset, py === row + 1 ? py - inset : py));
        point = [wx,wy];
      }
    }
    return point;
  }

  // Visit every boundary crossed by the segment, including simultaneous crossings.
  function trace(x, y, tx, ty) {
    const dx = tx - x;
    const dy = ty - y;
    const sx = Math.sign(dx);
    const sy = Math.sign(dy);
    let col = Math.floor(x);
    let row = Math.floor(y);
    const endCol = Math.floor(tx);
    const endRow = Math.floor(ty);

    while (col !== endCol || row !== endRow) {
      const bx = col + (sx > 0 ? 1 : 0);
      const by = row + (sy > 0 ? 1 : 0);
      const atX = col === endCol ? Infinity : (bx - x) / dx;
      const atY = row === endRow ? Infinity : (by - y) / dy;
      const t = Math.min(atX, atY);
      const tolerance = 8 * Number.EPSILON * Math.abs(t);
      const crossX = atX - t <= tolerance;
      const crossY = atY - t <= tolerance;
      let blockX = crossX && !walkable(col + sx, row);
      let blockY = crossY && !walkable(col, row + sy);

      if (crossX && crossY && !blockX && !blockY
          && !walkable(col + sx, row + sy)) {
        // Keep one component so a diagonal obstacle can be slid along.
        blockX = Math.abs(dx) < Math.abs(dy);
        blockY = !blockX;
      }
      if (blockX || blockY) {
        return {
          x: crossX ? bx - (blockX ? sx * inset : 0) : x + dx * t,
          y: crossY ? by - (blockY ? sy * inset : 0) : y + dy * t,
          blockX,
          blockY,
        };
      }
      if (crossX) col += sx;
      if (crossY) row += sy;
    }
    return null;
  }

  function move(x, y, dx, dy) {
    if (!open(x, y) || !Number.isFinite(dx) || !Number.isFinite(dy)) {
      return [x, y];
    }
    let gx = grid(x);
    let gy = grid(y);
    let targetX = x + dx;
    let targetY = y + dy;
    let tx = grid(targetX);
    let ty = grid(targetY);
    if (!Number.isFinite(tx) || !Number.isFinite(ty)) return [x, y];

    for (;;) {
      const hit = trace(gx, gy, tx, ty);
      if (!hit) return [targetX, targetY];
      gx = hit.x;
      gy = hit.y;
      if (hit.blockX) {
        tx = gx;
        targetX = world(gx);
      }
      if (hit.blockY) {
        ty = gy;
        targetY = world(gy);
      }
    }
  }

  function route(x, y, tx, ty) {
    if (!open(x, y) || !open(tx, ty)) return null;
    if (x === tx && y === ty) return [];
    const gx = grid(x);
    const gy = grid(y);
    const goalX = grid(tx);
    const goalY = grid(ty);
    if (!trace(gx, gy, goalX, goalY)) return [[tx, ty]];

    if (!costs) {
      costs = new Float64Array(size);
      parents = new Int32Array(size);
      seen = new Uint32Array(size);
      closed = new Uint32Array(size);
    }
    if (search === 0xffffffff) {
      seen.fill(0);
      closed.fill(0);
      search = 0;
    }
    search++;

    const start = Math.floor(gy) * width + Math.floor(gx);
    const endCol = Math.floor(goalX);
    const endRow = Math.floor(goalY);
    const end = endRow * width + endCol;
    const heap = [];

    function push(id, cost, col, row) {
      const dx = Math.abs(col - endCol);
      const dy = Math.abs(row - endRow);
      const score = cost + Math.max(dx, dy) + (diagonal - 1) * Math.min(dx, dy);
      let index = heap.length;
      while (index > 0) {
        const parent = (index - 1) >> 1;
        if (heap[parent].score <= score) break;
        heap[index] = heap[parent];
        index = parent;
      }
      heap[index] = { id, score };
    }

    function pop() {
      const first = heap[0];
      const last = heap.pop();
      if (heap.length === 0) return first.id;
      let index = 0;
      while (2 * index + 1 < heap.length) {
        let child = 2 * index + 1;
        if (child + 1 < heap.length && heap[child + 1].score < heap[child].score) {
          child++;
        }
        if (last.score <= heap[child].score) break;
        heap[index] = heap[child];
        index = child;
      }
      heap[index] = last;
      return first.id;
    }

    costs[start] = 0;
    seen[start] = search;
    push(start, 0, Math.floor(gx), Math.floor(gy));
    while (heap.length) {
      const id = pop();
      if (closed[id] === search) continue;
      if (id === end) break;
      closed[id] = search;
      const col = id % width;
      const row = Math.floor(id / width);
      for (const [dx, dy] of directions) {
        const nextCol = col + dx;
        const nextRow = row + dy;
        if (!walkable(nextCol, nextRow)) continue;
        const isDiagonal = dx !== 0 && dy !== 0;
        if (isDiagonal && (!walkable(nextCol, row) || !walkable(col, nextRow))) {
          continue;
        }
        const next = nextRow * width + nextCol;
        if (closed[next] === search) continue;
        const cost = costs[id] + (isDiagonal ? diagonal : 1);
        if (seen[next] === search && costs[next] <= cost) continue;
        costs[next] = cost;
        parents[next] = id;
        seen[next] = search;
        push(next, cost, nextCol, nextRow);
      }
    }
    if (seen[end] !== search) return null;

    const points = [[goalX, goalY]];
    for (let id = end; ; id = parents[id]) {
      points.push([id % width + 0.5, Math.floor(id / width) + 0.5]);
      if (id === start) break;
    }
    points.push([gx, gy]);
    points.reverse();

    // Extend each straight segment until its next candidate is obstructed.
    const path = [];
    let anchor = 0;
    for (let next = 2; next < points.length; next++) {
      if (trace(...points[anchor], ...points[next])) {
        anchor = next - 1;
        path.push(points[anchor].map(world));
      }
    }
    path.push([tx, ty]);
    return path;
  }

  return { open, nearest, move, route };
}
