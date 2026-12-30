// Standalone procedural geometry builder. World units metres, z up. Camera sees from (3,-9,4).
// export function buildInlet(road,pipe,soil) receives three independent geometry builders.
// B.box([x,y,z],lengthX,widthY,heightZ,'#hex',yawRad=0);
// B.tube([x,y,z],[x,y,z],radius,'#hex',sides=12,ends=true); B.line(p,q,width,height,color);
// B.tri(p,q,r,color); B.quad(p,q,r,s,color); all coordinates in each slab's local frame.
// No imports. Return nothing. Materials, clouds, particles, elevations, animated water and assembly by caller.

export function buildInlet(road, pipe, soil) {
  const box = (b, x, y, z, dx, dy, dz, color, yaw = 0) =>
    b.box([x, y, z], dx, dy, dz, color, yaw);
  const post = (b, x, y, low, high, radius, color, sides = 12) =>
    b.tube([x, y, low], [x, y, high], radius, color, sides);
  let seed = 29173;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const pick = (colors) => colors[Math.floor(random() * colors.length)];

  // Split the road surface around the grate so its slots have real depth.
  box(road, 0, -.585, -.158, 6.7, 1.87, .044, '#4b4140');
  box(road, -2.75, -.585, -.068, 1.2, 1.87, .136, '#555457');
  box(road, 1, -.585, -.068, 4.7, 1.87, .136, '#555457');
  box(road, -1.75, -.84, -.068, .8, 1.36, .136, '#555457');
  box(road, -1.75, .305, -.068, .8, .09, .136, '#555457');
  box(road, 0, .935, -.056, 6.7, 1.17, .248, '#9b8274');
  for (let i = 0; i < 10; i++) {
    const x = (i - 4.5) * .67;
    const edge = i % 2 ? '#b5a192' : '#bfac9b';
    box(road, x, .35, -.031, .66, .13, .252, edge);
    box(road, x, .668, .094, .661, .494, .052, '#ccbaaa');
    box(road, x, 1.22, .094, .661, .6, .052, i % 2 ? '#c3ad9e' : '#cbb6a6');
  }

  for (const y of [-.145, .245]) {
    box(road, -1.75, y, -.024, .8, .03, .048, '#34363a');
  }
  for (const x of [-2.126, -1.374]) {
    box(road, x, .05, -.024, .048, .36, .048, '#3f4145');
    for (const y of [-.093, .193]) post(road, x, y, 0, .009, .012, '#9d9183', 8);
  }
  for (let i = 0; i < 12; i++) {
    const x = -2.08 + i * .06;
    box(road, x, .05, -.016, .033, .36, .024, '#56595a');
    box(road, x, .05, -.003, .016, .337, .002, '#747472');
  }
  for (let i = 0; i < 92; i++) {
    const x = (random() - .5) * 6.57;
    const y = -1.475 + random() * 1.73;
    if (Math.abs(x + 1.75) < .43 && Math.abs(y - .05) < .24) continue;
    box(road, x, y, .0007, .013 + random() * .043, .008 + random() * .012,
      .0014, pick(['#666467', '#49494c', '#605c5b']), random() * 3.14);
  }
  for (let i = 0; i < 28; i++) {
    box(road, (random() - .5) * 6.55, .45 + random() * 1.02, .1205,
      .012 + random() * .03, .012, .001, pick(['#b7a091', '#d6c4ae']));
  }

  // Cast hydrant with a bonnet, side outlet and bolted foot.
  const hx = 2.31;
  const hy = 1.03;
  post(road, hx, hy, .12, .159, .209, '#8e4136');
  post(road, hx, hy, .159, .214, .168, '#a84432');
  post(road, hx, hy, .214, .493, .126, '#c75336', 16);
  post(road, hx, hy, .474, .52, .153, '#963e2f', 16);
  post(road, hx, hy, .52, .56, .135, '#d36845', 16);
  post(road, hx, hy, .56, .59, .103, '#c95638');
  post(road, hx, hy, .59, .617, .041, '#6c4c43', 6);
  road.tube([hx, hy, .372], [hx, hy - .201, .372], .077, '#ae4936');
  road.tube([hx, hy - .197, .372], [hx, hy - .227, .372], .092, '#df7751', 8);
  road.tube([hx, hy - .227, .372], [hx, hy - .248, .372], .032, '#a94732', 6);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    post(road, hx + .184 * Math.cos(a), hy + .184 * Math.sin(a),
      .159, .173, .011, '#77615a', 6);
  }

  const gaugeX = 2.94;
  box(road, gaugeX, .53, .143, .18, .135, .046, '#635b51');
  box(road, gaugeX, .53, .365, .113, .036, .44, '#dfc590');
  for (let i = 0; i <= 12; i++) {
    const width = i % 4 === 0 ? .089 : .045;
    box(road, gaugeX - .048 + width / 2, .511, .185 + i * .03,
      width, .004, .006, '#55463a');
  }
  for (const z of [.159, .572]) {
    road.tube([gaugeX, .514, z], [gaugeX, .506, z], .009, '#86735e', 8);
  }

  // The bronze shell occupies the back half of the bore. The open face
  // leaves the caller's water geometry clear along the full exposed run.
  const facets = 16;
  const lip = '#dda574';
  const outer = ['#936849', '#a9774f', '#b28257', '#a47550'];
  const inner = ['#59463e', '#694e3e', '#775842', '#826046'];
  const ringPoint = (x, radius, i) => {
    if (i === 0 || i === facets) return [x, .05, i === 0 ? -radius : radius];
    const a = -Math.PI / 2 + Math.PI * i / facets;
    return [x, .05 + radius * Math.cos(a), radius * Math.sin(a)];
  };
  const shell = (left, right, rOuter, rInner, outside, inside, caps = true) => {
    for (let i = 0; i < facets; i++) {
      const a = ringPoint(left, rOuter, i);
      const b = ringPoint(right, rOuter, i);
      const c = ringPoint(right, rOuter, i + 1);
      const d = ringPoint(left, rOuter, i + 1);
      const e = ringPoint(left, rInner, i);
      const f = ringPoint(right, rInner, i);
      const g = ringPoint(right, rInner, i + 1);
      const h = ringPoint(left, rInner, i + 1);
      pipe.quad(a, d, c, b, outside[i % outside.length]);
      if (inside) pipe.quad(e, f, g, h, inside[i % inside.length]);
      if (caps) {
        pipe.quad(a, e, h, d, lip);
        pipe.quad(b, c, g, f, lip);
      }
      if (i === 0) pipe.quad(a, b, f, e, lip);
      if (i === facets - 1) pipe.quad(d, h, g, c, lip);
    }
  };
  shell(-1.98, 2.78, .284, .226, outer, inner);
  for (const x of [-1.73, -.28, 1.17, 2.58]) {
    shell(x - .082, x + .083, .347, .284, ['#b4885d', '#a1744e'], null);
    shell(x + .083, x + .122, .311, .284, ['#7c5844'], null, false);
    for (const z of [-.312, .312]) {
      pipe.tube([x, .051, z], [x, .033, z], .02, '#705141', 6);
    }
  }

  // Open-front masonry chambers and a sectional floor below the barrel.
  box(pipe, 0, 0, -.59, 6.7, 3.04, .08, '#745b4d');
  box(pipe, 0, .013, -.527, 6.7, 3.014, .046, '#967663');
  for (const x of [-1.75, 2.79]) {
    const wallX = x < 0 ? -2.38 : 3.19;
    for (let course = 0; course < 6; course++) {
      const z = -.409 + course * .174;
      const masonry = ['#a78b76', '#b1957e', '#9b7d68'][course % 3];
      for (let brick = 0; brick < 3; brick++) {
        box(pipe, wallX, -.282 + brick * .349, z, .17, .34, .165, masonry);
      }
      box(pipe, x, .679, z, .62, .162, .165, masonry);
    }
    box(pipe, (wallX + x) / 2, .29, .563, Math.abs(wallX - x) + .36, .95, .094, '#c3a891');
    box(pipe, x, .19, .497, .44, .45, .038, '#6f6259');
    post(pipe, x, .05, .61, .623, .196, '#5f5c55', 16);
    for (let i = 0; i < 6; i++) {
      box(pipe, x, .05 + (i - 2.5) * .042, .624, .262, .016, .002, '#837b6d');
    }
    for (let i = 0; i < 3; i++) {
      const z = -.28 + i * .232;
      pipe.tube([x - .115, .55, z], [x + .115, .55, z], .014, '#75604d', 8);
      for (const dx of [-.115, .115]) {
        pipe.tube([x + dx, .55, z], [x + dx, .603, z], .014, '#75604d', 8);
      }
    }
  }
  for (const x of [-1.26, .34, 1.93]) {
    box(pipe, x, .17, -.459, .27, .66, .09, '#ab8a70');
    box(pipe, x, .17, -.343, .202, .44, .162, '#8d6f59');
  }

  // An undulating seam continues from the front section onto both ends.
  const xs = [-3.35, -2.54, -1.7, -.87, 0, .85, 1.68, 2.51, 3.35];
  const seam = [
    xs.map(() => 0),
    [-.106, -.14, -.13, -.18, -.152, -.123, -.155, -.116, -.137],
    [-.218, -.245, -.224, -.27, -.264, -.208, -.234, -.21, -.249],
    [-.319, -.338, -.319, -.355, -.373, -.325, -.32, -.3, -.349],
    [-.453, -.46, -.409, -.467, -.497, -.46, -.43, -.424, -.467],
    [-.581, -.55, -.54, -.566, -.586, -.564, -.533, -.541, -.577],
    xs.map(() => -.65),
  ];
  const earth = ['#97745d', '#ba8d70', '#aa7759', '#d2af88', '#a88a71', '#826451'];
  const front = -1.519;
  soil.quad([-3.35, front, 0], [3.35, front, 0],
    [3.35, 1.52, 0], [-3.35, 1.52, 0], '#97745d');
  soil.quad([-3.35, front, -.65], [-3.35, 1.52, -.65],
    [3.35, 1.52, -.65], [3.35, front, -.65], '#826451');
  for (let layer = 0; layer < earth.length; layer++) {
    const upper = seam[layer];
    const lower = seam[layer + 1];
    const color = earth[layer];
    for (const y of [front, 1.52]) {
      for (let i = 0; i < xs.length - 1; i++) {
        const face = [[xs[i], y, lower[i]], [xs[i + 1], y, lower[i + 1]],
          [xs[i + 1], y, upper[i + 1]], [xs[i], y, upper[i]]];
        soil.quad(...(y < 0 ? face : face.reverse()), color);
      }
    }
    for (const i of [0, xs.length - 1]) {
      const x = xs[i];
      const face = [[x, front, lower[i]], [x, 1.52, lower[i]],
        [x, 1.52, upper[i]], [x, front, upper[i]]];
      soil.quad(...(x > 0 ? face : face.reverse()), color);
    }
  }

  // Faceted gravel and fine, darker wet-sand laminations on the cut face.
  const at = (row, segment, t) =>
    seam[row][segment] * (1 - t) + seam[row][segment + 1] * t;
  for (let i = 0; i < 74; i++) {
    const segment = Math.floor(random() * (xs.length - 1));
    const t = .1 + .8 * random();
    const x = xs[segment] + t * (xs[segment + 1] - xs[segment]);
    const wet = i >= 44;
    const layer = wet ? 3 : i % 2 + 1;
    const fraction = .21 + random() * .57;
    const z = at(layer, segment, t) * (1 - fraction) +
      at(layer + 1, segment, t) * fraction;
    const w = wet ? .027 + random() * .052 : .019 + random() * .036;
    const h = wet ? .003 + random() * .004 : .006 + random() * .009;
    const left = [x - w, -1.52, z - h * .2];
    const bottom = [x - w * .34, -1.52, z - h];
    const right = [x + w, -1.52, z + h * .23];
    const top = [x + w * .23, -1.52, z + h];
    if (wet) {
      soil.quad(left, bottom, right, top, pick(['#998778', '#8c8074', '#b69b7d']));
    } else {
      const ridge = [x - w * .09, -1.52, z + h * .13];
      soil.tri(left, bottom, ridge, '#806756');
      soil.tri(bottom, right, ridge, '#9f836a');
      soil.quad(ridge, right, top, left, pick(['#dfc5a5', '#c8ac92', '#ba9b80']));
    }
  }
}
