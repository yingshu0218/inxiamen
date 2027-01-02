import { Vector3 } from 'three';
import { createLaunchProgress, animateProgress, paintProgress } from './launch-progress.js';
import { clockText, lightPresetMinute, readViewTime, setViewTime } from './view-clock.js';
import { cameraLink, decodeCamera, encodeCamera } from './camera-link.js';
import { unproject, stations, tourStops, islandViews, sunlightView, crossingViews, airportViews, venueViews, nearbyStation, lightFlightPlace } from './route.js';
import { northInscriptionViews } from './north-inscription-layout.js';
import { summitLevel } from './sunlight-layout.js';
import { arrivalStops } from './airliner-arrival.js';
import { brtDetailViews, brtViews } from './brt-layout.js';
import { weatherModes, randomWeather, readViewWeather } from './weather-presets.js';
import { cameraNames } from './view.js';
import { FlightSound } from './sound.js';
import { AIRLINES, getAirline } from './airlines.js';
import { cabinTracks } from './cabin-audio.js';
import { chartLabelAt, chartPoint, chartRouteAt, drawChart, drawCompass, hydrateIcons, icon } from './interface-art.js';
import { bindTransportMenu, modeNames } from './transport-menu.js';
import { createWeatherService, xiamenWeatherPoint } from './weather-service.js';
import publicServiceSites from './public-service-sites.json' with { type:'json' };
import { astronomyDay } from './celestial-clock.js';
import { celestialEvents, celestialView } from './celestial-views.js';
import { panoramaViews } from './island-panorama.js';
import { commuteViews, commuteDemoDate, commuteDemoMinutes } from './commute-views.js';
import { bindMapNavigation } from './map-navigation.js';

const byId = (id) => document.getElementById(id);
const gameRoot = byId('game'),
  lobby = byId('lobby'),
  hud = byId('hud'),
  sheet = byId('sheet');
const status = byId('load-status'),
  mini = byId('hud-chart').querySelector('canvas'),
  homeMap = byId('lobby-chart').querySelector('canvas'),
  chart = byId('chart'),
  brtDetails = byId('brt-views'),
  stick = byId('stick'),
  liftButtons = [...document.querySelectorAll('[data-thrust]')];
const airlineSelect = byId('arrival-airline'), routeSelect = byId('arrival-route');
const watchSelect = byId('watch-aircraft');
const entry = new URLSearchParams(location.search);
for (const airline of AIRLINES) airlineSelect.add(new Option(airline.name, airline.id));
airlineSelect.value = AIRLINES.find(item => item.id === entry.get('airline'))?.id || 'xiamenair';
if ([...routeSelect.options].some(o => o.value === entry.get('tour'))) routeSelect.value = entry.get('tour');
const sound = new FlightSound(),
  held = new Set(),
  touchCaptures = new Map(),
  touch = { pitch: 0, roll: 0, throttle: 0, brake: false };
const coarse = matchMedia('(pointer:coarse)');
const summitMarker = byId('summit-marker'), summitScreen = new Vector3();
const overview = islandViews.find(site => site.frameIsland === 'gulangyu');
summitMarker.onclick = () => chooseStation(sunlightView);
const serviceTypeById = new Map(publicServiceSites.map(site => [site.id, site.kind]));
const allStops = [...tourStops, ...arrivalStops, ...crossingViews, ...northInscriptionViews, ...airportViews, ...venueViews, ...brtViews, ...brtDetailViews];
const citySites = [...new Map([...tourStops, ...venueViews, ...crossingViews, ...airportViews]
  .filter(site => !site.airliner && Number.isFinite(site.x) && Number.isFinite(site.z))
  .map(site => [site.id, site])).values()];
const cityOverviewSites = citySites.filter(site => site.chartName || stations.includes(site) || crossingViews.includes(site));
const mapPlaceSelect = byId('map-place-select'), mapSiteType = byId('map-site-type');
const mapPlaceSearch = byId('map-place-search');
const normalizeMapQuery = text => text.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
function populateMapSites() {
  const group = mapSiteType.value;
  const query = normalizeMapQuery(mapPlaceSearch.value);
  const sites = citySites.filter(site => (!group || serviceTypeById.get(site.id) === group) &&
    (!query || [site.name, site.chartName, ...(site.aliases ?? [])].some(name => name && normalizeMapQuery(name).includes(query))));
  mapPlaceSelect.replaceChildren(new Option(sites.length ? '选择地点' : '未找到地点', ''), ...sites
    .toSorted((a,b) => a.name.localeCompare(b.name, 'zh-Hans')).map(site => new Option(site.name, site.id)));
}
populateMapSites();
mapPlaceSearch.oninput = populateMapSites;
mapSiteType.onchange = () => {
  populateMapSites();
  renderCharts();
};
let chartAirliner = false, chartKind = 'route', selection, terrainBounds;
let drawExpoChart, loadingExpoChart;
const mapSelections = new Map();
let mapWeatherService, sceneWeatherService, appliedWeatherPoint, queriedSelection;
const sameWeatherPoint = (a,b) => a && b && a.lat === b.lat && a.lon === b.lon && a.name === b.name;
function weatherText(snapshot) {
  if (!snapshot || snapshot.status === 'loading') return '正在获取当地天气…';
  const w = snapshot.weather;
  if (!w) return '当地天气暂不可用，使用游戏模拟天气。';
  const details = [snapshot.status === 'cached' ? '缓存' : '在线',
    snapshot.source.name + ' 模型预报', snapshot.source.resolutionKm + ' 公里网格', '北京时间 ' + w.validLocal,
    w.label, Number.isFinite(w.temperatureC) ? w.temperatureC.toFixed(0) + '°C' : '',
    '云量 ' + Math.round(w.cloud*100) + '%'];
  return details.filter(Boolean).join(' · ');
}
function mapWeatherClient() {
  if (mapWeatherService) return mapWeatherService;
  mapWeatherService = createWeatherService();
  mapWeatherService.subscribe(snapshot => {
    if (!sameWeatherPoint(snapshot.point, queriedSelection?.point)) return;
    queriedSelection.snapshot = snapshot;
    if (selection === queriedSelection && mapIsOpen()) renderSelection();
  });
  return mapWeatherService;
}
function applySelectedWeather(pick) {
  appliedWeatherPoint = pick?.point ?? xiamenWeatherPoint;
  game.setWeather('live');
  writeViewWeather();
  if (!sceneWeatherService) {
    sceneWeatherService = createWeatherService();
    sceneWeatherService.subscribe(snapshot => {
      const changed = snapshot.weather !== game.atmosphere.state.weatherSnapshot?.weather;
      game.atmosphere.setWeatherSnapshot(snapshot);
      if (activePanel === 'environment') {
        if (changed && snapshot.status !== 'loading') game.preview();
        syncEnvironment();
      }
    });
  }
  sceneWeatherService.selectPoint(appliedWeatherPoint);
  const snapshot = sceneWeatherService.getSnapshot();
  if (pick?.snapshot?.weather && !snapshot.weather)
    game.atmosphere.setWeatherSnapshot(pick.snapshot);
  else game.atmosphere.setWeatherSnapshot(snapshot);
}
function stopSceneWeather() {
  sceneWeatherService?.dispose();
  sceneWeatherService = null;
  appliedWeatherPoint = null;
}
window.addEventListener('pagehide', event => {
  // A return to the in-page lobby remains warm. Only navigation away from
  // this document can freeze or discard the world and its resolved promise.
  if (event.persisted && (inFlight || starting)) {
    game?.freezePage();
    return;
  }
  game?.dispose();
  game = loadingGame = null;
  if (!event.persisted) {
    mapWeatherService?.dispose();
    stopSceneWeather();
  }
});
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  game?.thawPage();
  if (inFlight) syncPause();
});
const viewKey = () => chartKind === 'city' ? 'city' : chartAirliner ? 'arrival' : 'island';
const mapIsOpen = () => activePanel === 'city' || activePanel === 'map';
let game,
  loadingGame,
  islands,
  inFlight = false,
  starting = false,
  activePanel = '',
  hiddenHud = false,
  hintTimer;
