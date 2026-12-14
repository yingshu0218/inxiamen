import * as THREE from 'three';

const maximumDrops = 560;
const wrap = (value, period) => value - period * Math.floor(value / period + .5);

export function createLocalPrecipitation(scene) {
  const positions = new Float32Array(maximumDrops * 6);
  const drops = new THREE.BufferGeometry();
  drops.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  const rain = new THREE.LineSegments(drops, new THREE.LineBasicMaterial({
    color:0xbecfdc, transparent:true, depthWrite:false,
  }));
  rain.name = '近场降雨';
  rain.visible = rain.frustumCulled = false;
  scene.add(rain);

  // Deterministic seeds make a repeat visit to the same shower reproducible.
  let seed = 7949;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const seeds = Float32Array.from({ length:maximumDrops * 3 }, random);
  const drift = new THREE.Vector3();
  const strike = new THREE.Vector4();
  const channel = new Float32Array(24 * 6);
  const branch = new THREE.BufferGeometry();
  branch.setAttribute('position', new THREE.BufferAttribute(channel, 3).setUsage(THREE.DynamicDrawUsage));
  const bolt = new THREE.LineSegments(branch, new THREE.LineBasicMaterial({
    // The emissive channel lights the intervening mist. Its visibility falls
    // with range below; terrain depth and the near-cloud composite still occlude it.
    color:0xd9e6ff, transparent:true, depthWrite:true, fog:false,
    blending:THREE.AdditiveBlending, toneMapped:false,
  }));
  bolt.name = '雷雨放电';
  bolt.visible = bolt.frustumCulled = false;
  scene.add(bolt);

  const direction = new THREE.Vector3();
  function placeStrike(camera, base, depth, time, terrainAt) {
    camera.getWorldDirection(direction);
    const heading = Math.atan2(direction.x, direction.z) + .21 * Math.sin(Math.floor(time) * 1.71);
    const distance = Math.max(1350, (camera.position.y - base) * 2.15);
    const x = camera.position.x + Math.sin(heading) * distance;
    const z = camera.position.z + Math.cos(heading) * distance;
    const bottom = Math.max(0, terrainAt(x, z));
    const top = Math.max(bottom + 180, base + .39 * depth);
    strike.set(x, top, z, 0);
    bolt.position.set(x, bottom, z);
    let lastX = 0, lastZ = 0, lastY = top - bottom;
    for (let i = 0; i < 16; i++) {
      const t = (i + 1) / 16;
      const nextX = 125 * t + 38 * Math.sin(i * 3.2 + heading) + 19 * Math.cos(i * 1.3);
      const nextZ = 105 * t + 32 * Math.sin(i * 2.61 + heading);
      const nextY = (top - bottom) * (1 - t);
      channel.set([lastX,lastY,lastZ,nextX,nextY,nextZ], i * 6);
      if (i % 2 === 0)
        channel.set([nextX,nextY,nextZ,nextX - 68,nextY - 43,nextZ + 37], (16 + i / 2) * 6);
      lastX = nextX; lastY = nextY; lastZ = nextZ;
    }
    branch.attributes.position.needsUpdate = true;
  }

  function update(dt, state, camera, field, flash, terrainAt) {
    const base = field.airBase.value, depth = field.airHeight.value;
    const heightFade = 1 - THREE.MathUtils.smoothstep(camera.position.y, base + .55 * depth, base + 1.35 * depth);
    const amount = state.rain * heightFade;
    const visibleDrops = amount > .025 ? Math.round(maximumDrops * Math.pow(amount, .72)) : 0;
    rain.visible = visibleDrops > 0;
    drops.setDrawRange(0, 2 * visibleDrops);
    if (rain.visible) {
      const wind = field.airFlow.value, speed = 16 + 12 * amount;
      const vx = .58 * wind.x, vz = .58 * wind.y;
      drift.x = wrap(drift.x + dt * vx, 64);
      drift.y = wrap(drift.y - dt * speed, 52);
      drift.z = wrap(drift.z + dt * vz, 64);
      rain.position.copy(camera.position);
      rain.material.opacity = .21 + .43 * amount;
      const trail = .041 + .054 * amount;
      for (let i = 0; i < visibleDrops; i++) {
        const j = i * 3, k = i * 6;
        const x = wrap(64 * seeds[j] + drift.x - camera.position.x, 64);
        const y = wrap(52 * seeds[j + 1] + drift.y - camera.position.y, 52);
        const z = wrap(64 * seeds[j + 2] + drift.z - camera.position.z, 64);
        positions[k] = x; positions[k + 1] = y; positions[k + 2] = z;
        positions[k + 3] = x - vx * trail;
        positions[k + 4] = y + speed * trail;
        positions[k + 5] = z - vz * trail;
      }
      drops.attributes.position.needsUpdate = true;
    }
    if (flash > 0 && !bolt.visible) placeStrike(camera, base, depth, state.time, terrainAt);
    bolt.visible = flash > 0;
    strike.w = flash;
    if (bolt.visible) {
      const distance = Math.hypot(camera.position.x - strike.x, camera.position.z - strike.z);
      bolt.material.opacity = flash / (1 + distance * scene.fog.density * .24);
    }
  }
  return { rain, bolt, strike, update };
}
