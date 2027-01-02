// Both cities use local metre coordinates.
// Roads: Array<Array<[east,north]>>. Nodes: Array<{x:number,y:number}>.
// Buildings: Array<Array<[east,north]>>. depths: ArrayLike<number> in metres.
// ctx is a CanvasRenderingContext2D. Return the node index nearest a click, or null.
export function planMap(ctx,width,height,{roads,buildings,nodes,depths,selected,sites,water=[],pavement=[],trees=[]}){
  const points = Array.isArray(nodes) ? nodes.filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.y)) : [];
  if (!ctx || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 || points.length === 0) return () => null;

  let minX = Math.min(...points.map(p => p.x)), maxX = Math.max(...points.map(p => p.x));
  let minY = Math.min(...points.map(p => p.y)), maxY = Math.max(...points.map(p => p.y));
  // A small nonzero extent keeps single-axis and single-node maps drawable.
  const spanX = Math.max(maxX - minX, 1), spanY = Math.max(maxY - minY, 1);
  minX -= spanX * 0.12; maxX += spanX * 0.12;
  minY -= spanY * 0.12; maxY += spanY * 0.12;
  const scale = Math.min(width / (maxX - minX), height / (maxY - minY));
  const offsetX = (width - (maxX - minX) * scale) / 2;
  const offsetY = (height - (maxY - minY) * scale) / 2;
  const screen = (x, y) => [offsetX + (x - minX) * scale, height - (offsetY + (y - minY) * scale)];

  ctx.save();
  ctx.fillStyle = '#f3ead8';
  ctx.fillRect(0, 0, width, height);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (const [polygons,fill,stroke] of [[water,'#b5dad9','#9ccdcc'],[pavement,'#fffdf8','#eee5d6'],[buildings,'#d8d0bd','#c9c0ac']]) {
    ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 0.7;
    for (const polygon of polygons) {
      if (!Array.isArray(polygon) || polygon.length < 3) continue;
      ctx.beginPath();
      let started = false;
      for (const pair of polygon) {
        if (!Array.isArray(pair) || !Number.isFinite(pair[0]) || !Number.isFinite(pair[1])) continue;
        const [x, y] = screen(pair[0], pair[1]);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      if (started) { ctx.closePath(); ctx.fill(); ctx.stroke(); }
    }
  }

  ctx.fillStyle='#acc399aa';
  for(const [x,y,r] of trees){
    const [u,v]=screen(x,y);
    ctx.beginPath();ctx.arc(u,v,Math.max(1,r*scale*.54),0,Math.PI*2);ctx.fill();
  }

  if (Array.isArray(roads)) {
    ctx.strokeStyle = '#fffdf8'; ctx.lineWidth = Math.max(2, Math.min(12, scale * 5));
    for (const road of roads) {
      if (!Array.isArray(road) || road.length < 2) continue;
      ctx.beginPath(); let started = false;
      for (const pair of road) {
        if (!Array.isArray(pair) || !Number.isFinite(pair[0]) || !Number.isFinite(pair[1])) continue;
        const [x, y] = screen(pair[0], pair[1]);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      if (started) ctx.stroke();
    }
  }

  // Water depth samples: deeper values use darker teal-blue.
  if (depths && typeof depths.length === 'number') {
    points.forEach((p, i) => {
      const d = depths[i];
      if (!Number.isFinite(d)) return;
      const t = Math.max(0, Math.min(1, d / 0.5));
      const [x, y] = screen(p.x, p.y);
      ctx.beginPath(); ctx.arc(x, y, 2.2 + 1.5 * t, 0, Math.PI * 2);
      ctx.fillStyle = d <= 0 ? "#85978e" : `hsl(${196 + 4 * t} ${52 + 10 * t}% ${72 - 30 * t}%)`;
      ctx.fill();
    });
  }

  const siteSet = new Set(Array.isArray(sites) ? sites : []);
  points.forEach((p, i) => {
    if (!siteSet.has(i) && i !== selected) return;
    const [x, y] = screen(p.x, p.y);
    ctx.beginPath(); ctx.arc(x, y, i === selected ? 7 : 4, 0, Math.PI * 2);
    ctx.fillStyle = i === selected ? '#f28c28' : '#fffaf0';
    ctx.strokeStyle = i === selected ? '#e46f12' : '#8a7a5b';
    ctx.lineWidth = i === selected ? 3 : 1.4;
    ctx.fill(); ctx.stroke();
  });
  ctx.restore();

  return (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    let best = null, bestDistance = 24 * 24;
    points.forEach((p, i) => {
      const [px, py] = screen(p.x, p.y);
      const d = (px - x) ** 2 + (py - y) ** 2;
      if (d <= bestDistance) { bestDistance = d; best = i; }
    });
    return best;
  };
}