const reliefChart=new Image();
reliefChart.onload=renderCharts;
reliefChart.src='/geo/relief-chart.webp';
const regionalChart = new Image();
regionalChart.onload = renderCharts;
const mapNavigation = bindMapNavigation(chart, {
  in: byId('chart-zoom-in'), out: byId('chart-zoom-out'), reset: byId('chart-reset'),
}, renderCharts, visitChartPoint);
hydrateIcons();
const musicChoice = byId('cabin-music-choice');
for (const track of cabinTracks) musicChoice.add(new Option(track.title, track.file));
musicChoice.add(new Option('关闭音乐', 'off'));
syncSound();
function syncSound() {
  for (const el of document.querySelectorAll('.sound-toggle')) {
    el.querySelector('[data-icon]').innerHTML = icon(sound.enabled ? 'sound' : 'muted');
    el.setAttribute('aria-pressed', String(sound.enabled));
    el.setAttribute('aria-label', sound.enabled ? '关闭声音' : '开启声音');
    el.title = sound.enabled ? '关闭声音' : '开启声音';
    const cap = el.querySelector('.sound-caption');
    if (cap) cap.textContent = sound.enabled ? '声音已开启' : '声音已关闭';
  }
  byId('flight-volume').value = Math.round(sound.volume * 100);
  musicChoice.value = sound.musicChoice;
  byId('cabin-speech').checked = sound.speechEnabled;
  byId('replay-speech').disabled = !sound.canReplaySpeech(game?.flight);
}
function renderCharts() {
  if (!islands) return;
  const exploring = !!(inFlight && game.rig.free.active);
  const free = exploring && game.rig.free;
  const viewer = exploring ? { x: free.position.x, z: free.position.z, heading: free.heading } : game?.watched ?? game?.flight;
  if (!inFlight) drawChart(homeMap, islands);
  if (inFlight && !hiddenHud) drawChart(mini, islands, viewer, false, null, !!viewer.airliner, exploring);
  if (mapIsOpen()) {
    const marker = !inFlight ? null : chartKind === 'city' ? viewer :
      game.watched?.mode === 'air' ? game.watched : game.flight;
    const cityOverview = mapNavigation.view.zoom >= 1.95 ? citySites : cityOverviewSites;
    const services = mapSiteType.value;
    const sites = services ? citySites.filter(site => serviceTypeById.get(site.id) === services) :
      brtDetails.open ? [...cityOverview, ...brtViews] : cityOverview;
    drawChart(chart, islands, marker, true, chartAirliner ? regionalChart : reliefChart, chartAirliner, inFlight,
      chartKind === 'city' && brtDetails.open, mapNavigation.view, {kind:chartKind, sites, selection, drawExpoChart});
  }
}
function aircraftLabel(aircraft) {
  return [aircraft.flightNumber, aircraft.airlineName, aircraft.typeLabel].filter(Boolean).join(' · ');
}
const renderTransport = bindTransportMenu(byId, allStops, brtViews, () => game, chooseStation, (mode, id) => {
  clearInput();
  if (game.watchTransport(mode, id)) closePanel();
  else renderTransport();
});
let watchOptions = '', timetableRows = '';
function renderTraffic() {
  if (activePanel === 'transport') return renderTransport();
  if (mapIsOpen()) {
    const aircraft = game.transport.getVehicles('air');
    const signature = (game.flight ? 'flight|' : 'free|') + aircraft.map(plane => plane.id).join('|');
    if (watchOptions !== signature || watchSelect.disabled !== !aircraft.length) {
      watchOptions = signature;
      const placeholder = aircraft.length ? (game.flight ? '原飞行视角' : '自由摄影') : '暂无活动飞机';
      watchSelect.replaceChildren(new Option(placeholder, ''), ...aircraft.map(plane =>
        new Option(plane.label + ' · ' + plane.route, plane.id)));
      watchSelect.disabled = !aircraft.length;
    }
    const watchedAir = game.watched?.mode === 'air' ? game.watchId : '';
    if (watchSelect.value !== watchedAir) watchSelect.value = watchedAir;
    return;
  }
  byId('traffic-clock').textContent = game.trafficClock;
  const rows = game.traffic.getTimetable();
  const signature = rows.map(row => row.id + ':' + row.status).join('|');
  if (signature === timetableRows) return;
  timetableRows = signature;
  const body = byId('traffic-times');
  body.replaceChildren();
  for (const row of rows) {
    const tr = body.insertRow();
    tr.insertCell().textContent = row.scheduledTime;
    tr.insertCell().textContent = row.kind === 'arrival' ? '进港' : '出港';
    const route = tr.insertCell();
    route.textContent = row.route;
    const airline = document.createElement('small');
    airline.textContent = aircraftLabel(row);
    route.append(airline);
    tr.insertCell().textContent = row.status;
  }
}
function selectChart(kind, airliner = false) {
  chartKind = kind;
  const city = kind === 'city';
  chartAirliner = !city && !!airliner;
  // Only the full island charts draw the detailed Expo Garden paths. Repaint
  // the current viewport on arrival, never an old selection or a closed map.
  if (!chartAirliner && !drawExpoChart && !loadingExpoChart) {
    loadingExpoChart = import('./parks/yuanbo-ground/chart.js').then(module => {
      drawExpoChart = module.drawExpoChart;
      if (mapIsOpen() && !chartAirliner) renderCharts();
    }, () => {
      // The base map remains usable. Retry when opening the island map again.
      loadingExpoChart = undefined;
    });
  }
  selection = mapSelections.get(viewKey());
  if (chartAirliner && !regionalChart.src) regionalChart.src = '/geo/arrival-coast.webp';
  byId('city-tab').setAttribute('aria-pressed', String(city));
  byId('route-tab').setAttribute('aria-pressed', String(!city));
  byId('watch-choice').hidden = byId('open-timetable').hidden = !inFlight || city;
  byId('start-aircraft-watch').hidden = inFlight || city;
  byId('copy-view').hidden = !inFlight || !game.rig.free.active;
  byId('view-result').hidden = true;
  byId('map-routes').hidden = city;
  byId('map-place-list').hidden = !city;
  byId('station-list').hidden = city || chartAirliner;
  byId('arrival-list').hidden = city || !chartAirliner;
  for (const id of ['crossing-views', 'venue-views', 'airport-views', 'brt-views']) byId(id).hidden = !city;
  chart.classList.add('can-jump');
  chart.setAttribute('aria-label', city ? '厦门城市地图，向上为北' : chartAirliner ? '787 高崎进近航线图，向上为北' : '厦门环岛航线图，向上为北');
  byId('map-note').textContent = city
    ? '选地标或空白处，查看坐标、天气或飞往。键盘可用方向键移动地图，Enter 选中心。'
    : '点航点或沿航线选位置。航段列表可查看已有飞行入口。';
  byId('map-key').replaceChildren(...(city
    ? [['#c3f0e1', '观景地标'], ['#ffe5b6', '城市地点'], ['#a5efdc', '当前位置']]
    : [[chartAirliner ? '#9fe4ee' : '#f0c882', '航线'], [chartAirliner ? '#c3f0e1' : '#ffe5b6', '航点'], ['#ffbd6e', '飞机']]).map(([color, label]) => {
    const item = document.createElement('span');
    item.style.setProperty('--key-color', color);
    item.textContent = label;
    return item;
  }));
  for (const b of byId('map-routes').children)
    b.setAttribute('aria-pressed', String((b.dataset.route === '787') === chartAirliner));
  renderSelection();
  mapNavigation.reset();
}
fetch('/geo/manifest.json').then(r => r.ok ? r.json() : null).then(bounds => {
  terrainBounds = bounds;
  if (mapIsOpen()) renderSelection();
}).catch(() => {});
fetch('/geo/islands.json')
  .then((r) => (r.ok ? r.json() : null))
  .then((d) => {
    islands = d;
    renderCharts();
  })
  .catch(() => {});
