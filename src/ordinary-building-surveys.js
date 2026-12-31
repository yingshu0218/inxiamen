import { shapeKey } from './survey-footprints.js';
import { residentialFacades } from './residential-facades.js';

const documents = import.meta.glob('./ordinary-surveys/*.json', {eager:true, import:'default'});

export function ordinaryBuildingSurvey(canPlace) {
  const placed = new Map();
  const retirements = new Map();
  const trimmed = new Map();
  const ids = new Set();
  const surveys = Object.values(documents);
  for (const survey of surveys) {
    if (survey.version!==1) throw new Error('普通建筑测绘数据版本不匹配');
    for (const {evidence, ...building} of survey.buildings) {
      const {id,height,heightSource,rings,roof,facade,datum,base=0} = building;
      if (!id || ids.has(id) || !Number.isFinite(height) || !Number.isFinite(base) ||
          base<0 || height<=base || rings[0]?.length<3 || (datum!=null && !Number.isFinite(datum))) {
        throw new Error('普通建筑测绘记录无效 ' + id);
      }
      if (roof && roof.kind!=='flat' && (!['hip','gable'].includes(roof.kind) || rings.length>1 ||
          !Number.isFinite(roof.axisDeg) || !Number.isFinite(roof.rise) || roof.rise<=0 || roof.rise>=height)) {
        throw new Error('普通建筑测绘屋面数据无效 ' + id);
      }
      if (roof?.crown != null && (roof.kind !== 'flat' || rings.length !== 1 ||
          !Number.isFinite(roof.axisDeg) || height < 10 || base || roof.openBays != null ||
          !['band','grid','round','square','slab','school','balcony','fan'].includes(roof.crown))) {
        throw new Error('沿海楼顶数据无效 ' + id);
      }
      if ((roof?.crown === 'fan' && (rings[0].length < 8 || rings[0].length%2)) ||
          (roof?.gallery && (roof.kind !== 'hip' || rings[0].length !== 4 || base || height < 12))) {
        throw new Error('沿街建筑轮廓无效 ' + id);
      }
      if (roof?.openBays != null && (roof.kind !== 'flat' || rings.length !== 1 ||
          rings[0].length !== 4 || base <= 0 || !Number.isInteger(roof.openBays) || roof.openBays < 1)) {
        throw new Error('开敞长棚数据无效 ' + id);
      }
      if (facade && (!roof || (facade.kind === 'residential' ?
          building.use !== 1 || !Object.hasOwn(residentialFacades, facade.profile?.type) :
          !['masonry','ribbon'].includes(facade.kind) || (facade.axisDeg != null && !Number.isFinite(facade.axisDeg))))) {
        throw new Error('普通建筑测绘立面数据无效 ' + id);
      }
      ids.add(id);
      if (canPlace(building)) placed.set(id,{
        ...building,
        base:building.base??0,
        mappedHeight:heightSource>=2,
        ordinarySurvey:true,
        reviewedDistrict:true,
        correctedResidentialFootprint:true,
      });
    }
  }
  // A new hand-built frontage may occupy a previous cut piece. Establish
  // exact, unconditional withdrawals before testing the remaining pieces,
  // otherwise a retired remnant can resurrect its entire unsplit parent.
  const withdrawn = new Set();
  for (const survey of surveys) for (const {rings,base=0,keep=[],requires=[]} of survey.retire) {
    if (!keep.length && requires.every(id=>placed.has(id))) withdrawn.add(base + ':' + shapeKey(rings));
  }
  for (const survey of surveys) {
    for (const {rings,base=0,keep=[],requires=[],afterRoadTrim=false} of survey.retire) {
      if (requires.some(id=>!ids.has(id))) throw new Error('普通建筑测绘缺少替换编号 ' + requires.join(','));
      if (requires.some(id=>!placed.has(id))) continue;
      if (keep.some(rings=>!withdrawn.has(base + ':' + shapeKey(rings)) && !canPlace({rings}))) continue;
      const key = base + ':' + shapeKey(rings);
      if (retirements.has(key)) throw new Error('普通建筑测绘重复清退 ' + key);
      if (afterRoadTrim) {
        if (keep.length) throw new Error('路边修边后仅可清退完整轮廓');
        trimmed.set(key,requires);
      }
      retirements.set(key,keep);
    }
  }
  return {
    volumes:placed.values(),
    // Some legacy volumes only acquire their surveyed outline after a
    // courtyard cut or a lane setback. Never match the uncut parent by extent.
    retiredAfterTrim(body) {
      if (!trimmed.size || body.lot || body.surveyedVolume || body.neicuoaoRoof) return false;
      // A successor may deliberately reuse the exact wall left by a road
      // setback. Retire the old body, never that named replacement.
      const replacements = trimmed.get((body.base??0) + ':' + shapeKey(body.rings));
      return !!replacements && !replacements.includes(body.id);
    },
    replace(body) {
      if (body.lot || body.surveyedVolume || body.neicuoaoRoof) return;
      if (!retirements.size) return;
      const base = (body.base??0) + ':';
      const kept = retirements.get(base + shapeKey(body.rings));
      // Subsequent field surveys can retire an exact remnant of an earlier
      // clearance (e.g. the slivers beside the Hongwen running track).
      // Only a committed, unconditional removal of that shape suppresses it.
      return kept?.filter(rings => retirements.get(base + shapeKey(rings))?.length !== 0);
    },
  };
}
