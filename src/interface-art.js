import { crossingViews, mapRoute, stations, runway, sunlightView, venueViews } from './route.js';
import { arrivalMap, arrivalStops } from './airliner-arrival.js';
import { brtChartLines, brtViews } from './brt-layout.js';
import { drawExpoChart } from './parks/yuanbo-ground/chart.js';

const symbols = {
  shuffle: '<path d="M3 6h2.3c5.6 0 7.2 12 13 12H21m-3-3 3 3-3 3M3 18h2.3c2 0 3.3-1.6 4.8-3.7m3.7-5C15.2 7.5 16.6 6 18.3 6H21m-3-3 3 3-3 3"/>',
  sound:
    '<path d="M3 9h4l5-4v14l-5-4H3z"/><path d="M15.5 8.5a5 5 0 0 1 0 7m2.7-10a9.4 9.4 0 0 1 0 13"/>',
  muted: '<path d="M3 9h4l5-4v14l-5-4H3z"/><path d="m16.5 9 5 6m0-6-5 6"/>',
  help: '<circle cx="12" cy="12" r="9.4"/><path d="M9.5 8.8a2.55 2.55 0 0 1 5 .65c0 1.8-2.5 2.2-2.5 4.1"/><path d="M12 16.2h.02"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="2.6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20.5 14.1A8.9 8.9 0 0 1 9.9 3.5a8.8 8.8 0 1 0 10.6 10.6Z"/>',
  helicopter: '<path d="M7 4h14m-7 0v4m-5 3H4L2 7v6l7 .8A4 4 0 0 0 13 17h6c4 0 3.5-4 0-7a7 7 0 0 0-5-2h-2q-3 0-3 3ZM16 8.5V13h5M12 17v3m6-3v3m-9 0h11l2-1"/>',
  landing: '<path d="m3 7 2 .4 2.5 3.3 4.2 1.1-2.3-6.7 2 .4 4.4 7.4 4.2 1.2c2 .6 1.6 2.8-.6 2.3l-13.6-3.6L3 7Z"/><path d="M3 20h18"/>',
  rate: '<path d="m3.5 6.5 7.5 5.5-7.5 5.5zM12.5 6.5 20 12l-7.5 5.5z"/>',
  pilot:
    '<path d="m3 13 7-2 2-7 2 0 .8 6 5.8 3.2-.3 1.6-6.2-1-1.4 5 2 2-1 .9-3-1.6-2 .5.3-1.6 1.3-1.8.1-4.6-7.4.9z"/>',
  camera:
    '<rect x="2.3" y="6.2" width="19.4" height="13.8" rx="2.5"/><path d="m7.2 6 1.5-2h6.6l1.5 2"/><circle cx="12" cy="13" r="3.4"/>',
  explore: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/><path d="m12 7 4.7 9.6-4.7-2-4.7 2L12 7Z"/>',
  map: '<path d="m2.5 5.7 6-2.5 7 2.5 6-2.5v15l-6 2.5-7-2.5-6 2.5zM8.5 3.7v14.1m7-11.8v14.1"/>',
  frame: '<path d="M8 3.5H3.5V8m12-4.5h5V8M3.5 16v4.5H8m12.5-4.5v4.5H16"/>',
  home: '<path d="m2.8 11 9.2-8 9.2 8M5 10v10h14V10M10 20v-6h4v6"/>',
};
export function icon(name) {
  if (name === 'tern')
    return '<svg viewBox="0 0 70 40" aria-hidden="true"><path fill="currentColor" d="M1 2c18 5 29 12 38 23 4 2 8 1 13-1.7 4.2-2.2 7.5-1.9 10.9.7l6 1.6-7.2.7c-3 .2-4.9 1-9.4 4.3-7.2 5.4-16.4 5-23.4 3.6l-9.1 3.1 5-5.8C20.6 28.5 16 22.8 12.2 17 8.2 10.7 5.5 6.1 1 2z"/><path fill="currentColor" d="m28 29-15-4 8.7 1 4.7 1.4z"/></svg>';
  return (
    '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
    (symbols[name] || '') +
    '</svg>'
  );
}
export function hydrateIcons(root = document) {
  for (const el of root.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon);
}
function surface(canvas) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (w < 1 || h < 1) return null;
  const d = Math.min(devicePixelRatio || 1, 2),
    pw = Math.round(w * d),
    ph = Math.round(h * d);
  if (canvas.width !== pw) canvas.width = pw;
  if (canvas.height !== ph) canvas.height = ph;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}
