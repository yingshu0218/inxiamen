import metroPlan from './metro-one-plan.json' with { type: 'json' };
import { project } from './route.js';
import { brtStops } from './brt-layout.js';

// The options reference the same stops used by the normal city map.
export const modeNames = { bus: '公交', taxi: '出租车', metro: '地铁', brt: 'BRT', ferry: '轮渡', air: '飞机', train:'动车', walk:'行人', vessel:'港区船舶' };

const placeIds = {
  train:['railway-yard','railway','railway-north-square'],
  walk:['zhongshan','hubin-frontage'],
  vessel:['haitian-berthing','dongdu-cargo-water','dongdu-passenger-water','wuyuan-sailing-water','dongdu','dongdu-flight','wuyuan'],
  ferry: ['ferry-resident-hall', 'piano-wharf', 'first-wharf-ferry', 'neicuoao', 'ferry', 'dongdu', 'sanqiutian'],
  air: ['gaoqi-runway', 'gaoqi-t3', 'gaoqi-t4'],
};
const roadViews = {
  hubin: ['hubin-frontage'],
  coast: ['zengcuoan-fish'],
  lianqian: ['lianqian-school', 'brt-longshan', 'brt-wolong'],
};
const wharfViews = {
  '厦门轮渡码头1号厅': 'ferry', '厦门轮渡码头2号厅': 'ferry', '鼓浪屿钢琴码头': 'piano-wharf',
  '东渡客运码头': 'dongdu', '鼓浪屿三丘田码头': 'sanqiutian',
};
const brtLine = new Set(brtStops.filter(stop => stop.link.id !== 'airport').map(stop => 'brt-' + stop.id));

export function largeVesselView(target,height){
  const {x,z,heading,length}=target;
  const dx=Math.sin(heading),dz=-Math.cos(heading);
  const view=(aft,port,rise)=>({
    x:x+length*(-dx*aft+dz*port), y:height+length*rise,
    z:z+length*(-dz*aft-dx*port),
  });
  // The quay is to starboard at Haitian. Look under the crane booms
  // from the harbour, leaving extra room for a narrow screen.
  if(target.id==='maritime-haitian-berth-16')return {
    view:view(.53,.96,.46),portraitView:view(1.05,.81,.55),
    focusHeight:height+2,portraitFovBoost:23,
  };
  return {view:view(1,0,.67),portraitFovBoost:23};
}

function surfaceView(id, name, x, z) {
  return { id, name, x, z, groundRelative: true, focusHeight: 2, fov: 55, view: { x: x+24, y: 55, z: z+61 } };
}
const metroStations = metroPlan.stations.map(([name, lon, lat]) => {
  const { x, z } = project(lon, lat);
  return surfaceView('metro-stop-' + name, name + '站 · 地表', x, z);
});

function setOptions(select, options, empty) {
  const signature = JSON.stringify(options);
  if (select.dataset.signature === signature) return;
  const previous = select.value;
  select.dataset.signature = signature;
  select.replaceChildren(...(options.length ? options : [['', empty]]).map(([value, label]) => new Option(label, value)));
  if (options.some(([value]) => value === previous)) select.value = previous;
  select.disabled = !options.length;
}

