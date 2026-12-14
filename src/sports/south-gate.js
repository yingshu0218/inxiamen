import {localFrame,rect} from '../landmark-forms.js';

// LG04, 2025-03-20. The membrane aligns with the three smaller pitches,
// across the lane from the outdoor grass field. All heights are estimates.
const ice=localFrame([-2295.9,-799.1],-.286);
const pitch=(x,z,length)=>({
  kind:'football',surface:'turf',color:'#58744e',
  corners:rect(localFrame([x,z],-.286),0,0,27.3,length),
});
export const southGate=[
  {kind:'hall',membrane:true,corners:rect(ice,0,0,15.75,28.55),height:2.1,roofRise:5.7},
  {kind:'hall',corners:rect(ice,9.775,0,3.8,5.1),height:2.85,wall:'#93a6a4',roof:'#d6e0d9'},
  pitch(-2374.6,-777.8,37),
  pitch(-2346.1,-784.6,40),
  pitch(-2318.1,-792.85,40),
];
