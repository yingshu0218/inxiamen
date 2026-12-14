// Read current authored parcels and predicates via the same Vite module resolution as the game.
import {text} from 'node:stream/consumers';
import {createServer} from 'vite';

const vite=await createServer({configFile:false,logLevel:'error',server:{ws:false,middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}});
try {
  const load=name=>vite.ssrLoadModule('/src/'+name+'.js');
  if(process.argv.includes('--building-rings')){
    const east=await load('east-district-layout'),jfc=await load('jfc-layout'),halls=await load('venue-layout');
    console.log(JSON.stringify([
      ...[...east.phaseOneBuildings,...east.phaseTwoBuildings,...east.guanyinBuildings].map(b=>b.rings[0]),
      jfc.mallA,...jfc.mallNorth,jfc.headquarters,jfc.hotel,jfc.meetingHall,jfc.musicRing,jfc.northCourt,jfc.hallD,
      halls.exhibitionMain,halls.theatreFootprint,halls.waterfrontFootprint,halls.exhibitionLink,...halls.exhibitionHalls.map(b=>b.ring),
    ]));
  }else{
    const groups=JSON.parse(await text(process.stdin));
    const {landmarkReserved}=await load('scenery-landmarks'),{siliReserved}=await load('sili-layout');
    const {airportFrame,airportWorksReserved}=await load('airport-layout'),{runway}=await load('route');
    const {airportIndustryBuilding}=await load('airport-industry-layout'),{nanhuBuildingsReserved}=await load('downtown-landmark-layout');
    const frame=airportFrame(runway);
    const reservedPoint=([x,z])=>landmarkReserved(x,z)||siliReserved(x,z)||airportIndustryBuilding(x,z)||
      airportWorksReserved(frame,x,z)||nanhuBuildingsReserved(x,z);
    if(process.argv.includes('--points')){
      console.log(JSON.stringify(groups.map(points=>points.some(reservedPoint))));
    }else{
      const {lianqianFootprintPieces}=await load('lianqian-frontages');
      const {eastDistrictFootprintPieces}=await load('east-district-layout');
      const {publicServiceFootprintPieces}=await load('public-service-footprints');
      console.log(JSON.stringify(groups.map(({ring,points})=>{
        const c=[0,1].map(k=>ring.reduce((s,v)=>s+v[k],0)/ring.length);
        const building={rings:[ring]};
        if(lianqianFootprintPieces(building)!==undefined || eastDistrictFootprintPieces(building)!==undefined || publicServiceFootprintPieces(building)!==undefined || landmarkReserved(...c,ring))return true;
        return points.some(reservedPoint);
      })));
    }
  }
} finally {await vite.close();}
