import sites from './public-service-sites.json' with { type: 'json' };

// Display-only staging points for the game's traffic simulation.
export const emergencyVehicleSites = sites.flatMap(({id, kind, road}) => road?.stop ? [{
  id,
  kind: kind === 'hospital' ? 'ambulance' : kind,
  parking: road.stop,
  access: road.access,
}] : []);
