import survey from './island-survey.json' with { type: 'json' };
import { sportsSites as publicSupplement } from './island-public-supplement.js';

const publicSitesById = new Map(publicSupplement.map(site => [site.id, site]));

export const sportsSites = survey.map(record => {
  const supplement = publicSitesById.get(record.id);
  return supplement ? {
    ...record,
    ...supplement,
    evidence: { ...record.evidence, ...supplement.evidence },
  } : record;
});
