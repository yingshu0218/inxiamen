import { readFileSync } from 'node:fs';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { createServer } from 'vite';

const vite = await createServer({ configFile:false, logLevel:'error',
  server:{ middlewareMode:true, hmr:false, watch:null } });
try {
  const [{ AirlinerArrival, arrivalStops }, { FlightCamera }, { elevationField, reliefCoverage },
    { gradeAirport }, { runway, runwayFrame }] = await Promise.all(['airliner-arrival','view',
    'geography','airport-layout','route'].map(p => vite.ssrLoadModule('/src/' + p + '.js')));
  const geoFile = p => readFileSync('public/geo/' + p);
  const coarse = JSON.parse(geoFile('manifest.json'));
  const fine = JSON.parse(geoFile('xiamen-relief.json'));
  const field = (grid, name) => {
    const bytes = geoFile(name);
    const samples = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
    gradeAirport(runway, grid, samples);
    return elevationField(grid, samples, grid.metresPerUnit);
  };
  const outerHeight = field(coarse,'terrain.bin'), innerHeight = field(fine,fine.file);
  const inFine = reliefCoverage(fine);
  const heightAt = (x,z) => Math.max(0, (inFine(x,z) ? innerHeight : outerHeight)(x,z));
  const group = new Group();
  const aircraft = { group, chaseScale:5.8, windowAnchor:new Vector3(2.89,1.05,17.7), setCameraMode(){} };
  const camera = new PerspectiveCamera(55,16/9,.55,82000);
  const rig = new FlightCamera(camera, aircraft, {heightAt}, {addEventListener(){}});
  const round = n => +n.toFixed(2);
  const vec = p => p.toArray().map(round);
  const modes = ['chase','rightWindow','leftWindow','aerial'];
  const projectedCells = [];
  function ground(u,v) {
    const ray = new Vector3(u,v,.5).unproject(camera).sub(camera.position).normalize();
    const pointAt = distance => camera.position.clone().addScaledVector(ray,distance);
    const gap = p => p.y - heightAt(p.x,p.z);
    let lo = 0;
    for (let hi=8;hi<=3500;hi+=8) {
      if (gap(pointAt(hi)) > 0) { lo=hi; continue; }
      let upper=hi;
      for (let i=0;i<12;i++) {
        const mid=(lo+upper)/2;
        if (gap(pointAt(mid)) > 0) lo=mid;
        else upper=mid;
      }
      return vec(pointAt(upper));
    }
    return null;
  }
  for (const id of ['787-short','787-final']) {
    const stop = arrivalStops.find(s=>s.id===id);
    const flight = new AirlinerArrival(5.36);
    flight.spawnAt(stop.distance);
    const entries=[];
    let contact;
    for (let tick=0;tick<=4600;tick++) {
      if (flight.grounded && contact === undefined) contact=round(tick/60);
      if ([0,4,8,12,16,20,24,28,30,34,38,44,50,54,56,60,64,68,72].includes(tick/60) && !flight.grounded) {
        group.position.set(flight.x,flight.altitude,flight.z);
        group.rotation.set(flight.pitch,-flight.heading,-flight.bank,'YXZ');
        camera.rotation.set(0,-flight.heading,0);
        const views={};
        for (const mode of modes) {
          rig.setMode(mode,flight);
          if (mode==='chase') { rig.reset(flight.heading,2.64); rig.tilt=.16; }
          // Heading-aligned aerial mode is a diagnostic forward view. Normal
          // gameplay inherits orientation from the previous camera instead.
          if (mode==='aerial') rig.reset(flight.heading);
          rig.update(flight);
          camera.updateMatrixWorld(true);
          views[mode] = { eye:vec(camera.position), direction:vec(camera.getWorldDirection(new Vector3())),
            quaternion:camera.quaternion.toArray(), fov:camera.fov, ground:[.35,0,-.35,-.70].map(v=>[-.8,-.4,0,.4,.8].map(u=>ground(u,v))) };
        }
        entries.push({ t:tick/60, position:vec(group.position), along:round(runwayFrame(flight.x,flight.z).along),
          heading:round(flight.heading*180/Math.PI), phase:flight.phase, views });
      }
      flight.update(1/60);
    }
    projectedCells.push({id, distanceBeforeThreshold:id==='787-short'?4800:2350, contact, entries});
  }
  console.log(JSON.stringify({aspect:'16:9', ndc:{columns:[-.8,-.4,0,.4,.8],rows:[.35,0,-.35,-.70]},
    axis:'[x,y,z], metres', entries:projectedCells},null,2));
} finally { await vite.close(); }