new ResizeObserver(renderCharts).observe(gameRoot);
brtDetails.addEventListener('toggle', renderCharts);
function showHint(text, duration = 4100) {
  clearTimeout(hintTimer);
  const el = byId('hint');
  el.textContent = text;
  el.classList.add('show');
  hintTimer = setTimeout(() => el.classList.remove('show'), duration);
}
const phases = {
  runway: '跑道准备',
  climb: '离场爬升',
  tour: '沿海巡航',
  approach: '进近着陆',
  descent: '进场下降',
  flare: '拉平接地',
  rollout: '着陆滑跑',
  taxi: '机坪滑行',
  parked: '已停稳',
};
function updateHUD() {
  if (!game || !inFlight) return;
  const f = game.flight,
    w = game.atmosphere.state,
    free = game.rig.free,
    exploring = !!free.active,
    watched = game.watched,
    detached = exploring || !!watched;
  // Replace only changed poses. A map jump contributes exactly one history entry.
  if (!starting && !restoring && exploring && !game.orbiting && lastPose && performance.now()-lastPoseWrite > 480 &&
      encodeCamera(free) !== lastPose) rememberView();
  const caption = f?.airliner && !detached ? sound.cabinCaption : '';
  const captionEl = byId(activePanel === 'arrived' ? 'parked-caption' : 'cabin-track');
  if (captionEl.textContent !== caption) captionEl.textContent = caption;
  if (f?.airliner) byId('replay-speech').disabled = !sound.canReplaySpeech(f);
  const needsAudio = !sound.enabled || sound.ctx?.state !== 'running';
  if (activePanel === 'arrived') {
    byId('parked-enable-audio').hidden = !needsAudio;
    byId('parked-mute').hidden = needsAudio;
    return;
  }
  const position = exploring ? free.position : watched ?? f;
  const markSummit = exploring && free.name === overview.name && !hiddenHud;
  if (markSummit) {
    summitScreen.set(sunlightView.x,summitLevel+1,sunlightView.z).project(game.camera);
    const visible = Math.abs(summitScreen.x)<.90 && Math.abs(summitScreen.y)<.78 && Math.abs(summitScreen.z)<1;
    summitMarker.hidden = !visible;
    if (visible) {
      summitMarker.style.left = (50 + 50*summitScreen.x)+'%';
      summitMarker.style.top = (50 - 50*summitScreen.y)+'%';
    }
  } else summitMarker.hidden = true;
  const nearest = nearbyStation(position.x, position.z);
  const nearby = nearest.gap < 3000 ? nearest.station.name : '厦门近海';
  // A raw camera point identifies the eye, not the nearest POI or what
  // the user is looking at. Only show a name on an explicit station visit.
  const place = exploring ? free.name ?? '自由机位' : watched ? watched.place ?? watched.airportName ?? nearby : f?.airliner ? f.place :
    lightFlightPlace(f, game.departurePlace, nearby);
  byId('location').textContent = watched && watched.mode !== 'air' ? watched.route || nearby : place;
  byId('detach-camera').hidden = !watched || !f;
  hud.querySelector('.instruments').hidden = exploring;
  byId('phase').textContent =
    game.orbiting ? '自动环绕 · 可环顾和缩放' : exploring ? (!f ? '自由摄影' : f.arrived ? '自由移动 · 原航班已停稳' : '自由移动 · 原航班继续') :
      watched?.rotorcraft ? watched.label + ' · ' + watched.status :
      watched ? '观看' + modeNames[watched.mode] + ' · ' + watched.label + (watched.underground ? ' · 地下段地表跟随' : '') :
      f?.airliner ? getAirline(f.airline).name + ' 787-9 · ' + phases[f.phase] :
      (f.assisted ? '飞行辅助' : phases[f.phase]) + ' · ' + (f?.autopilot ? '自动驾驶' : '手动驾驶');
  byId('cabin-track').hidden = !caption;
  byId('enable-cabin-audio').hidden = detached || !f?.airliner || !needsAudio;
  byId('speed-name').textContent = exploring ? '移速' : ['ferry','vessel'].includes(watched?.mode) ? '航速' : (watched && watched.mode !== 'air') || (watched ?? f).grounded ? '地速' : '空速';
  byId('speed').textContent = watched ? watched.speed == null ? '—' : Math.round(watched.speed * 3.6) :
    Math.round((exploring ? free.speed : f.speed) * 3.6);
  byId('alt').textContent = Math.round(exploring ? free.position.y : (watched ?? f).altitude);
  byId('throttle').textContent = Math.round((f?.throttle ?? 0) * 100);
  byId('touch-power').textContent = exploring ? free.rateLabel : Math.round((f?.throttle ?? 0) * 100) + '%';
  byId('clock').textContent = clockText(w.minute);
  byId('weather').textContent = w.weather;
  const lightIcon = byId('weather-button').querySelector('[data-icon]');
  const symbol = w.darkness > 0.72 ? 'moon' : 'sun';
  if (lightIcon.dataset.icon !== symbol) {
    lightIcon.dataset.icon = symbol;
    lightIcon.innerHTML = icon(symbol);
  }
  byId('autopilot').setAttribute('aria-pressed', String(f?.autopilot));
  byId('autopilot').hidden = detached || !!f?.airliner;
  const rate=game.playbackRate;
  byId('play-rate').hidden = rate === null || (detached && (!watched?.rotorcraft || !!f));
  if (rate!==null) byId('play-rate-label').textContent = (f?.airliner || watched?.rotorcraft ? '播放 ' : '航拍 ')+rate+'×';
  byId('camera-name').textContent = cameraNames[game.rig.mode];
  byId('camera').hidden = detached && !watched?.rotorcraft;
  const explore = byId('explore');
  explore.setAttribute('aria-pressed', String(exploring || (!!f && detached)));
  const exploreLabel = f ? (detached ? '返回飞行' : '自由摄影') : (watched || game.orbiting ? '自由摄影' : '返回大厅');
  explore.title = exploreLabel + '（F）';
  byId('explore-label').textContent = exploreLabel;
  byId('explore-rate').hidden = !exploring || game.orbiting;
  byId('explore-rate-label').textContent = '移速 · ' + free.rateLabel;
  const mobile = coarse.matches;
  const showStick = mobile && !game.orbiting && (exploring || (!detached && !f?.autopilot));
  gameRoot.classList.toggle('free-mode', detached);
  gameRoot.classList.toggle('touch-mode', showStick);
  hud.querySelector('.touch-flight').hidden = !showStick;
  stick.setAttribute('aria-label', exploring ? '方向杆，平移相机' : '方向杆，上下俯仰、左右转弯');
  byId('touch-axis-name').textContent = exploring ? '升降' : '油门';
  liftButtons[0].setAttribute('aria-label', exploring ? '升高' : '加油门');
  liftButtons[1].setAttribute('aria-label', exploring ? '降低' : '减油门');
  byId('touch-brake').hidden = exploring || !f?.grounded;
  if (!hiddenHud) {
    drawCompass(byId('compass'), exploring ? free.heading : (watched ?? f).heading);
    renderCharts();
  }
  if (isLivePanel(activePanel)) renderTraffic();
}
function updateInput() {
  if (!game) return;
  const axis = (positive, negative) =>
    Number(positive.some((k) => held.has(k))) - Number(negative.some((k) => held.has(k)));
  const limit = (v) => Math.max(-1, Math.min(1, v));
  const free = game.rig.free;
  if (game.watched) return;
  if (game.orbiting) return;
  if (free.active) {
    Object.assign(free.input, {
      forward: limit(axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']) + touch.pitch),
      right: limit(axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) + touch.roll),
      up: limit(axis(['KeyE'], ['KeyQ']) + touch.throttle),
      boost: held.has('ShiftLeft') || held.has('ShiftRight'),
    });
    return;
  }
  game.input.pitch = limit(axis(['ArrowUp'], ['ArrowDown']) + touch.pitch);
  game.input.roll = limit(axis(['ArrowRight', 'KeyD'], ['ArrowLeft', 'KeyA']) + touch.roll);
  game.input.throttle = limit(axis(['KeyW', 'Equal'], ['KeyS', 'Minus']) + touch.throttle);
  game.input.brake = held.has('Space') || touch.brake;
}
function clearInput() {
  held.clear();
  for (const [id, control] of touchCaptures)
    if (control.hasPointerCapture(id)) control.releasePointerCapture(id);
  touchCaptures.clear();
  Object.assign(touch, { pitch: 0, roll: 0, throttle: 0, brake: false });
  if (game) Object.assign(game.rig.free.input, { forward: 0, right: 0, up: 0, boost: false });
  updateInput();
  stick.firstElementChild.style.transform = '';
  game?.rig.clearPointers();
}
const loadTrack = byId('load-track'), loadPhase = byId('load-phase'), estimate = byId('load-estimate');
let activeProgress, cancelEstimate;
function clearEstimate() {
  cancelEstimate?.();
  cancelEstimate = undefined;
  estimate.hidden = true;
  loadTrack.classList.remove('drawing');
}
function startLoading(title, airliner) {
  const progress = createLaunchProgress({ warm: !!game, airliner }, (percent, phase, limit) => {
    // Failed attempts can still have parallel requests finishing during a retry.
    if (activeProgress !== progress) return;
    clearEstimate();
    loadTrack.setAttribute('aria-valuenow', percent);
    loadTrack.style.setProperty('--progress', percent + '%');
    byId('load-percent').textContent = percent + '%';
    if (loadPhase.textContent !== phase) loadPhase.textContent = phase;
    cancelEstimate = animateProgress(loadTrack.firstElementChild, estimate.firstElementChild, percent, limit);
    estimate.hidden = !cancelEstimate;
    if (cancelEstimate && limit > percent) loadTrack.classList.add('drawing');
  });
  activeProgress = progress;
  byId('load-title').textContent = title;
  status.classList.remove('error');
  status.textContent = '';
  closePanel();
  hud.hidden = byId('show-hud').hidden = true;
  lobby.classList.add('is-loading');
  lobby.hidden = false;
  progress('lobby');
  return progress;
}
async function ensureGame(progress, panoramic) {
  if (game) return game;
  if (!loadingGame)
    loadingGame = import('./game.js')
      .then(({ createGame }) =>
        createGame(
          byId('world'),
          sound,
          updateHUD,
          () => {
            byId('trip-summary').textContent =
              (game.flight.airliner ? getAirline(game.flight.airline).name + ' 787-9 已从 05 跑道滑入高崎机场机坪并停稳。本段飞行 ' : '已在高崎机场停稳。本次飞行 ') +
              (game.flight.elapsed / 60).toFixed(1) +
              ' 分钟，航程 ' +
              game.flight.km.toFixed(1) +
              ' 公里。';
            openPanel('arrived');
          },
          progress, panoramic
        )
      )
      .then((value) => {
        game = value;
        islands = game.geo.islands;
        return game;
      })
      .catch((error) => {
        loadingGame = null;
        throw error;
      });
  return loadingGame;
}
let lastPose, lastPoseWrite = 0, flightURL, pendingNavigation;
function viewURL() {
  const free = game.rig.free;
  const place = free.name && allStops.find(s => s.name === free.name)?.id;
  const url = cameraLink(location.href, free, place);
  // A panoramic or passenger view can have a different default to the
  // free camera. Encode the resolved sky, without sharing live locations.
  const mode = game.atmosphere.state.mode;
  if (mode !== 'live') url.searchParams.set('weather', mode);
  else url.searchParams.delete('weather');
  return url;
}
function rememberView(push = false) {
  const url = viewURL();
  lastPose = url.searchParams.get('cam');
  lastPoseWrite = performance.now();
  if (url.href !== location.href) history[push ? 'pushState' : 'replaceState'](null, '', url);
}
function visitFromMap(point) {
  if (game.flight && !flightURL) flightURL = location.href;
  lastPose = undefined;
  game.visit(point);
  rememberView(true);
}
byId('copy-view').onclick = async () => {
  const result = byId('view-result');
  const url = setViewTime(viewURL(),game.atmosphere.state).href;
  result.hidden = false;
  try {
    await navigator.clipboard.writeText(url);
    result.textContent = '已复制当前机位，可粘贴到浏览器打开。';
  } catch {
    const field = document.createElement('input');
    field.value = url;
    field.readOnly = true;
    field.setAttribute('aria-label','机位链接');
    field.style.width = '100%';
    result.replaceChildren('请手动复制机位链接',field);
    field.select();
  }
};
async function launch(id, lightPreset, { deferAudio = false, restart = false, cameraPoint, localWeather, panoramaView, still = false, celestialEvent } = {}) {
  if (starting) return;
  const panoramic = id === 'panorama';
  const helicopter = id === 'helicopter';
  const independent = panoramic || helicopter || id === 'free';
  const station = allStops.find(s => s.id === (independent ? 'yundang-west-theatre' : id)) || stations[0];
  const airline = airlineSelect.value;
  airlineSelect.disabled = routeSelect.disabled = true;
  starting = true;
  performance.mark('xm-launch');
  clearInput();
  if (!independent && !deferAudio) {
    sound.unlock();
  } else if (!independent) {
    // Deep links can start a flight before the first user gesture.
    const pending = new AbortController();
    const enableAudio = () => {
      pending.abort();
      sound.unlock();
    };
    for (const gesture of ['pointerup', 'keydown'])
      window.addEventListener(gesture, enableAudio, { signal: pending.signal });
  }
  const title = panoramic ? '厦门岛全景环绕' : helicopter ? '直升机低飞' :
    independent ? cameraPoint?.station?.name || '自由飞行' :
    station.airliner ? '波音 787 · ' + station.name : id === 'airport' ? '从高崎起飞' : station.name;
  const progress = startLoading(title, station.airliner);
  for (const button of lobby.querySelectorAll('.depart-actions button')) button.disabled = true;
  try {
    const sim = await ensureGame(progress, panoramic);
    if (celestialEvent) {
      cameraPoint = celestialView(astronomyDay(), celestialEvent, sim.geo);
      if (!cameraPoint) {
        status.textContent = '厦门今天没有可选的' + celestialEvents[celestialEvent] + '。';
        return;
      }
    }
    if (!inFlight) {
      const params = new URLSearchParams(location.search);
      const selection = readViewWeather(params);
      sim.setWeather(selection);
      if (params.has('weather')) writeViewWeather(selection);
    }
    const trafficDemo = !inFlight && station.id === 'gaoqi-runway';
    const departure = trafficDemo ? stations.find(stop => stop.id === 'wuyuan') :
      station.distance === undefined ? stations[0] : station;
    const light = lightPreset ?? (!inFlight ? station.entryLight : undefined);
    if (independent) {
      progress('camera');
      await paintProgress();
    }
    if (helicopter) await sim.launchFree({helicopter:true}, lightPreset ?? '1615', undefined, progress);
    else if (independent) await sim.launchFree(cameraPoint ?? { station }, light, panoramic ? {
      seconds: Object.hasOwn(panoramaViews, panoramaView) ? panoramaViews[panoramaView] : 0, play: !still,
    } : undefined, progress);
    else await sim.launch(departure, restart || !inFlight, light, airline, { trafficDemo, initialView:station.view ? station : null, progress });
    progress('ready');
    await paintProgress();
    const url = new URL(location.href);
    flightURL = null;
    lastPose = undefined;
    if (independent && cameraPoint && !celestialEvent && !cameraPoint.day) {
      rememberView(!deferAudio);
    } else if (independent) {
      url.searchParams.delete('cam');
      url.searchParams.delete('place');
      if (!panoramic && !helicopter && !cameraPoint) lastPose = encodeCamera(sim.rig.free);
      url.searchParams.set('tour', cameraPoint?.station?.commute ? cameraPoint.station.id : id);
      if (!celestialEvent) url.searchParams.delete('sky');
      url.searchParams.delete('airline');
      history.replaceState(null, '', url);
    } else if (station.airliner) {
      url.searchParams.set('tour', station.id);
      url.searchParams.set('airline', airline);
      if ([...routeSelect.options].some(o => o.value === station.id)) routeSelect.value = station.id;
      history.replaceState(null, '', url);
    } else if (url.searchParams.has('airline')) {
      url.searchParams.delete('airline');
      url.searchParams.set('tour', station.id);
      history.replaceState(null, '', url);
    }
    if (localWeather) applySelectedWeather(localWeather);
    if (sheet.open) sheet.close();
    activePanel = '';
    inFlight = true;
    hiddenHud = false;
    lobby.hidden = true;
    hud.hidden = false;
    byId('show-hud').hidden = true;
    gameRoot.classList.toggle('airliner', !!station.airliner);
    updateHUD();
    status.textContent = '';
    performance.mark('xm-controls');
    requestAnimationFrame(()=>{
      performance.mark('xm-next-frame');
      sim.startFrames();
    });
    if (celestialEvent) showCelestialHint(celestialEvent, cameraPoint.eventMinute);
    else if (sim.orbiting) showHint(coarse.matches
      ? '单指环顾 · 双指缩放 · 自动环绕持续进行'
      : '拖动环顾 · 滚轮缩放 · F 接管为自由摄影', 7200);
    else if (helicopter) showHint(coarse.matches
      ? '自动巡游中 · 点视角换机位 · 拖动环顾，双指缩放'
      : '自动巡游中 · C 切换机位 · 拖动环顾 · 滚轮缩放 · F 自由摄影', 7200);
    else if (independent || station.view) showExploreHint();
    else showHint(
      station.airliner
        ? (coarse.matches ? '自动进场中。点视角可换舷窗，双指缩放。' : '自动进场中。按 C 换舷窗，拖动环顾，H 隐藏仪表。')
        : station.id === 'airport'
        ? coarse.matches
          ? '按＋加油门，达到 90 km/h 后向上推方向杆。'
          : '按住 W 加油门，达到 90 km/h 后按 ↑ 抬头。P 可随时接手起飞。'
        : station.focusHeight !== undefined
          ? (coarse.matches ? '拖动画面环顾，双指缩放。' : '拖动画面环顾，滚轮缩放。')
          : '自动驾驶已接手。拖动画面环顾，切换视角可进入驾驶舱或稳定航拍。',
      7300
    );
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  } catch (error) {
    console.error('Flight could not start', error);
    game?.stop();
    inFlight = false;
    lobby.hidden = false;
    hud.hidden = true;
    status.classList.add('error');
    status.textContent = /webgl|context/i.test(String(error))
      ? '当前浏览器未能启用 WebGL 2，请打开硬件加速后重试。'
      : '场景加载未完成，请点起飞重试。';
  } finally {
    activeProgress = null;
    clearEstimate();
    lobby.classList.remove('is-loading');
    starting = false;
    airlineSelect.disabled = routeSelect.disabled = false;
    for (const button of lobby.querySelectorAll('.depart-actions button')) button.disabled = false;
    if (pendingNavigation) {
      const href = pendingNavigation;
      pendingNavigation = null;
      history.replaceState(null,'',href);
      void restoreNavigation();
    }
  }
}
function toLobby(clearURL = true, retarget = false) {
  const url = new URL(location.href);
  for (const key of ['tour', 'airline', 'time', 'view', 'still', 'sky','cam','place','map','traffic','demoDay']) url.searchParams.delete(key);
  if (clearURL) history.replaceState(null, '', url);
  inFlight = false;
  activePanel = '';
  if (sheet.open) sheet.close();
  clearInput();
  game?.stop({retarget});
  if (appliedWeatherPoint) game.setWeather();
  stopSceneWeather();
  gameRoot.classList.remove('airliner', 'free-mode', 'touch-mode');
  hiddenHud = false;
  hud.hidden = true;
  byId('show-hud').hidden = true;
  lobby.hidden = false;
  status.textContent = '';
  renderCharts();
  byId('depart').focus({ preventScroll: true });
}
function togglePilot() {
  if (!game || game.rig.free.active || game.watched || game.flight.airliner || game.flight.arrived) return;
  game.flight.toggleAutopilot();
  clearInput();
  updateHUD();
  showHint(game.flight.autopilot ? '自动驾驶已接手 · 拖动画面看风景' : '已交还驾驶权', 2300);
}
function showExploreHint() {
  showHint(coarse.matches
    ? '方向杆平移，＋/− 升降，拖动环顾。点移速可慢行，松手悬停。'
    : 'WASD 平移 · E / Q 升降 · 拖动环顾 · 点移速慢行 · M 地图', 7200);
}
function toggleExplore() {
  if (!inFlight || starting || sheet.open) return;
  clearInput();
  if (game.orbiting) {
    game.takeOverPanorama();
    rememberView(true);
    return showExploreHint();
  }
  if (!game.flight && game.rig.free.active) return toLobby();
  const leavingHelicopter = game.watched?.rotorcraft;
  game.toggleExplore();
  if (game.rig.free.active) {
    if (leavingHelicopter) rememberView(true);
    showExploreHint();
  } else {
    if (flightURL) history.pushState(null,'',flightURL);
    flightURL = null;
    showHint('已返回原飞行视角', 2300);
  }
}
function chooseStation(station) {
  if (inFlight && !starting) {
    const wasExploring = game.rig.free.active;
    clearInput();
    visitFromMap({ station });
    closePanel();
    if (!wasExploring) showExploreHint();
  } else launch(station.id);
}
function setMapSelection(point, station) {
  if (!point || ![point.x, point.z].every(Number.isFinite)) return;
  selection = {
    ...point, station, name: station?.name ?? (chartKind === 'city' ? '地图选点' : '航线上选点'),
    ...unproject(point.x, point.z),
  };
  mapSelections.set(viewKey(), selection);
  renderSelection();
  renderCharts();
}
function renderSelection() {
  const card = byId('map-pick');
  card.hidden = !selection;
  if (!selection) return;
  byId('map-place').textContent = selection.name;
  byId('map-scope').textContent = selection.station?.locationNote ?? '';
  byId('map-scope').hidden = !selection.station?.locationNote;
  byId('map-coords').textContent = selection.latitude.toFixed(5) + '°N · ' + selection.longitude.toFixed(5) + '°E';
  const bounds = terrainBounds;
  const reachable = inFlight ? game.canVisit(selection) : bounds &&
    selection.x >= bounds.xmin && selection.x <= bounds.xmax && selection.z >= bounds.zmin && selection.z <= bounds.zmax;
  const fly = byId('map-fly');
  fly.disabled = !reachable || starting;
  fly.textContent = reachable ? '飞往此处' : '当前场景范围外';
  byId('map-check-weather').disabled = selection.snapshot?.status === 'loading';
  byId('map-weather').hidden = !selection.snapshot;
  byId('map-weather').textContent = selection.snapshot ? weatherText(selection.snapshot) : '';
  byId('map-fly').textContent = reachable && selection.snapshot?.weather ? '飞往并使用当地天气' : fly.textContent;
}
function chooseMapStation(station) {
  if (chartKind === 'city') setMapSelection(station, station);
  else chooseStation(station);
}
function visitChartPoint(clientX, clientY) {
  if (starting || !islands) return;
  const landmark = chartLabelAt(chart, clientX, clientY);
  if (landmark) return setMapSelection(landmark, landmark);
  const point = chartKind === 'city' ? chartPoint(chart, clientX, clientY, false, inFlight, mapNavigation.view) :
    chartRouteAt(chart, clientX, clientY);
  if (point) setMapSelection(point);
}
byId('map-check-weather').onclick = () => {
  if (!selection) return;
  queriedSelection = selection;
  selection.point = { lat:selection.latitude, lon:selection.longitude, name:selection.name };
  const service = mapWeatherClient();
  service.selectPoint(selection.point);
  const snapshot = service.getSnapshot();
  if (sameWeatherPoint(snapshot.point, selection.point)) selection.snapshot = snapshot;
  renderSelection();
};
byId('map-fly').onclick = () => {
  if (!selection || starting) return;
  const point = selection.station ? { station: selection.station } : { x:selection.x, z:selection.z };
  const localWeather = selection.snapshot?.weather ? selection : undefined;
  if (!inFlight) return launch('free', undefined, { cameraPoint:point, localWeather });
  clearInput();
  if (localWeather) applySelectedWeather(localWeather);
  visitFromMap(point);
  closePanel();
  showExploreHint();
};
mapPlaceSelect.onchange = () => {
  const site = citySites.find(s => s.id === mapPlaceSelect.value);
  if (site) setMapSelection(site, site);
};
function toggleHUD() {
  hiddenHud = !hiddenHud;
  hud.hidden = hiddenHud;
  byId('show-hud').hidden = !hiddenHud;
  updateHUD();
}
const panelTitles = {
  map: '航线图',
  city: '城市地图',
  transport: '城市交通',
  timetable: '高崎机场进出港时刻表',
  environment: '时间与天气',
  help: '飞行操作',
  pause: '飞行暂停',
  arrived: '欢迎回到高崎',
};
const isLivePanel = name => name === 'map' || name === 'city' || name === 'timetable' || name === 'transport';
function syncPause() {
  if (!game) return;
  const arrivalAudio = activePanel === 'arrived' && !!game.flight?.airliner;
  const explicitPause = activePanel === 'pause' ||
    (activePanel && !isLivePanel(activePanel) && !arrivalAudio && !game.rig.free.active && !game.watched);
  game.setPaused(document.hidden || !!explicitPause, arrivalAudio && !document.hidden);
}
function openPanel(name) {
  if (starting || (!inFlight && !['help', 'map', 'city'].includes(name))) return;
  clearInput();
  const jet = inFlight && game.flight?.airliner;
  const exploring = inFlight && (game.rig.free.active || game.watched);
  const helicopter = inFlight && game.watched?.rotorcraft;
  activePanel = name;
  game?.setMapOpen(inFlight && isLivePanel(name));
  syncPause();
  for (const el of sheet.querySelectorAll('[data-panel]')) el.hidden = el.dataset.panel !== (name === 'city' ? 'map' : name);
  byId('sheet-title').textContent = name === 'arrived' && jet ? '已抵达厦门' :
    name === 'pause' && helicopter ? '直升机巡游已暂停' :
    name === 'pause' && exploring ? '自由移动已暂停' : panelTitles[name];
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  if (mapIsOpen()) selectChart(name === 'city' ? 'city' : 'route', jet);
  if (isLivePanel(name) && inFlight) renderTraffic();
  if (name === 'arrived') {
    byId('again').textContent = jet ? '再次乘坐' + getAirline(game.flight.airline).name + ' 787' : '再次从高崎出发';
    byId('parked-cabin').hidden = !jet;
  }
  if (name === 'help') {
    for (const el of sheet.querySelectorAll('.pilot-help')) el.hidden = !!exploring;
    byId('help-cameras').parentElement.hidden = !!exploring && !helicopter;
    byId('help-action').textContent = inFlight && !game.flight ? '自由摄影 / 返回大厅' : '自由摄影 / 返回飞行';
    byId('help-cameras').textContent = helicopter ? '机外 / 迎面 / 机头航拍' : jet ? '机外 / 右窗 / 左窗 / 航拍' : '机外 / 座舱 / 航拍';
    byId('jet-reset-help').hidden = !jet;
    byId('help-note').textContent = helicopter ? '直升机沿厦门南岸和鼓浪屿自动巡游。拖动环顾，双指或滚轮缩放，双击回正。' : exploring ? '松手悬停。按 M 或点航线图，可前往地标或任意地图位置。' : jet ? '客机自动进场。拖动环顾，双指或滚轮缩放。点播放速度可切换 1×、2× 和 4×。' :
      '触屏可拖动方向杆驾驶，滑动画面环顾，双指缩放。自动驾驶可以接管起飞、观光和着陆。';
  }
  if (name === 'environment') {
    byId('return-from-environment').textContent = helicopter ? '继续跟拍直升机' : exploring ? '继续自由移动' : '返回飞行';
    syncEnvironment();
  }
  if (name === 'pause') {
    byId('resume-session').textContent = helicopter ? '继续低空巡游' : exploring ? '继续自由移动' : '继续飞行';
    byId('cabin-settings').hidden = !jet;
    byId('paused-info').textContent =
      byId('location').textContent +
      ' · ' +
      clockText(game.atmosphere.state.minute) +
      (helicopter ? ' · ' + game.watched.label : game.flight ? ' · 已飞行 ' + game.flight.km.toFixed(1) + ' 公里' : ' · 自由摄影');
  }
}
function closePanel() {
  if (sheet.open) sheet.close();
}
sheet.addEventListener('close', () => {
  if (sheet.open) return;
  activePanel = '';
  clearInput();
  if (inFlight && !starting) {
    game.setMapOpen(false);
    syncPause();
  }
});
sheet.addEventListener('click', (event) => {
  if (event.target === sheet) {
    const r = sheet.getBoundingClientRect();
    if (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      closePanel();
  }
});
byId('close-sheet').onclick = closePanel;
for (const b of document.querySelectorAll('[data-open]'))
  b.addEventListener('click', () => openPanel(b.dataset.open));
for (const b of document.querySelectorAll('[data-return]')) b.addEventListener('click', closePanel);
byId('depart').onclick = () => launch('airport');
byId('jet-arrival').onclick = () => launch(routeSelect.value);
function enableCabinAudio() {
  if (sound.enabled) sound.unlock();
  else sound.toggle();
  syncSound();
}
byId('enable-cabin-audio').onclick = enableCabinAudio;
byId('parked-enable-audio').onclick = enableCabinAudio;
byId('flight-volume').oninput = event => sound.setVolume(Number(event.target.value) / 100);
musicChoice.onchange = () => sound.chooseMusic(musicChoice.value);
byId('cabin-speech').onchange = (event) => {
  sound.setSpeech(event.target.checked);
  syncSound();
};
byId('replay-speech').onclick = () => {
  sound.unlock();
  sound.replaySpeech(game.flight);
  closePanel();
};
byId('free-flight').onclick = () => launch('free');
byId('tour').onclick = () => launch('panorama');
byId('helicopter').onclick = () => launch('helicopter');
byId('night-tour').onclick = () => launch('bridge', 'night');
byId('autopilot').onclick = togglePilot;
byId('explore').onclick = toggleExplore;
byId('detach-camera').onclick = () => {
  clearInput();
  game.detachCamera();
  showExploreHint();
};
byId('start-aircraft-watch').onclick = async () => {
  const approach = chartAirliner;
  await launch('free', 'afternoon', { cameraPoint:{ station:airportViews.find(site => site.id === 'gaoqi-runway') } });
  if (inFlight) {
    openPanel('map');
    if (approach) selectChart('route', true);
    watchSelect.focus();
  }
};
byId('open-transport').onclick = async () => {
  if (!inFlight) await launch('gaoqi-runway');
  if (inFlight) openPanel('transport');
};
byId('explore-rate').onclick = () => {
  game.rig.free.cycleRate();
  updateHUD();
};
byId('play-rate').onclick = () => {
  game.cyclePlayback();
  updateHUD();
};
for (const b of byId('map-routes').children) b.onclick = () => selectChart('route', b.dataset.route === '787');
watchSelect.onchange = () => {
  if (!inFlight) return;
  clearInput();
  game.watchAircraft(watchSelect.value);
  closePanel();
};
byId('camera').onclick = () => game.cycleCamera();
byId('back-lobby').onclick = toLobby;
byId('finish-trip').onclick = toLobby;
byId('again').onclick = () => launch(game.flight.airliner ? routeSelect.value : 'airport', undefined, { restart: true });
byId('hide-hud').onclick = toggleHUD;
byId('show-hud').onclick = toggleHUD;
for (const b of document.querySelectorAll('.sound-toggle'))
  b.onclick = () => {
    sound.toggle();
    syncSound();
  };
for (const station of brtViews) {
  const button = document.createElement('button');
  button.type = 'button';
  const point = document.createElement('span'), dot = document.createElement('i');
  point.dataset.point = '';
  dot.className = 'route-dot';
  point.append(dot, station.name);
  button.append(point);
  button.setAttribute('aria-label', '前往 BRT ' + station.name + '观景位');
  button.addEventListener('click', () => chooseMapStation(station));
  byId('brt-list').append(button);
}
for (const [listId, stops] of [
  ['venue-list', venueViews], ['crossing-list', crossingViews], ['station-list', stations], ['arrival-list', arrivalStops],
]) {
  const list = byId(listId);
  for (const station of stops) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.innerHTML =
      '<span data-point><i class="route-dot"></i>' +
      station.name +
      '</span><small>' +
      station.kind +
      '</small>';
    btn.dataset.place = station.name;
    btn.setAttribute('aria-label', station.view ? '前往' + station.name + '观景位' : '从' + station.name + '开始');
    btn.onclick = () => chooseMapStation(station);
    const inscription = listId === 'crossing-list' && northInscriptionViews.find(view => view.parent === station.id);
    if (inscription) {
      const crossing = document.createElement('div');
      crossing.className = 'crossing-stop';
      const closeup = document.createElement('button');
      closeup.type = 'button';
      closeup.className = 'crossing-inscription';
      closeup.dataset.inscription = inscription.id;
      closeup.textContent = inscription.label;
      closeup.setAttribute('aria-label', '前往' + inscription.name);
      closeup.onclick = () => chooseMapStation(inscription);
      crossing.append(btn, closeup);
      list.append(crossing);
    } else {
      list.append(btn);
    }
    const closeViews = station.id === 'island' ? islandViews : tourStops.filter(site => site.parent === station.id);
    if (closeViews.length) {
      const views = document.createElement('div');
      views.className = 'island-views';
      for (const site of closeViews) {
        const view = document.createElement('button');
        view.type = 'button';
        view.textContent = site.name;
        view.dataset.place = site.name;
        if (site.view) view.dataset.view = 'true';
        view.setAttribute('aria-label', site.view ? '前往' + site.name : '从' + site.name + '开始');
        view.onclick = () => chooseMapStation(site);
        views.append(view);
      }
      list.append(views);
    }
  }
}
function makeChoices(id, items, callback) {
  for (const [value, label] of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.value = value;
    b.textContent = label;
    b.addEventListener('click', () => callback(value));
    byId(id).append(b);
  }
}
makeChoices('airport-views', airportViews.map(({ id, name }) => [id, name]),
  (id) => chooseMapStation(airportViews.find(site => site.id === id)));
