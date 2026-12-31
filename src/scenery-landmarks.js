import { buildIslandRenewal } from './landmark-island-renewal.js';
import { buildCommercialSites } from './landmark-commercial.js';
import { buildIslandSignatures } from './landmark-island-signatures.js';
import { islandMuseumSites } from './island-museums/scenery.js';
import { buildHubianWaterfront } from './parks/east/scenery.js';
import { registerSports } from './sports/index.js';
import {buildHongshanRailway} from './parks/south/railway.js';
import {buildShangliShore} from './parks/south/shangli.js';
import { buildCaitangStreetscape } from './caitang-streetscape.js';
import { buildTalentCenter } from './talent-center/scenery.js';
import { buildLujiangBusiness } from './lujiang-business/scenery.js';
import { buildWandaFrontage, buildWanyueFrontage } from './east-mall-streetscape.js';
import { buildHuliServiceFront, buildMunicipalServiceFront, buildSimingServiceFront } from './civic-service-centres.js';
import { buildFirstWharf, firstWharfReserved } from './landmark-first-wharf.js';
import { buildIslandParks } from './parks/island/scenery.js';
import { registerCityGardens } from './parks/city-gardens/scenery.js';
import { replacesIslandParkFeature } from './parks/island/layout.js';
import { buildGulangyuParkCoast } from './gulangyu-park-coast.js';
import { buildPublicServices } from './landmark-public-services.js';
import { buildLianqianFrontages, buildXiamenairHQ } from './lianqian-frontages.js';
import { buildDongduPort } from './landmark-dongdu-port.js';
import { portReserved } from './dongdu-port-layout.js';
import { landmarkPartCount, mergeLandmarkSilhouette, registerLandmarkDetail } from './landmark-detail.js';
import { MeshBatch } from './scenery-mesh.js';
import { eastDistrictReserved } from './east-district-layout.js';
import { buildBinbeiOffices, buildTorchHightech } from './island-workplaces.js';
import { buildHuliCreativeDistrict } from './landmark-huli-creative.js';
import { buildXianganExpo } from './xiangan-expo/scenery.js';
import { buildJimeiCivicSquare } from './landmark-jimei-civic-square.js';
import { buildBinbeiSkyline } from './binbei-skyline.js';
import { buildGuanyinBusiness, buildSoftwareOne, buildSoftwareTwo } from './landmark-east-districts.js';
import { buildWinlandIfc } from './landmark-winland-ifc.js';
import { buildWuyuanBusiness, wuyuanBusinessReserved } from './landmark-wuyuan-business.js';
import { buildTowers, towersReserved } from './landmark-towers.js';
import { buildGulangyu, gulangyuReserved } from './landmark-gulangyu.js';
import { buildIslandHeritage } from './gulangyu-heritage.js';
import { buildSunlightTemple } from './landmark-sunlight-temple.js';
import { buildIslandWharves } from './gulangyu-wharves.js';
import { buildYanwu } from './landmark-yanwu.js';
import { buildHaicangAvenue } from './haicang-avenue/scenery.js';
import { buildHaicang, haicangReserved } from './landmark-haicang.js';
import { buildXiangan, buildJimei, buildXiamenBridge, buildGaoji } from './landmark-north-crossings.js';
import { buildNorthInscription } from './landmark-north-inscriptions.js';
import { northInscriptions, northInscriptionReserved } from './north-inscription-layout.js';