const arrivalMarks = [...arrivalStops, { id: 'threshold05', name: '高崎 05', ...runway.start }];
function chartLayout(w, h, large, airliner, exploring, view) {
  const bounds = airliner ? { left: -26000, right: 9800, top: -32300, bottom: 10100 }
    : exploring ? { left: -13400, right: 14600, top: -14700, bottom: 9700 }
    : { left: -9400, right: 10800, top: -13300, bottom: 7400 };
  const margin = large ? 14 : 5,
    scale = Math.min(
      (w - 2 * margin) / (bounds.right - bounds.left),
      (h - 2 * margin) / (bounds.bottom - bounds.top)
    ) * (view?.zoom ?? 1);
  const centerX = (bounds.left + bounds.right) / 2,
    centerZ = (bounds.top + bounds.bottom) / 2;
  const screenX = w / 2 + (view?.x ?? 0), screenY = h / 2 + (view?.y ?? 0);
  return { scale, centerX, centerZ, screenX, screenY,
    tx: (x) => screenX + (x - centerX) * scale,
    ty: (z) => screenY + (z - centerZ) * scale };
}
export function chartPoint(canvas, clientX, clientY, airliner, exploring, view) {
  const { left, top, width, height } = canvas.getBoundingClientRect();
  const { scale, centerX, centerZ, screenX, screenY } = chartLayout(width, height, true, airliner, exploring, view);
  return {
    x: centerX + (clientX - left - screenX) / scale,
    z: centerZ + (clientY - top - screenY) / scale,
  };
}
const islandMarks = [...stations.slice(0, -1), sunlightView, ...crossingViews, ...venueViews.filter(({ chartName }) => chartName)];
const chartTargets = new WeakMap();
const pinRadius = 2.6;
const hitBox = (box, x, y, pad = 0) =>
  x >= box.left - pad && x <= box.right + pad && y >= box.top - pad && y <= box.bottom + pad;
const overlap = (a, b, gap = 0) =>
  a.left < b.right + gap && a.right > b.left - gap &&
  a.top < b.bottom + gap && a.bottom > b.top - gap;

export function chartRouteAt(canvas, clientX, clientY) {
  const bounds = canvas.getBoundingClientRect(), x = clientX - bounds.left, y = clientY - bounds.top;
  const layout = chartTargets.get(canvas)?.layout;
  if (!layout?.line) return;
  const { line, tx, ty } = layout;
  let nearest, distance = 10;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i-1], [bx, bz] = line[i];
    const dx = tx(bx) - tx(ax), dy = ty(bz) - ty(az);
    if (!dx && !dy) continue;
    const t = Math.max(0, Math.min(1, ((x-tx(ax))*dx + (y-ty(az))*dy)/(dx*dx+dy*dy)));
    const gap = Math.hypot(x-tx(ax)-dx*t, y-ty(az)-dy*t);
    if (gap < distance) {
      distance = gap;
      nearest = { x: ax + (bx-ax)*t, z: az + (bz-az)*t };
    }
  }
  return nearest;
}

export function chartLabelAt(canvas, clientX, clientY) {
  const bounds = canvas.getBoundingClientRect(), x = clientX - bounds.left, y = clientY - bounds.top;
  const targets = chartTargets.get(canvas);
  if (!targets || !hitBox({ left: 0, top: 0, right: bounds.width, bottom: bounds.height }, x, y)) return;
  let pin, gap = 9;
  for (const mark of targets.pins) {
    const distance = Math.hypot(x - mark.x, y - mark.y);
    if (distance <= gap) { pin = mark; gap = distance; }
  }
  if (gap <= pinRadius) return pin.site;
  // Pins are painted over labels. Their touch padding must never cover nearby text.
  const label = targets.labels.findLast(box => hitBox(box, x, y)) ??
    targets.labels.findLast(box => hitBox(box, x, y, 2));
  return label?.site ?? pin?.site;
}