function writeViewTime(preset) {
  const update=href=>setViewTime(new URL(href),game.atmosphere.state,preset).href;
  const url=update(location.href);
  if(url!==location.href)history.replaceState(null,'',url);
  if(flightURL)flightURL=update(flightURL);
}
function setMinute(minute,preset) {
  game.setMinute(minute);
  writeViewTime(preset);
  syncEnvironment();
  game.preview();
}
makeChoices('light-presets', [['afternoon', '午后'], ['sunset', '日落前'], ['blue', '蓝调时刻'], ['night', '厦门夜景']], (preset) =>
  setMinute(lightPresetMinute(game.atmosphere.state.day, preset),preset)
);
function showCelestialHint(event, minute) {
  showHint(celestialEvents[event] + ' · 北京时间 ' + clockText(minute) + ' · 可拖动与缩放', 6500);
}
makeChoices('celestial-events', Object.entries(celestialEvents), event => {
  const view = celestialView(game.atmosphere.state.day, event, game.geo);
  if (!view) return;
  clearInput();
  game.setMinute(view.minute);
  game.visit(view);
  closePanel();
  showCelestialHint(event, view.eventMinute);
});
makeChoices(
  'rates',
  [
    [1, '1×'],
    [3, '3×'],
    [12, '12×'],
    [60, '60×'],
  ],
  (v) => {
    game.atmosphere.state.rate = v;
    syncEnvironment();
  }
);
function writeViewWeather(mode) {
  const update = href => {
    const url = new URL(href);
    if (mode) url.searchParams.set('weather', mode);
    else url.searchParams.delete('weather');
    return url.href;
  };
  const url = update(location.href);
  if (url !== location.href) history.replaceState(null, '', url);
  if (flightURL) flightURL = update(flightURL);
}
function chooseWeather(mode) {
  if (mode === 'live') applySelectedWeather(appliedWeatherPoint ? { point:appliedWeatherPoint } : null);
  else {
    stopSceneWeather();
    game.setWeather(mode);
    writeViewWeather(mode);
  }
  game.preview();
  syncEnvironment();
}
makeChoices('weathers', Object.entries(weatherModes), chooseWeather);
byId('random-weather').onclick = () => chooseWeather(randomWeather(game.atmosphere.state.mode));
makeChoices('commute-times', [['quiet','今天 14:45'], ['peak','今天 18:30'], ['demo','工作日示范 18:30']], key=>{
  const weekday=key==='demo';
  const date=weekday?new Date(commuteDemoDate+'T12:00:00+08:00'):new Date();
  const view=commuteViews.find(s=>s.name===game.rig.free.name);
  game.setCityDay(astronomyDay(date),commuteDemoMinutes[weekday?'peak':key]);
  game.preview();
  syncEnvironment();
  if(!view)return;
  if(!weekday){writeViewTime();rememberView();return;}
  const url=viewURL();
  url.searchParams.delete('cam');
  url.searchParams.delete('place');
  url.searchParams.set('tour',view.id);
  url.searchParams.delete('time');
  url.searchParams.delete('demoDay');
  url.searchParams.set('traffic','peak');
  history.replaceState(null,'',url);
  lastPose=encodeCamera(game.rig.free);
});
function syncEnvironment() {
  const w = game.atmosphere.state;
  const commute = byId('commute-comparison');
  const view = game.rig.free.active && commuteViews.find(s => s.name === game.rig.free.name);
  const section = view && game.scenery.commuteTraffic.getSections().find(s => s.id === view.commute);
  commute.hidden = !section;
  if (section) {
    const meanSpeed = section.meanKmh===null ? '—' : Math.round(section.meanKmh)+' km/h';
    byId('commute-stats').textContent = w.day.localDate+' · '+section.label+' · '+section.vehicles+' 辆 · 平均 '+meanSpeed+
      ' · 最长队列 '+Math.round(section.queueMetres)+' 米 · 近 5 分钟通过 '+section.vehiclesLast5min+' 辆';
  }
  const current = byId('live-weather-info');
  current.hidden = !appliedWeatherPoint;
  if (appliedWeatherPoint) {
    const snapshot = w.weatherSnapshot;
    current.textContent = appliedWeatherPoint.name + ' · ' + (sameWeatherPoint(snapshot?.point, appliedWeatherPoint) ?
      weatherText(snapshot) : '正在获取当地天气…');
  }
  byId('time-range').value = Math.floor(w.minute);
  byId('time-value').textContent = clockText(w.minute);
  byId('sunset-label').textContent = '日落 ' + clockText(w.day.sunset);
  for (const b of byId('light-presets').children)
    b.setAttribute('aria-pressed', String(Math.floor(w.minute) === lightPresetMinute(w.day, b.dataset.value)));
  byId('celestial-date').textContent = w.day.localDate + ' · 北京时间';
  for (const b of byId('celestial-events').children) {
    const event = b.dataset.value, minute = w.day[event];
    b.disabled = !Number.isFinite(minute);
    b.textContent = celestialEvents[event] + (b.disabled ? ' · 当日无' : ' ' + clockText(minute));
  }
  for (const b of byId('rates').children)
    b.setAttribute('aria-pressed', String(Number(b.dataset.value) === w.rate));
  byId('weather-selection').textContent = weatherModes[w.mode];
  for (const b of byId('weathers').children)
    b.setAttribute('aria-pressed', String(b.dataset.value === w.mode));
}
byId('time-range').addEventListener('input', () => {
  setMinute(Number(byId('time-range').value));
});
const movementKeys = new Set([
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Equal',
  'Minus',
  'Space',
]);
const exploreKeys = new Set(['KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight']);
const shortcuts = new Set([
  'KeyP',
  'KeyC',
  'KeyF',
  'KeyH',
  'KeyM',
  'KeyR',
  'Escape',
  'Slash',
]);
document.addEventListener('keydown', (event) => {
  const exploring = !!game?.rig.free.active;
  if (
    !inFlight || starting ||
    sheet.open ||
    (!shortcuts.has(event.code) && !movementKeys.has(event.code) && !(exploring && exploreKeys.has(event.code))) ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey
  )
    return;
  if (event.code === 'Space' && (exploring || (document.activeElement?.tagName === 'BUTTON' && !game.flight?.grounded)))
    return;
  event.preventDefault();
  if (shortcuts.has(event.code)) {
    if (event.repeat) return;
    if (event.code === 'KeyP') togglePilot();
    if (event.code === 'KeyC') game.cycleCamera();
    if (event.code === 'KeyF') toggleExplore();
    if (event.code === 'KeyH') toggleHUD();
    if (event.code === 'KeyM') openPanel('map');
    if (event.code === 'KeyR') {
      game.rig.resetLook();
      showHint('镜头已回正', 1300);
    }
    if (event.code === 'Escape') openPanel('pause');
    if (event.code === 'Slash') openPanel('help');
    return;
  }
  held.add(event.code);
  updateInput();
});
document.addEventListener('keyup', (event) => {
  held.delete(event.code);
  updateInput();
});
window.addEventListener('blur', clearInput);
document.addEventListener('visibilitychange', () => {
  if (!inFlight) return;
  if (document.hidden) clearInput();
  syncPause();
});
function captureTouch(event) {
  const control = event.currentTarget;
  control.setPointerCapture(event.pointerId);
  touchCaptures.set(event.pointerId, control);
}
function moveStick(event) {
  const box = stick.getBoundingClientRect(),
    x = (event.clientX - box.left - box.width / 2) / (box.width * 0.4),
    y = (event.clientY - box.top - box.height / 2) / (box.height * 0.4),
    length = Math.max(1, Math.hypot(x, y));
  touch.roll = x / length;
  touch.pitch = -y / length;
  stick.firstElementChild.style.transform =
    'translate(' + touch.roll * 28 + 'px,' + -touch.pitch * 28 + 'px)';
  updateInput();
}
stick.addEventListener('pointerdown', (event) => {
  if ([...touchCaptures.values()].includes(stick)) return;
  captureTouch(event);
  moveStick(event);
});
stick.addEventListener('pointermove', (event) => {
  if (stick.hasPointerCapture(event.pointerId)) moveStick(event);
});
stick.addEventListener('lostpointercapture', (event) => {
  touchCaptures.delete(event.pointerId);
  touch.pitch = 0;
  touch.roll = 0;
  stick.firstElementChild.style.transform = '';
  updateInput();
});
for (const b of liftButtons) {
  b.addEventListener('pointerdown', (event) => {
    captureTouch(event);
    touch.throttle = Number(b.dataset.thrust);
    if (!game.rig.free.active)
      game.flight.throttle = Math.max(0, Math.min(1, game.flight.throttle + touch.throttle * 0.055));
    updateInput();
  });
  b.addEventListener('lostpointercapture', (event) => {
    touchCaptures.delete(event.pointerId);
    const thrust = [...touchCaptures.values()].findLast((control) => control.dataset.thrust);
    touch.throttle = thrust ? Number(thrust.dataset.thrust) : 0;
    updateInput();
  });
}
byId('touch-brake').addEventListener('pointerdown', (event) => {
  captureTouch(event);
  touch.brake = true;
  updateInput();
});
byId('touch-brake').addEventListener('lostpointercapture', (event) => {
  touchCaptures.delete(event.pointerId);
  touch.brake = false;
  updateInput();
});
let restoring = false;
async function openDeepLink(entry) {
  let requestedLaunch = true;
  const tour = entry.get('tour') === 'brt' ? 'brt-wenzao' : entry.get('tour');
  const requestedMap = entry.get('map');
  const event = entry.get('sky');
  const commuteView = commuteViews.find(station => station.id === tour);
  const comparison = entry.get('traffic');
  const pose = tour === 'free' && entry.getAll('cam').length === 1 && decodeCamera(entry.get('cam'));
  if (pose) {
    const station = allStops.find(s => s.id === entry.get('place') && !s.airliner);
    const light=readViewTime(entry);
    const point={pose,station};
    if(light && entry.getAll('demoDay').length===1 && entry.get('demoDay')===commuteDemoDate){
      point.demoDay=astronomyDay(new Date(commuteDemoDate+'T12:00:00+08:00'));
    }
    await launch('free', light, { deferAudio:true, cameraPoint:point });
  } else if (commuteView && Object.hasOwn(commuteDemoMinutes, comparison)) {
    const day = astronomyDay(new Date(commuteDemoDate+'T12:00:00+08:00'));
    await launch('free', undefined, { deferAudio: true, cameraPoint: { station: commuteView, day, minute: commuteDemoMinutes[comparison] } });
  } else if (Object.hasOwn(celestialEvents, event)) {
    if (Number.isFinite(astronomyDay()[event])) await launch('free', undefined, { deferAudio:true, celestialEvent:event });
    else status.textContent = '厦门今天没有' + celestialEvents[event] + '。';
  } else if (tour === 'night') await launch('bridge', 'night', { deferAudio: true });
  else if (tour === 'panorama' || tour === 'helicopter' || tour === 'free' || (tour && allStops.some(station => station.id === tour)))
    await launch(tour, readViewTime(entry), { deferAudio: true, panoramaView: entry.get('view'), still: entry.get('still') === '1' });
  else requestedLaunch = false;
  if (requestedLaunch && !inFlight) return;
  if (requestedMap === 'city' || requestedMap === 'route') openPanel(requestedMap === 'city' ? 'city' : 'map');
}
async function restoreNavigation() {
  if (starting) {
    pendingNavigation = location.href;
    return;
  }
  const params = new URLSearchParams(location.search);
  const pose = params.get('tour') === 'free' && params.getAll('cam').length === 1 && decodeCamera(params.get('cam'));
  if (inFlight && pose && !game.flight) {
    closePanel();
    clearInput();
    const selection = readViewWeather(params);
    if (selection || !appliedWeatherPoint) {
      stopSceneWeather();
      game.setWeather(selection);
      if (params.has('weather')) writeViewWeather(selection);
    }
    lastPose = params.get('cam');
    game.visit({pose, station: allStops.find(s => s.id === params.get('place') && !s.airliner)});
    return;
  }
  // A history transition to another valid view does not enter an idle
  // lobby. Keep the resident geometry until the actual new eye is known.
  const next=params.get('tour');
  const retarget=!params.has('sky') && (['free','panorama','helicopter','night','brt'].includes(next) ||
    allStops.some(s=>s.id===next));
  if (inFlight || sheet.open) toLobby(false,retarget);
  airlineSelect.value = AIRLINES.find(item => item.id === params.get('airline'))?.id || 'xiamenair';
  restoring = true;
  try { await openDeepLink(params); }
  finally { restoring = false; }
}
window.addEventListener('popstate', restoreNavigation);
lobby.classList.remove('is-loading');
openDeepLink(entry);
