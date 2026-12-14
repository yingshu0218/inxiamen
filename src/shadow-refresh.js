// Preserve the remainder between draws so 24 updates/s on a 30 Hz display
// does not truncate to one update every other draw. Never retry missed draws.
export function createShadowRefresh() {
  let next = 0, lastFrame = -1, frameMs = 33;
  return function due(now, height, compact, playback, invalidate) {
    const elapsed = now - lastFrame;
    if (lastFrame >= 0 && elapsed > 2 && elapsed < 180) {
      frameMs += .08 * (elapsed - frameMs);
    }
    lastFrame = now;
    const slow = compact || frameMs > 46;
    const baseHz = height < 1200 ? 24 : 15;
    const hz = Math.min(slow ? 16 : 30, baseHz * (slow ? .5 : 1) * Math.max(1, playback));
    if (!invalidate && now < next) return false;
    const interval = 1000 / hz;
    next = invalidate || now - next >= interval ? now + interval : next + interval;
    return true;
  };
}