function placeChartLabels(ctx, pins, width, height) {
  const labels = [];
  // Give the neighboring airport and Xiangyu labels distinct positions first.
  const priority = { 'ftz-xiangyu': 2, airport: 1 };
  const ordered = pins.toSorted((a, b) => (priority[b.site.id] ?? 0) - (priority[a.site.id] ?? 0));
  const pinBoxes = pins.map(({ x, y }) => ({
    left: x - pinRadius, right: x + pinRadius, top: y - pinRadius, bottom: y + pinRadius,
  }));
  for (const pin of ordered) {
    const { site, x, y, shift } = pin;
    const text = site.chartName ?? site.name;
    const { width: advance, actualBoundingBoxAscent = 10, actualBoundingBoxDescent = 2 } = ctx.measureText(text);
    const [dx, dy] = shift;
    const offsets = [shift, [dx, dy - 6], [dx, dy + 6], [-dx, dy],
      [8, -7], [-8, -7], [8, 14], [-8, 14], [12, -19], [-12, -19],
      [16, 22], [-16, 22], [18, -30], [-18, -30], [20, 32], [-20, 32]];
    for (const [horizontal, vertical] of offsets) {
      const u = x + horizontal, v = y + vertical;
      const left = horizontal < 0 ? u - advance : u;
      const box = { site, pin, text, u, v, left, right: left + advance,
        relocated: horizontal !== dx || vertical !== dy,
        top: v - actualBoundingBoxAscent, bottom: v + actualBoundingBoxDescent, align: horizontal < 0 ? 'right' : 'left' };
      if (box.left < 2 || box.right > width - 2 || box.top < 2 || box.bottom > height - 2 ||
        pinBoxes.some(mark => overlap(mark, box, 1)) || labels.some(other => overlap(other, box, 3))) continue;
      labels.push(box);
      break;
    }
  }
  return labels;
}
export function drawChart(canvas, islands, flight = null, large = false, relief = null, airliner = !!flight?.airliner, exploring = false, showBrt = false, view = null, display = null) {
  if (!islands) return;
  const s = surface(canvas);
  if (!s) return;
  const { ctx, w, h } = s;
  const pins = [];
  const { scale, tx, ty } = chartLayout(w, h, large, airliner, exploring, view);
  function ring(list) {
    ctx.beginPath();
    list.forEach(([x, z], i) => (i ? ctx.lineTo(tx(x), ty(z)) : ctx.moveTo(tx(x), ty(z))));
    ctx.closePath();
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const shaded = large && relief?.complete && relief.naturalWidth>0;
  if (large) {
    if (shaded && airliner) {
      ctx.globalAlpha = .50;
      ctx.drawImage(relief, tx(-42000), ty(-35000), 84000 * scale, 67500 * scale);
      ctx.globalAlpha = 1;
    } else if (shaded) ctx.drawImage(relief,tx(-19000),ty(-16000),38000*scale,32000*scale);
    ctx.strokeStyle = 'rgba(205,222,207,.065)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    if (!airliner || !shaded) {
      for (const item of islands.neighbors) {
        ring(item);
        ctx.fillStyle = '#334c49';
        if (!shaded) ctx.fill();
        ctx.strokeStyle = '#6d80704d';
        ctx.stroke();
      }
    }
  }
  for (const item of [islands.xiamen, islands.gulangyu]) {
    ring(item);
    ctx.fillStyle = large ? '#53665c' : 'rgba(14,38,39,.3)';
    if (!shaded) ctx.fill();
    ctx.strokeStyle = large ? '#c1c5a6' : '#f9e6b9';
    ctx.lineWidth = large ? 1.45 : 1.25;
    ctx.stroke();
  }
  if(large&&!airliner)drawExpoChart(ctx,tx,ty,scale,w,h,display?.kind==='city');
  const circuit = flight?.rotorcraft && (!large || display?.kind === 'city');
  const line = circuit ? flight.track : display?.kind === 'city' ? null : airliner ? arrivalMap : mapRoute;
  if (line) {
    ctx.strokeStyle = circuit ? '#82ffda' : airliner ? '#9fe4ee' : large ? '#f0c882' : '#f6d8a3';
    ctx.lineWidth = large ? 1.5 : 1.05;
    ctx.setLineDash(large ? [3.8, 3.4] : [2.5, 3]);
    ctx.beginPath();
    line.forEach(([x, z], i) => (i ? ctx.lineTo(tx(x), ty(z)) : ctx.moveTo(tx(x), ty(z))));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (showBrt) {
    ctx.beginPath();
    for (const line of brtChartLines)
      line.forEach(([x, z], i) => i ? ctx.lineTo(tx(x), ty(z)) : ctx.moveTo(tx(x), ty(z)));
    ctx.strokeStyle = '#183c47';
    ctx.lineWidth = 4.3;
    ctx.stroke();
    ctx.strokeStyle = '#82cde9';
    ctx.lineWidth = 2.25;
    ctx.stroke();
    ctx.fillStyle = '#e0f7ff';
    for (const station of brtViews) {
      ctx.beginPath();
      ctx.arc(tx(station.x), ty(station.z), 1.68, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const marks = display?.kind === 'city' ? display.sites :
    airliner ? arrivalMarks : display?.kind === 'route' ? stations : islandMarks;
  for (const station of marks) {
    const crossing = !!station.view;
    const x = tx(station.x),
      y = ty(station.z);
    if (large) {
      const shift = station.chartOffset ?? {
        '787-full': [8, 5], '787': [-10, 13], '787-short': [-10, 13], '787-city': [-8, -7], '787-harbor': [-6, 13],
        '787-final': [-8, 0], '787-taxi': [8, -18], threshold05: [8, -2],
        airport: [-8, -8],
        wuyuan: [8, -4],
        lake: [13, -4],
        broadcast: [10, -18],
        railway: [11, 10],
        park: [-12, 7],
        campus: [19, 14],
        temple: [18, -7],
        mountain: [8, -3],
        beach: [10, 6],
        bridge: [-6, 27],
        island: [-12, 13],
        zhongshan: [18,-3],
        ferry: [-14,-7],
        lujiang: [-9,-24],
        haicang: [-8, -6],
      }[station.id] ?? [8, -6];
      if (x >= 0 && x <= w && y >= 0 && y <= h) pins.push({ site: station, x, y, shift, crossing });
    } else drawPin(x, y, crossing, 1.8);
  }
  function drawPin(x, y, crossing, radius) {
    ctx.beginPath();
    ctx.fillStyle = airliner || crossing ? '#c3f0e1' : '#ffe5b6';
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  if (large) {
    ctx.font = '11px system-ui,sans-serif';
    const labels = placeChartLabels(ctx, pins, w, h);
    chartTargets.set(canvas, { pins, labels, layout: { line, tx, ty } });
    for (const { site, pin, u, v, relocated } of labels) {
      if (relocated || pin.crossing || ['park','campus','temple','bridge','zhongshan','ferry','lujiang','broadcast'].includes(site.id)) {
        ctx.beginPath();
        ctx.moveTo(pin.x, pin.y);
        ctx.lineTo(u, v - 3);
        ctx.strokeStyle = '#cabb95';
        ctx.lineWidth = .7;
        ctx.stroke();
      }
    }
    for (const { pin, text, u, v, align } of labels) {
      ctx.textAlign = align;
      ctx.strokeStyle = '#263f3a';
      ctx.lineWidth = 3;
      ctx.strokeText(text, u, v);
      ctx.fillStyle = pin.crossing ? '#c3f0e1' : '#f7edd4';
      ctx.fillText(text, u, v);
    }
    for (const pin of pins) drawPin(pin.x, pin.y, pin.crossing, pinRadius);
    ctx.fillStyle = '#e4d9bc';
    ctx.font = '11px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('N', w - 17, 17);
    ctx.beginPath();
    ctx.moveTo(w - 17, 20);
    ctx.lineTo(w - 19.8, 29);
    ctx.lineTo(w - 17, 27);
    ctx.lineTo(w - 14.3, 29);
    ctx.closePath();
    ctx.fill();
  }
  if (display?.selection) {
    const { x, z } = display.selection;
    ctx.beginPath();
    ctx.arc(tx(x), ty(z), 6, 0, Math.PI*2);
    ctx.strokeStyle = '#163337';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = '#f8ead0';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (flight) {
    ctx.save();
    ctx.translate(tx(flight.x), ty(flight.z));
    ctx.rotate(flight.heading);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(0, 2.8);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fillStyle = display?.kind === 'route' ? '#ffbd6e' : exploring ? '#a5efdc' : '#ffbd6e';
    ctx.strokeStyle = '#2c3932';
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
export function drawCompass(canvas, heading) {
  const s = surface(canvas);
  if (!s) return;
  const { ctx, w, h } = s,
    degrees = ((((heading * 180) / Math.PI) % 360) + 360) % 360,
    cx = w / 2,
    px = w / 103;
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  ctx.textAlign = 'center';
  ctx.font = '11px system-ui';
  ctx.lineWidth = 1;
  for (let a = Math.floor((degrees - 52) / 5) * 5; a <= degrees + 52; a += 5) {
    const x = cx + (a - degrees) * px,
      angle = ((a % 360) + 360) % 360,
      fade = Math.min(1, (w / 2 - Math.abs(x - cx)) / 18);
    if (fade < 0) continue;
    ctx.globalAlpha = fade;
    ctx.strokeStyle = '#fff2d6b5';
    ctx.beginPath();
    ctx.moveTo(x, h - 13);
    ctx.lineTo(x, h - (angle % 15 === 0 ? 20 : 16));
    ctx.stroke();
    if (angle % 45 === 0 || (w > 205 && angle % 15 === 0)) {
      ctx.fillStyle = '#fff3d8';
      ctx.fillText(angle % 45 === 0 ? names[angle / 45] : String(angle), x, h - 25);
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffd49c';
  ctx.beginPath();
  ctx.moveTo(cx, h - 11);
  ctx.lineTo(cx - 3.4, h - 5);
  ctx.lineTo(cx + 3.4, h - 5);
  ctx.closePath();
  ctx.fill();
  canvas.setAttribute('aria-label', '航向 ' + Math.round(degrees) + ' 度');
}
