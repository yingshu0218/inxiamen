import baseFeatures from './features.json' with {type:'json'};
import baseSites from './sites.json' with {type:'json'};

// Each contributor owns one set of local indices. Resolve offsets once for rendering and audit.
const supplements=import.meta.glob('./supplements/*.json',{eager:true,import:'default'});
export const expoFeatures=[...baseFeatures];
export const expoSites=[...baseSites];
for(const {features,sites} of Object.values(supplements)){
  const offset=expoFeatures.length;
  expoFeatures.push(...features);
  expoSites.push(...sites.map(site=>({...site,assets:site.assets.map(index=>index+offset)})));
}
