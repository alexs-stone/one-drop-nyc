// Generic browser control for an orthographic scene. Pure DOM, no dependencies.
export function bindView(el, api) {
  const win = el.ownerDocument.defaultView;
  const pointers = new Map();
  const clickSlop = 5;
  const touchAction = el.style.getPropertyValue('touch-action');
  const touchActionPriority = el.style.getPropertyPriority('touch-action');
  el.style.setProperty('touch-action', 'none');

  let busy = false;
  let canPick = false, pinched = false;
  let fromOverlay=false, suppressClick=false;
  function filterClick(event){
    if(suppressClick && event.detail!==0){event.preventDefault();event.stopImmediatePropagation();suppressClick=false}
  }
  let startX, startY;

  function setBusy(next) {
    if (busy === next) return;
    busy = next;
    api.busy(next);
  }

  function down(event) {
    if (event.button !== 0 && event.button !== 2) return;
    if (pointers.has(event.pointerId)) return;
    if (!pointers.size) {
      pinched = false;
      fromOverlay=!!api.overlay?.contains(event.target);
      suppressClick=false;
      startX = event.clientX;
      startY = event.clientY;
      canPick = event.button === 0;
    }
    pointers.set(event.pointerId, {
      x: event.clientX, y: event.clientY, secondary: event.button === 2,
    });
    if (pointers.size > 1) {
      pinched = true;
      canPick = false;
      setBusy(true);
    }
  }

  function move(event) {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    const dx = event.clientX - point.x;
    const dy = event.clientY - point.y;
    if (!dx && !dy) return;

    if (pointers.size === 1) {
      if (pinched) return;
      point.x = event.clientX;
      point.y = event.clientY;
      if (!busy && Math.hypot(point.x - startX, point.y - startY) < clickSlop) return;
      canPick = false;
      setBusy(true);
      if (point.secondary || event.shiftKey || api.mode() === 'pan') api.pan(dx, dy);
      else api.orbit(dx, dy);
      return;
    }

    const [a, b] = pointers.values();
    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    point.x = event.clientX;
    point.y = event.clientY;
    if (point !== a && point !== b) return;

    const nextDistance = Math.hypot(a.x - b.x, a.y - b.y);
    api.pan(dx / 2, dy / 2);
    if (distance && nextDistance && distance !== nextDistance) {
      api.zoom(nextDistance / distance, (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
  }

  function end(event) {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    pointers.delete(event.pointerId);
    if (pointers.size) return;

    const pick = canPick && event.type === 'pointerup' &&
      Math.hypot(event.clientX - startX, event.clientY - startY) < clickSlop;
    canPick = false;
    setBusy(false);
    suppressClick=!pick;
    if (pick&&!fromOverlay) api.pick(event.clientX, event.clientY);
  }

  function reset() {
    pointers.clear();
    canPick = false;
    setBusy(false);
  }

  function wheel(event) {
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientHeight : 1;
    const exponent = Math.max(-4, Math.min(4, -event.deltaY * unit * 0.002));
    if (exponent) api.zoom(Math.exp(exponent), event.clientX, event.clientY);
  }

  function contextMenu(event) {
    if (event.button === 2) event.preventDefault();
  }

  api.overlay?.addEventListener('pointerdown',down);
  api.overlay?.addEventListener('click',filterClick,true);
  api.overlay?.addEventListener('wheel',wheel,{passive:false});
  el.addEventListener('pointerdown', down);
  el.addEventListener('wheel', wheel, { passive: false });
  el.addEventListener('contextmenu', contextMenu);
  win.addEventListener('pointermove', move, true);
  win.addEventListener('pointerup', end, true);
  win.addEventListener('pointercancel', end, true);
  win.addEventListener('blur', reset);

  return function cleanup() {
    api.overlay?.removeEventListener('pointerdown',down);
    api.overlay?.removeEventListener('click',filterClick,true);
    api.overlay?.removeEventListener('wheel',wheel);
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('wheel', wheel);
    el.removeEventListener('contextmenu', contextMenu);
    win.removeEventListener('pointermove', move, true);
    win.removeEventListener('pointerup', end, true);
    win.removeEventListener('pointercancel', end, true);
    win.removeEventListener('blur', reset);
    if (touchAction) el.style.setProperty('touch-action', touchAction, touchActionPriority);
    else el.style.removeProperty('touch-action');
    reset();
  };
}
