export function northCrossingTransit(parent, roads, brtModels) {
  const brt = roads.find((road) => road.brt);
  const busFleet = Array.from({length: 4}, (_, i) => {
    const direction = i % 2 ? -1 : 1, express = i < 2;
    const bus = brtModels.create(parent, express ? '快1' : '快2', express ? '厦门北站' : '同安枢纽', express);
    const returning = brt.step(direction > 0 ? 1 : 0).z > brt.center.z;
    const sample = (s,out) => {
      const u = direction > 0 ? s : brt.length - s;
      return out.set(...brt.at(brt.step(u/brt.length), direction*2.30, .042));
    };
    return { bus, sample, returning };
  });
  return (time, eye) => {
    const seeBuses = Math.hypot(eye.x - brt.center.x, eye.z - brt.center.z) < 5400;
    for (let i = 0; i < busFleet.length; i++) {
      const { bus, sample, returning } = busFleet[i];
      const s = ((.16 + i * .187 + time * 14.5 / brt.length) % 1) * brt.length;
      bus.group.visible = seeBuses && s > 10 && s < brt.length - 10;
      if (!bus.group.visible) continue;
      const p = brt.step((i % 2 ? brt.length - s : s) / brt.length);
      const near = Math.hypot(eye.x - p.x, eye.z - p.z) < 410;
      bus.place(s,sample,near);
      bus.show({ returning },near);
    }
  };
}
