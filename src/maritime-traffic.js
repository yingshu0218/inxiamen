import {sceneTargets} from './public-transport.js';
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { createVesselFactory } from './maritime-vessels.js';
import { maritimeEvents, maritimeRoutes, maritimeStatus, sampleMaritimeVessel } from './maritime-routes.js';

function wakeMesh(profile) {
  const beam = profile.beam;
  const stern = profile.length * .49;
  const length = Math.max(beam * 3, profile.length * .46);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([
    -.35*beam,.12,stern, .35*beam,.12,stern,
    -1.25*beam,.12,stern+length, 1.25*beam,.12,stern+length,
  ],3));
  geometry.setAttribute('color', new Float32BufferAttribute([
    1,1,1,.60, 1,1,1,.60, 1,1,1,0, 1,1,1,0,
  ],4));
  geometry.setIndex([0,2,1,1,2,3]);
  return new Mesh(geometry,new MeshBasicMaterial({
    color: 0xd5eef0, transparent: true, depthWrite: false, vertexColors: true,
  }));
}

export function addMaritimeTraffic(parent, material, darkness) {
  const fleet = new Group();
  fleet.name = '西港船舶与五缘湾帆船';
  parent.add(fleet);
  const factory = createVesselFactory(material);
  const vessels = maritimeRoutes.map((route,index) => {
    const model = factory.create(route.kind,{variant: route.variant});
    const wake = wakeMesh(model.userData.vessel);
    model.name = route.id;
    wake.name = route.id + '/wake';
    fleet.add(model,wake);
    return { route, model, wake, phase: index * 1.7 };
  });
  const position = new Vector3();

  const targets=sceneTargets();
  let stamp;
  const labels={underway:'航行',approaching:'靠港',moored:'停泊',departing:'离港',sailing:'帆航'};
  function update(localSeconds,seaState=1,wind) {
    stamp=localSeconds;
    const rows=[];
    for (const { route, model, wake, phase } of vessels) {
      const state = sampleMaritimeVessel(route,localSeconds,position);
      model.visible = wake.visible = !!state;
      if (!state) continue;
      const sailing = state.status === maritimeStatus.sailing;
      const underway = Math.min(1,state.speed/2.4);
      model.userData.navigation = { status:state.status, kind:route.kind, propulsion:sailing?'sail':'power', berth:state.berth, speed:state.speed };
      factory.setLighting(model,{
        mode: sailing ? 'sail-underway' : state.status===maritimeStatus.moored ? 'berthed' : 'power-underway',
        darkness: darkness.value,
      });
      wake.visible = underway>.025;
      const swell = localSeconds * (sailing ? .63 : .18) + phase;
      const across=wind ? wind.x*Math.cos(state.heading)+wind.z*Math.sin(state.heading) : 0;
      const heel = sailing ? .14*Math.tanh(across*.65) : 0;
      const y = (sailing ? .055 : .02+.065*underway) * Math.sin(swell)*seaState;
      model.position.set(position.x, y, position.z);
      rows.push({id:route.id,route:sailing?'五缘湾外海':'东渡港区',
        label:sailing?'帆船 '+(route.variant+1):route.berth?'海天靠港货船':route.kind==='cargo'?'过境货船':'过境客船',
        status:labels[state.status],speed:state.speed,heading:state.heading,
        berth:state.berth,length:model.userData.vessel.length,
        x:position.x,z:position.z,altitude:y+(sailing?1:6),chaseScale:sailing?1.4:Math.max(4,model.userData.vessel.length/9)});
      model.rotation.set(
        (sailing ? .022 : .0025) * Math.sin(swell*.8)*seaState,
        -state.heading,
        heel + (sailing ? .032 : .007) * Math.cos(swell)*seaState,
        'YXZ'
      );
      // Surface wash follows the course at sea level without rolling with the hull.
      wake.position.copy(position);
      wake.rotation.y = -state.course;
      wake.material.opacity = underway * (sailing ? .28 : .50) * (1-.75*darkness.value);
    }
    targets.publish(rows);
  }
  return Object.assign(update,targets,{getTimetable:()=>Number.isFinite(stamp)?maritimeEvents(stamp):[]});
}