import { buildNanputuo, templeReserved } from './landmark-nanputuo.js';
import { buildJiannan, campusReserved } from './landmark-jiannan.js';
import { buildCampus } from './landmark-campus.js';
import { campusInfillReserved } from './campus-layout.js';
import { buildBailuzhou, parkReserved } from './landmark-bailuzhou.js';
import { buildZhongshan } from './landmark-zhongshan.js';
import { corridorReserved } from './yundang-corridor-layout.js';
import { buildYundangPaths } from './yundang-paths.js';
import { buildMinzuStreets } from './minzu-streets.js';
import { buildXiagang } from './xiagang-layout.js';
import { buildXiagangCourts } from './xiagang-courts.js';
import { buildShapoweiBank } from './shapowei-bank.js';
import { buildShapoweiArtWest } from './shapowei-art-west.js';
import { buildSucculents } from './parks/south/succulents.js';
import { buildFerry, buildLujiang } from './landmark-lujiang.js';
import { buildBroadcast } from './landmark-broadcast.js';
import { buildHubinRoad } from './landmark-hubin-road.js';
import { buildHubinSports } from './landmark-hubin-sports.js';
import { hubinReserved } from './hubin-layout.js';
import { railwayReserved } from './railway-layout.js';
import { buildRailwayStation } from './landmark-railway.js';
import { gaoqiRailwayReserved } from './gaoqi-railway-layout.js';
import { buildGaoqiRailway } from './landmark-gaoqi-railway.js';
import { wucunReserved } from './wucun-layout.js';
import { brtReserved } from './brt-layout.js';
import { registerStreetBatch } from './road-pavement.js';
import { litSurface as styles } from './scenery-mesh.js';
import { buildWucunRoads } from './landmark-wucun-roads.js';
import { buildWucunBuildings } from './landmark-wucun-buildings.js';
import { buildJfc, buildConferenceHotel } from './landmark-jfc.js';
import { buildExhibition, buildTheatre } from './landmark-exhibition.js';
import { buildCultureCentre } from './landmark-culture.js';
import { venueReserved } from './venue-layout.js';
import { buildDongdu } from './landmark-dongdu.js';
import { buildWeatherHill } from './landmark-weather.js';
import { buildPearlPlaza } from './huwei-pearl-plaza.js';
import { buildCivicCenter } from './landmark-civic.js';
import { westLandmarkReserved } from './west-landmark-layout.js';
import { downtownReserved } from './downtown-landmark-layout.js';
import { buildSportsGym } from './landmark-sports-gym.js';
import { buildMixc } from './landmark-mixc.js';
import { buildLinhai } from './parks/linhai/scenery.js';
import { replacesTrailFootprint } from './parks/linhai/layout.js';
import { buildJinbang, jinbangReserved } from './parks/jinbang.js';
import { buildYunhai } from './parks/yunhai/scenery.js';
import { buildBay, buildFude } from './parks/bay-fude.js';
import { siteReserved } from './parks/bay-fude-layout.js';
import { parkModelReserved } from './parks/layout.js';
import { buildZhongshanPark, buildWetland, buildExpo } from './parks/landscapes.js';
import { buildGardenExpoGround } from './parks/yuanbo-ground/scenery.js';
import { buildNanhu } from './landmark-nanhu.js';
import { buildNanhuDistrict } from './parks/nanhu/scenery.js';
import { buildLianbanGuomao } from './landmark-lianban.js';
import { buildTorchHuizhi } from './landmark-torch-huizhi.js';
import { lianbanReserved } from './lianban-layout.js';
import { buildSmXiamen } from './landmark-sm.js';
import { buildZhonghuaCity } from './landmark-zhonghua-city.js';
import { buildSeaWorld } from './landmark-sea-world.js';
import { buildDongduNeighborhood, dongduNeighborhoodReserved } from './dongdu-neighborhood.js';
import { ccReserved, seaReserved, smReserved } from './mall-landmark-layout.js';

import { tradeReserved } from './free-trade-layout.js';
import { buildFreeTrade } from './landmark-free-trade.js';