export function bindTransportMenu(byId, stops, brtViews, getGame, visit, follow) {
  const mode = byId('transport-mode'), route = byId('transport-route');
  const vehicle = byId('transport-vehicle'), place = byId('transport-place');
  const followButton = byId('transport-follow'), visitButton = byId('transport-visit');
  const sites = new Map(stops.map(site => [site.id, site]));
  let currentPlaces = new Map();
  const board = byId('transport-board'), body = byId('transport-board-rows');
  let boardSignature;
  function renderBoard(rows, type, formatTime) {
    if (!board.open) return;
    const values = rows.map(row => [
      row.scheduledTime ?? (Number.isFinite(row.scheduledSeconds) ? formatTime(row.scheduledSeconds) : '—'),
      row.label, row.nextStop, row.viewKind === 'timetable-only' ? row.status + ' · 仅班表' : row.status,
    ]);
    const key = JSON.stringify([type, values]);
    if (key === boardSignature) return;
    boardSignature = key;
    const note = byId('transport-board-note');
    if(type==='vessel')note.textContent=values.length
      ? '按场景航迹推算下一次靠离与过境。船位和时间均为模拟。'
      : '五缘湾外帆航为连续模拟，无固定班表。';
    else if (['walk','train'].includes(type)) note.textContent = '当前为场景模拟，无固定班表。';
    else if (type === 'taxi') note.textContent = '出租车巡游接客，无固定班表。';
    else if (!values.length) note.textContent = '此线路暂无班次。';
    else if (type === 'ferry') note.textContent = '三丘田早晚班按公布常规时刻模拟，其他线路节选。船位、调度及临时调整不代表实况。';
    else note.textContent = '';
    note.hidden = !note.textContent;
    byId('transport-board-table').hidden = !values.length;
    body.replaceChildren();
    for (const [time, name, next, status] of values) {
      const row = body.insertRow();
      row.insertCell().textContent = time;
      const detail = row.insertCell();
      detail.textContent = name;
      if (next) {
        const stop = document.createElement('small');
        stop.textContent = next;
        detail.append(stop);
      }
      row.insertCell().textContent = status;
    }
  }
  function render() {
    const game = getGame(), type = mode.value;
    const active = game.transport.getVehicles(type).filter(row => row.followable !== false && row.active !== false);
    const scheduled = game.transport.getTimetable(type);
    const routes = [...new Set([...active, ...scheduled].map(row => row.route).filter(Boolean))].sort();
    setOptions(route, [['', '全部线路'], ...routes.map(label => [label, label])]);
    const matches = row => !route.value || row.route === route.value;
    renderBoard(scheduled.filter(matches), type, game.formatTransportTime);
    const vehicles = active.filter(matches);
    const previousMode = vehicle.dataset.mode;
    vehicle.dataset.mode = type;
    setOptions(vehicle, vehicles.map(row => [row.id, type === 'metro'
      ? row.label + (row.viewKind === 'surface-trace' ? ' · 地表追踪' : ' · 高架可见') : row.label]), '当前没有活动班次');
    if (type === 'metro' && previousMode !== type) {
      const elevated = vehicles.find(row => row.level === 'elevated');
      if (elevated) vehicle.value = elevated.id;
    }
    const current = vehicles.find(row => row.id === vehicle.value);
    followButton.disabled = !current;
    followButton.textContent = current?.viewKind === 'surface-trace' ? '追踪地表位置' : '跟随观看';
    const service = current ?? scheduled.find(matches);
    const info = [];
    if (current) {
      if (current.route) info.push(current.route);
      if (current.rotorcraft) info.push(current.place);
      if (current.nextStop) info.push('下一站 ' + current.nextStop);
      if(current.berth)info.push(current.berth);
      if (current.status) info.push(current.status);
      if(type==='vessel')info.push((current.speed/.514444).toFixed(1)+' 节');
    } else {
      info.push('当前没有可跟随的班次');
      if (service?.scheduledTime) info.push('计划 ' + service.scheduledTime);
      if (service?.status) info.push(service.status);
    }
    byId('transport-status').textContent = info.join(' · ');
    byId('transport-clock').textContent = game.atmosphere.state.day.localDate+' '+game.trafficClock;
    let ids = current?.rotorcraft ? ['yanwu-sea','bridge','campus','island','ferry','zengcuoan-fish'] : placeIds[type] ?? [];
    if (type === 'bus' || type === 'taxi') {
      ids = current && route.value ? roadViews[current.corridor] ?? [] : Object.values(roadViews).flat();
    }
    if (type === 'ferry' && route.value && service) ids = [service.originView ?? wharfViews[service.origin], service.nextStopView ?? wharfViews[service.nextStop]];
    if(type==='vessel' && route.value)ids=route.value==='五缘湾外海'
      ? ['wuyuan-sailing-water','wuyuan']:ids.filter(id=>!id.startsWith('wuyuan'));
    let places = ids.map(id => sites.get(id)).filter(Boolean);
    if (type === 'metro') places = [sites.get('gaoji'), ...metroStations.filter(site => game.canVisit(site, type))].filter(Boolean);
    if (type === 'brt') places = brtViews.filter(site => brtLine.has(site.id));
    if (current) places.unshift({ id: 'current', name: '当前' + modeNames[type] + '所在位置' });
    currentPlaces = new Map(places.map(site => [site.id, site]));
    setOptions(place, places.map(site => [site.id, site.name]), '暂无机位');
    visitButton.disabled = !places.length;
  }
  board.ontoggle = () => { if (board.open && getGame()) render(); };
  mode.onchange = () => {
    route.value = '';
    render();
  };
  route.onchange = vehicle.onchange = render;
  followButton.onclick = () => follow(mode.value, vehicle.value);
  visitButton.onclick = () => {
    if (place.value === 'current') {
      const target = getGame().transport.getTarget(mode.value, vehicle.value);
      if (!target || target.active === false) return render();
      const focus = surfaceView('transport-position', target.label + ' · 当前机位', target.x, target.z);
      focus.groundRelative = false;
      const height = Math.max(target.altitude, getGame().geo.heightAt(target.x, target.z));
      focus.focusHeight = height;
      focus.view.y += height;
      if(mode.value==='vessel' && target.length>60){
        Object.assign(focus,largeVesselView(target,height));
      }
      visit(focus);
    } else if (currentPlaces.has(place.value)) visit(currentPlaces.get(place.value));
  };
  return render;
}
