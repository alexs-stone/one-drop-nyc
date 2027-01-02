// Render SVG markup for viewBox="0 0 620 300" using north-up local metres.
export function surveyLayer(roads, points, active, focus, detail = false) {
  const width = 620;
  const height = 300;
  const padding = 18;
  const hasLocation = point =>
    point && Number.isFinite(point.x) && Number.isFinite(point.y);
  const surveys = points.filter(hasLocation);
  const model = hasLocation(focus) ? focus : null;
  const locations = model ? [...surveys, model] : surveys;
  let minX = locations[0]?.x ?? -600;
  let maxX = locations[0]?.x ?? 600;
  let minY = locations[0]?.y ?? -550;
  let maxY = locations[0]?.y ?? 550;
  for (const { x, y } of locations) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const zoom = detail && surveys.find(p => p.rows.some(r => r.id === active));
  const centerX = zoom ? zoom.x : (minX + maxX) / 2;
  const centerY = zoom ? zoom.y : (minY + maxY) / 2;
  const scale = zoom ? 3 : Math.min(
    (width - 2 * padding) / Math.max(10, maxX - minX),
    (height - 2 * padding) / Math.max(10, maxY - minY),
  );
  const project = (x, y) => [
    width / 2 + (x - centerX) * scale,
    height / 2 - (y - centerY) * scale,
  ];

  const roadMarkup = roads.map(([, , vertices]) => {
    const coordinates = vertices.map(([x, y]) => project(x, y).map(n=>n.toFixed(1)).join(',')).join(' ');
    return `<polyline points="${coordinates}"/>`;
  }).join('');

  const dots = [];
  const selectedDots = [];
  for (const { x, y, rows } of surveys) {
    const id = rows.find(row => Number.isFinite(row.id))?.id;
    const selected = Number.isFinite(active) && rows.some(row => row.id === active);
    const [cx, cy] = project(x, y);
    const data = id === undefined ? '' : ` data-survey-id="${id}"`;
    const style = selected
      ? 'r="6" fill="#e3ae45" stroke="#594014" stroke-width="1.5"'
      : 'r="3.6" fill="#d4eee1" stroke="#164750" stroke-width="1.35" pointer-events="all"';
    (selected ? selectedDots : dots).push(`<circle${data} cx="${cx}" cy="${cy}" ${style}/>`);
  }

  let modelMarkup = '';
  if (model) {
    const [x, y] = project(model.x, model.y);
    modelMarkup = `<g transform="translate(${x} ${y})" stroke="#20292d" stroke-width="1.5" fill="none" pointer-events="none"><path d="M-7 0h14 M0 -7v14"/><rect x="-3" y="-3" width="6" height="6"/></g>`;
  }
  const metres = zoom ? 25 : 100;
  const ruler = `<g fill="#193f41" font-family="monospace" font-size="17" pointer-events="none">
   <path d="M20 274v7h${metres*scale}v-7" stroke="#193f41" fill="none" stroke-width="2"/>
   <text x="20" y="268">${metres} m</text><text x="568" y="28">N ↑</text></g>`;
  return `<g fill="none" stroke="#b2c7be" stroke-width="1.6" stroke-linejoin="round" pointer-events="none">${roadMarkup}</g>${dots.join('')}${modelMarkup}${selectedDots.join('')}${ruler}`;
}
