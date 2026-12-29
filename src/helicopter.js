import { helicopterModel } from './helicopter-model.js';
import { helicopterTarget, sampleHelicopter } from './helicopter-route.js';

const rpm = 2 * Math.PI / 60;
export const helicopterViews = ['chase', 'front', 'nose'];
export function createHelicopter(scene, sky) {
  const {group, main, tail, near, far} = helicopterModel(sky);
  const target = helicopterTarget();
  scene.add(group);

  // Use elapsed scene time for both shafts and the circuit. Changing the
  // time of day or reopening a panel must not teleport the aircraft.
  function update(seconds) {
    sampleHelicopter(seconds, target);
    group.position.set(target.x, target.altitude, target.z);
    group.rotation.set(target.pitch, -target.heading, -target.bank, 'YXZ');
    main.rotation.y = seconds * 389 * rpm;
    tail.rotation.x = seconds * 1967 * rpm;
  }
  function detail(eye, noseView) {
    const distance = group.position.distanceToSquared(eye);
    group.visible = !noseView && distance < 8500 ** 2;
    near.visible = distance < 850 ** 2;
    far.visible = !near.visible;
  }
  function dispose() {
    group.removeFromParent();
    const resources = new Set();
    group.traverse(({geometry, material}) => {
      if (geometry) resources.add(geometry);
      if (material) resources.add(material);
      if (material?.map) resources.add(material.map);
    });
    for (const resource of resources) resource.dispose();
  }
  update(0);
  return {group, target, update, detail, dispose};
}
