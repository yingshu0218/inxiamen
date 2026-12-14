import { Group, Mesh } from 'three';
import { MeshBatch, box, litSurface, prism } from './scenery-mesh.js';

const silver = '#cdd2d0', orange = '#e6813b', glass = '#354953';
const doors = [-6.48,-2.16,2.16,6.48];

function shell(cab) {
  const batch = new MeshBatch();
  const nose = cab ? 8.53 : 9.17;
  const ring = [[-9.22,-1.38],[nose,-1.38],[9.22,-1.05],[9.22,1.05],[nose,1.38],[-9.22,1.38]];
  prism(batch, ring, .53,.98, '#414a50','#525e63');
  // The recessed dark strip behind the sliding doors is exposed when they part.
  box(batch,0,0,18.1,2.66,.98,3.21,'#27373a',glass);
  prism(batch,ring,3.18,3.62,silver,'#e3e5db');
  for (const x of [-5.2,5.2]) {
    box(batch,x,0,1.94,2.18,.15,.82,'#383f42','#41484b');
    box(batch,x,0,3.25,1.63,3.61,3.85,'#a5b2b1','#acb7b6');
  }
  for (const side of [-1,1]) {
    // Body panels stop on either side of each doorway.
    for (const [from,to] of [[-9.13,-7.12],[-5.84,-2.80],[-1.52,1.52],[2.80,5.84],[7.12,nose]]) {
      const x = (from+to)/2, width = to-from, z = side*1.365;
      box(batch,x,z,width,.045,.98,3.19,silver,silver);
      box(batch,x,z+side*.033,width,.025,1.56,1.79,orange,orange);
      box(batch,x,z+side*.036,width-.21,.027,1.99,2.94,glass,glass,litSurface.hallWindow);
    }
    if (cab) box(batch,9.19,side*.69,.09,.31,1.42,1.64,'#ead6b6','#eee4cb',litSurface.portico);
  }
  if (cab) {
    box(batch,9.20,0,.09,1.97,2.00,3.13,glass,glass,litSurface.hallWindow);
    box(batch,9.21,0,.10,2.02,1.68,1.86,orange,orange);
  } else box(batch,-9.31,0,.29,2.34,1.04,3.12,'#4a5152','#586462');
  return batch;
}

function addDoors(batch, side, slide) {
  for (const centre of doors) {
    const x = centre + slide*.321, z = side*1.398;
    box(batch,x,z,.627,.038,1.005,3.17,silver,silver);
    box(batch,x,z+side*.025,.626,.012,1.56,1.79,orange,orange);
    box(batch,x,z+side*.029,.477,.017,2.0,2.86,glass,glass,litSurface.hallWindow);
  }
}

export function metroTrainFactory(material) {
  // Geometry prototypes are attached to the scene only through pooled trains.
  const geometry = batch => batch.finish(new Group(),material,'').geometry;
  const bodies = [false,true].map(cab => {
    const batch = shell(cab);
    for (const slide of [-1,1]) addDoors(batch,-1,slide);
    const open = geometry(batch);
    for (const slide of [-1,1]) addDoors(batch,1,slide);
    return {open, closed:geometry(batch)};
  });
  const panels = [-1,1].map(slide => {
    const batch = new MeshBatch();
    addDoors(batch,1,slide);
    return geometry(batch);
  });
  return parent => {
    const group = new Group(), cars = [];
    for (let i=0;i<6;i++) {
      const car = new Group(), shapes = bodies[Number(i===0 || i===5)];
      const closed = new Mesh(shapes.closed,material), open = new Group();
      const recess = new Mesh(shapes.open,material);
      if (i===5) closed.scale.x = recess.scale.x = -1;
      open.add(recess);
      const leaves = panels.map(shape => new Mesh(shape,material));
      open.add(...leaves);
      car.add(closed,open);
      car.userData.setDoors = fraction => {
        closed.visible = fraction <= .001;
        open.visible = !closed.visible;
        leaves[0].position.x = -.62*fraction;
        leaves[1].position.x = .62*fraction;
      };
      car.userData.setDoors(0);
      group.add(car);
      cars.push(car);
    }
    parent.add(group);
    return {group,cars};
  };
}