export function landmarkReserved(x, z, ring) {
  return (
    firstWharfReserved(x,z) || dongduNeighborhoodReserved(x,z,ring) || tradeReserved(x,z) ||
    wuyuanBusinessReserved(x,z,ring) || eastDistrictReserved(x,z) || portReserved(x,z,ring) ||
    replacesIslandParkFeature(x,z) || replacesTrailFootprint(x,z) || jinbangReserved(x,z) || siteReserved(x,z) || parkModelReserved(x,z) || towersReserved(x, z) || templeReserved(x, z) ||
    campusReserved(x,z) || campusInfillReserved(x,z) || corridorReserved(x,z) || parkReserved(x, z) || hubinReserved(x,z) || railwayReserved(x, z) ||
    gaoqiRailwayReserved(x, z) || wucunReserved(x, z) || brtReserved(x, z) || venueReserved(x, z) ||
    gulangyuReserved(x, z) || westLandmarkReserved(x, z) || downtownReserved(x, z) || northInscriptionReserved(x, z) ||
    lianbanReserved(x, z) || smReserved(x, z) || ccReserved(x, z) || seaReserved(x, z) ||
    (x > -6450 && x < -4930 && z > -2010 && z < -1770 && haicangReserved(x, z))
  );
}

const sites = [
  ...islandMuseumSites,
  ['蔡塘 · 吕岭路与住宅院落', buildCaitangStreetscape],
  ['湖里万达广场 · 西北入口', buildWandaFrontage],
  ['建发湾悦城 · 外广场与商业步行街', buildWanyueFrontage],
  ['厦门市政务服务中心 · 云顶北路入口', buildMunicipalServiceFront],
  ['思明区政务服务中心 · 湖滨东路入口', buildSimingServiceFront],
  ['厦门市人才服务中心 · 湖滨东路与金桥路街坊', buildTalentCenter],
  ['湖里区政务服务中心 · 枋湖南路入口', buildHuliServiceFront],
  ['本岛公园 · 园路、亲水空间与园内节点', buildIslandParks],
  ['公安、消防救援与医院', buildPublicServices],
  ['莲前西路 · 莲坂到云顶路口', buildLianqianFrontages],
  ['厦航总部 · 阶梯办公塔与酒店', buildXiamenairHQ],
  ['滨北 · 财经、振业与振兴大厦', buildBinbeiOffices],
  ['滨北 · 建业、中银与中闽大厦', buildBinbeiSkyline],
  ['湖里火炬园 · 高新广场', buildTorchHightech],
  ['湖里老工业区 · 华美空间与文创口岸', buildHuliCreativeDistrict],
  ['厦门软件园一期 · 曾厝垵南北两区', buildSoftwareOne],
  ['厦门软件园二期 · 望海路与观日路', buildSoftwareTwo],
  ['东海岸观音山 · 国际商务营运中心', buildGuanyinBusiness],
  ['五通 · 英蓝国际金融中心', buildWinlandIfc],
  ['五缘湾营运中心 · 泗水道办公组团', buildWuyuanBusiness],
  ['世茂海峡双子塔', buildTowers],
  ['演武大桥与观景平台', buildYanwu],
  ['鼓浪屿 · 八卦楼、日光岩与菽庄花园', buildGulangyu],
  ['日光岩 · 东壁摩崖石刻与岩下寺院', buildSunlightTemple],
  ['鼓浪屿 · 历史建筑与皓月园', buildIslandHeritage],
  ['鼓浪屿 · 园路、岸边石阶与印斗石', buildGulangyuParkCoast],
  ['鼓浪屿 · 三丘田、钢琴与内厝澳码头', buildIslandWharves],
  ['海沧大桥与西港引桥', buildHaicang],
  ['海沧大道 · 滨海楼群', buildHaicangAvenue],
  ['翔安大桥', buildXiangan],
  ['集美大桥与快速公交', buildJimei],
  ['厦门大桥', buildXiamenBridge],
  ['高集海堤与地铁一号线', buildGaoji],
  ['南普陀寺 · 殿堂与放生池', buildNanputuo],
  ['厦门大学 · 建南楼群与上弦场', buildJiannan],
  ['厦门大学 · 群贤、芙蓉湖、嘉庚楼群和白城校门', buildCampus],
  ['中山路 · 骑楼街与鹭江宾馆', buildZhongshan],
  ['轮渡码头 · 候船厅、登船桥与浮码头', buildFerry],
  ['厦门第一码头 · 现址接岸与双泊位', buildFirstWharf],
  ['鹭江道 · 滨海大道与海滨公园', buildLujiang],
  ['鹭江道 · 轮渡商务街坊', buildLujiangBusiness],
  ['厦港街道与铁路文化公园西口', buildXiagang],
  ['民族路、寿山路与鸿山脚下的街坊', buildMinzuStreets],
  ['厦港 · 思明南路与蜂巢山路', buildXiagangCourts],
  ['沙坡尾避风坞内岸', buildShapoweiBank],
  ['沙坡尾艺术西区', buildShapoweiArtWest],
  ['厦门园林植物园 · 多肉植物区', buildSucculents],
  ['筼筜湖 · 水上广场、筼筜书院与导流堤', buildYundangPaths],
  ['白鹭洲公园 · 白鹭女神与湖滨步道', buildBailuzhou],
  ['厦门广播电视中心 · 主楼、演播楼与卫星天线', buildBroadcast],
  ['湖滨北路 · 湖东桥与环湖步道', buildHubinRoad],
  ['厦门体育中心 · 体育场与训练场', buildHubinSports],
  ['厦门站 · 南北站房、广场与站台', buildRailwayStation],
  ['厦门高崎站 · 国铁货运Ⅰ、Ⅱ场', buildGaoqiRailway],
  ['梧村街区 · 厦禾路、站南路与快速公交', buildWucunRoads],
  ['梧村街区 · 商场、汽车站与学校', buildWucunBuildings],
  ['厦门岛 · 金融街与酒店', buildIslandSignatures],
  ['厦门岛 · 商圈与会展', buildCommercialSites],
  ['厦门岛 · 园区与滨水街区', buildIslandRenewal],
  ['建发国际大厦与 JFC 品尚中心', buildJfc],
  ['厦门国际会议中心与会议中心酒店', buildConferenceHotel],
  ['厦门国际会议展览中心 · 主馆、展厅与滨海廊台', buildExhibition],
  ['厦门海峡大剧院 · 三重挑檐与柱廊', buildTheatre],
  ['厦门文化艺术中心 · 四馆与文化街', buildCultureCentre],
  ['东渡客运码头 · 波形候船楼与浮码头', buildDongdu],
  ['狐尾山气象台 · 海上明珠观光塔与球幕影院', buildWeatherHill],
  ['海上明珠观光塔 · 塔下前场', buildPearlPlaza],
  ['厦门市政府与人民会堂', buildCivicCenter],
  ['厦门体育中心 · 综合健身馆', buildSportsGym],
  ['厦门万象城 · 商场、写字楼与跨街连廊', buildMixc],
  ['林海线 · 山水步道与上李水库拱坝', buildLinhai],
  ['湖边水库公园 · 西岸园路与开敞场地', buildHubianWaterfront],
  ['上李水库 · 库尾草坪与岸路', buildShangliShore],
  ['铁路文化公园 · 鸿山两口与万石旧线', buildHongshanRailway],
  ['金榜公园 · 北门与陈黯隐居石室', buildJinbang],
  ['云海线 · 东渡、仙岳山至湖边水库', buildYunhai],
  ['海湾公园 · 星光大道与北园草坡', buildBay],
  ['仙岳山土地公庙 · 福德广场与双阁', buildFude],
  ['五缘湾湿地公园 · 湿地与湖岸', buildWetland],
  ['厦门园林博览苑 · 杏林阁与主展岛', buildExpo],
  ['厦门园林博览苑 · 岸线与跨岛游路', buildGardenExpoGround],
  ['集美市民广场', buildJimeiCivicSquare],
  ['厦门国际博览中心 · 翔安展览中心', buildXianganExpo],
  ['中山公园 · 湖岛与南门', buildZhongshanPark],
  ['南湖公园 · 桃花岛、湖亭与后埭溪步桥', buildNanhu],
  ['南湖公园及槟榔西里', buildNanhuDistrict],
  ['莲坂国贸大厦 · 拱顶玻璃幕墙与红色钢桁架', buildLianbanGuomao],
  ['火炬园 · 荟智空间', buildTorchHuizhi],
  ['厦门 SM 城市广场 · 一期、二期与嘉禾路连廊', buildSmXiamen],
  ['中华城 · 思明南路骑楼、屋顶与台光街', buildZhonghuaCity],
  ['东渡海上世界 · 滨海商业和潮汐之眼', buildSeaWorld],
  ['东渡 · 港务大厦、邮轮城住宅与双狮街坊', buildDongduNeighborhood],
];

