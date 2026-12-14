export function bindMapNavigation(canvas, controls, redraw, visit) {
  const view = { zoom: 1, x: 0, y: 0 };
  const pointers = new Map();
  let moved = false;
  const pinch = () => {
    const [a, b] = pointers.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
  function refresh() {
    view.x = clamp(view.x, canvas.clientWidth * view.zoom / 2);
    view.y = clamp(view.y, canvas.clientHeight * view.zoom / 2);
    controls.in.disabled = view.zoom >= 5;
    controls.out.disabled = view.zoom <= 1;
    redraw();
  }
  function zoom(factor, x, y) {
    const next = Math.max(1, Math.min(5, view.zoom * factor)), scale = next / view.zoom;
    const bounds = canvas.getBoundingClientRect();
    const dx = x === undefined ? 0 : x - bounds.left - bounds.width / 2;
    const dy = y === undefined ? 0 : y - bounds.top - bounds.height / 2;
    view.x = dx + (view.x - dx) * scale;
    view.y = dy + (view.y - dy) * scale;
    view.zoom = next;
    refresh();
  }
  function reset() {
    Object.assign(view, { zoom: 1, x: 0, y: 0 });
    pointers.clear();
    refresh();
  }
  controls.in.onclick = () => zoom(1.4);
  controls.out.onclick = () => zoom(1 / 1.4);
  controls.reset.onclick = reset;
  canvas.addEventListener('keydown', event => {
    const arrows = { ArrowLeft: [30, 0], ArrowRight: [-30, 0], ArrowUp: [0, 30], ArrowDown: [0, -30] };
    const delta = arrows[event.key];
    if (delta) {
      event.preventDefault();
      view.x += delta[0];
      view.y += delta[1];
      refresh();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const box = canvas.getBoundingClientRect();
      visit(box.left + box.width/2, box.top + box.height/2);
    }
  });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    zoom(Math.exp(-event.deltaY * .0016), event.clientX, event.clientY);
  }, { passive: false });
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointers.size >= 2) return;
    if (!pointers.size) moved = false;
    else moved = true;
    const x = event.clientX, y = event.clientY;
    pointers.set(event.pointerId, { x, y, startX: x, startY: y });
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    const x = event.clientX, y = event.clientY;
    const wasPinching = pointers.size === 2, before = wasPinching && pinch();
    const dx = x - point.x, dy = y - point.y;
    Object.assign(point, { x, y });
    if (!moved && Math.hypot(x - point.startX, y - point.startY) < 8) return;
    moved = true;
    if (before) {
      const after = pinch();
      view.x += after.x - before.x;
      view.y += after.y - before.y;
      zoom(after.distance / Math.max(1, before.distance), after.x, after.y);
    } else {
      view.x += dx;
      view.y += dy;
      refresh();
    }
  });
  function release(event) {
    const point = pointers.get(event.pointerId);
    if (!pointers.delete(event.pointerId)) return;
    if (event.type === 'pointerup' && !moved && !pointers.size &&
        Math.hypot(event.clientX - point.startX, event.clientY - point.startY) < 8) {
      visit(event.clientX, event.clientY);
    }
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, release);
  return { view, reset };
}