// Streamed pieces register collision, lamps and signs in their first build.
const streamed = new Set([buildIslandRenewal, buildCommercialSites, buildIslandSignatures, ...islandMuseumSites.map(([,build])=>build), buildCultureCentre, buildExhibition, buildRailwayStation, buildExpo, buildYanwu, buildXiangan, buildJimei, buildXiamenBridge, buildGaoji,
  buildHaicang, buildHaicangAvenue, buildTowers, buildSeaWorld, buildHubinSports, buildWetland, buildWuyuanBusiness,
  buildNanputuo, buildXiagangCourts, buildShapoweiBank, buildShapoweiArtWest, buildSucculents, buildBinbeiSkyline, buildLinhai, buildYunhai,
  buildHuliCreativeDistrict, buildXianganExpo, buildJimeiCivicSquare, buildGardenExpoGround, buildNanhuDistrict, buildTalentCenter, buildLujiangBusiness]);

// Offline exporters need the same meshes synchronously. The interactive
// loader can give the browser a chance to paint between completed sites.
export function buildLandmarks(...args) {
  const batches = landmarkBatches(...args);
  let step = batches.next();
  while (!step.done) step = batches.next();
  return step.value;
}

export function* landmarkBatches(parent, geo, material, lamps, obstacles, signs, broadcastMaterial = material, plantings) {
  buildFreeTrade(parent,geo,material,obstacles);
  registerSports(parent,geo,material,obstacles);
  registerCityGardens(parent,geo,material,plantings,signs);
  const traffic = [];
  let completed = 0;
  for (const [name, build] of sites) {
    const batch = new MeshBatch();
    const siteMaterial = build === buildBroadcast ? broadcastMaterial : material;
    const firstPart = landmarkPartCount(parent);
    if (streamed.has(build) || build === buildCampus) {
      batch.landmarkRegister = (label, draw, scale, options) =>
        registerLandmarkDetail(parent, siteMaterial, label ? name + ' · ' + label : name, draw, { scale, ...options });
    }
    const ground = build === buildHubinRoad ? new MeshBatch() : null;
    const roads = ground ? buildHubinRoad(batch, geo, lamps, obstacles, signs, ground)
      : build(batch, geo, lamps, obstacles, signs, plantings);
    if (build === buildWucunRoads || ground) {
      const stylesToKeep=[styles.avenue,styles.carriageway,styles.streetAsphalt,styles.hubinAvenue];
      registerStreetBatch(geo,batch,stylesToKeep);
      if(ground)registerStreetBatch(geo,ground,stylesToKeep);
    }
    if (ground) {
      const pavement = ground.finish(parent, siteMaterial, name);
      pavement.receiveShadow = true;
    }
    if (Array.isArray(roads)) traffic.push(...roads);
    if (batch.landmarkRegister) mergeLandmarkSilhouette(parent, name, firstPart);
    const mesh = batch.finish(parent, siteMaterial, ground ? name + ' · 桥体及设施' : name);
    if (mesh) mesh.castShadow = mesh.receiveShadow = true;
    yield ++completed / sites.length;
  }
  for (const inscription of northInscriptions) {
    const batch = new MeshBatch();
    buildNorthInscription(batch, geo, obstacles, inscription);
    const mesh = batch.finish(parent, material, inscription.name);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  buildDongduPort(parent,geo,material,lamps,obstacles);
  return traffic;
}
