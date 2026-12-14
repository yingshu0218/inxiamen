const endpoint = 'https://api.met.no/weatherapi/locationforecast/2.0/complete';
const hour = 3600000;
const cacheLimit = 24;
const cacheLifetime = 6 * hour;
export const xiamenWeatherPoint = Object.freeze({ lat: 24.48, lon: 118.125, name: '厦门' });
export const weatherSource = Object.freeze({
  name: 'MET Norway · ECMWF',
  kind: 'model',
  resolutionKm: 9,
  url: 'https://api.met.no/doc/locationforecast/datamodel',
});
const shanghaiTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const number = value => Number.isFinite(value) ? value : null;
const fraction = value => Number.isFinite(value) ? clamp(value / 100, 0, 1) : null;
const label = (symbol, cloud) => {
  if (symbol.includes('thunder')) return '雷雨';
  if (/sleet|snow/.test(symbol)) return '雨雪';
  if (symbol.includes('showers')) return '阵雨';
  if (symbol.includes('rain')) return '降雨';
  if (symbol === 'fog') return '有雾';
  if (symbol === 'cloudy' || cloud > .83) return '阴';
  if (cloud > .22) return '晴间多云';
  return '晴朗';
};

export function readWeatherForecast(json, now) {
  const { meta, timeseries } = json?.properties ?? {};
  const units = meta?.units;
  const unitsExpected = {
    cloud_area_fraction: '%', cloud_area_fraction_low: '%', cloud_area_fraction_medium: '%',
    cloud_area_fraction_high: '%', fog_area_fraction: '%', wind_speed: 'm/s', wind_from_direction: 'degrees',
    air_temperature: 'celsius', dew_point_temperature: 'celsius', precipitation_amount: 'mm',
  };
  if (!Array.isArray(timeseries) || !units ||
      Object.entries(unitsExpected).some(([key, unit]) => units[key] != null && units[key] !== unit) ||
      units.cloud_area_fraction !== '%') throw new Error('天气源格式或单位不符');
  const rows = timeseries.filter(row => Number.isFinite(Date.parse(row?.time)));
  const row = rows.find(r => Date.parse(r.time) <= now && now < Date.parse(r.time) + hour) ??
    rows.find(r => Date.parse(r.time) >= now && Date.parse(r.time) - now <= hour);
  if (!row) throw new Error('天气源缺少当前时段');
  const instant = row.data?.instant?.details ?? {};
  const cloud = fraction(instant.cloud_area_fraction);
  if (cloud === null) throw new Error('天气源缺少总云量');
  const lowCloud = fraction(instant.cloud_area_fraction_low);
  const midCloud = fraction(instant.cloud_area_fraction_medium);
  const highCloud = fraction(instant.cloud_area_fraction_high);
  const fog = fraction(instant.fog_area_fraction);
  const oneHour = row.data?.next_1_hours;
  const symbol = oneHour?.summary?.symbol_code?.replace(/_(?:day|night|polartwilight)$/, '') ?? '';
  const precipitationMm = number(oneHour?.details?.precipitation_amount);
  const windSpeed = number(instant.wind_speed);
  const windFromDeg = number(instant.wind_from_direction);
  const windRad = windFromDeg * Math.PI / 180;
  const hasWind = windSpeed !== null && windFromDeg !== null;
  const temp = number(instant.air_temperature), dew = number(instant.dew_point_temperature);
  const elevation = number(json.geometry?.coordinates?.[2]);
  // Surface temperature/dewpoint proxy for a low convective deck, only when low clouds occur.
  const cloudBaseM = lowCloud >= .12 && temp !== null && dew !== null && elevation !== null
    ? clamp(elevation + 125 * Math.max(0, temp - dew), 120, 1850) : null;
  const cloudThicknessM = cloudBaseM === null ? null : 390 + 930 * lowCloud;
  const rain = clamp(Math.sqrt(Math.max(0, precipitationMm ?? 0) / 3), 0, 1);
  const validMs = Date.parse(row.time);
  return {
    validMs, validLocal: shanghaiTime.format(validMs), modelUpdatedAt: meta.updated_at ?? null,
    label: label(symbol, cloud), symbol, precipitationMm, precipitationPeriodMinutes: 60,
    temperatureC: temp, fogFraction: fog, visibilityM: null, windSpeed, windFromDeg,
    cloud, lowCloud, midCloud, highCloud,
    mist: clamp(.035 + (fog ?? (symbol === 'fog' ? .72 : 0)) * .88 + .35 * rain, 0, .9),
    rain, cloudBaseM, cloudThicknessM, cloudBaseEstimated: cloudBaseM !== null,
    cloudWindX: hasWind ? -windSpeed * Math.sin(windRad) : null,
    cloudWindZ: hasWind ? windSpeed * Math.cos(windRad) : null,
  };
}

export function createWeatherService({ fetcher = globalThis.fetch, now = Date.now, storage } = {}) {
  const listeners = new Set(), cache = new Map(), requests = new Map(), retries = new Map();
  if (storage === undefined) {
    try { storage = globalThis.localStorage; } catch { /* Storage can be disabled. */ }
  }
  const cacheKey = 'xm-weather-v1';
  function readStoredCache() {
    try {
      const entries = JSON.parse(storage?.getItem(cacheKey) ?? '[]');
      const time = now();
      for (const [key, entry] of entries) {
        const prior = cache.get(key);
        if (typeof key === 'string' && Number.isFinite(entry?.weather?.validMs) &&
            Number.isFinite(entry?.expiresAt) && time - entry.weather.validMs < cacheLifetime &&
            (!prior || prior.expiresAt < entry.expiresAt))
          cache.set(key, { ...entry, checkedInSession: false });
      }
    } catch { /* Discard corrupted or unavailable storage. */ }
  }
  readStoredCache();
  let selected, generation = 0, timer, disposed = false;
  let snapshot = Object.freeze({ status: 'demo', point: xiamenWeatherPoint, source: null, weather: null });
  function publish(status, weather, reason) {
    snapshot = Object.freeze({ status, point: selected?.point ?? xiamenWeatherPoint,
      source: weather ? weatherSource : null, weather: weather ? Object.freeze(weather) : null, reason });
    for (const listener of listeners) listener(snapshot);
  }
  const usable = (entry, time) => entry && time - entry.weather.validMs < cacheLifetime &&
    entry.weather.validMs - time <= hour;
  function remember(key, entry) {
    readStoredCache();
    cache.delete(key);
    cache.set(key, entry);
    while (cache.size > cacheLimit) cache.delete(cache.keys().next().value);
    try { storage?.setItem(cacheKey, JSON.stringify([...cache])); } catch { /* Memory cache still works. */ }
  }
  function request(point, key) {
    if (requests.has(key)) return requests.get(key).promise;
    const controller = new AbortController();
    const query = new URLSearchParams({ lat: point.gridLat, lon: point.gridLon });
    const timeout = setTimeout(() => controller.abort(), 7000);
    const promise = (async () => {
      const res = await fetcher(endpoint + '?' + query, { signal: controller.signal, credentials: 'omit' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const weather = readWeatherForecast(await res.json(), now());
      const expiry = Date.parse(res.headers.get('Expires'));
      const expiresAt = Math.max(now() + 15 * 60000, Number.isFinite(expiry) ? expiry : 0);
      const entry = { weather, expiresAt, checkedInSession: true };
      if (!disposed) remember(key, entry);
      return entry;
    })().finally(() => { clearTimeout(timeout); requests.delete(key); });
    requests.set(key, { controller, promise });
    return promise;
  }
  function schedule(token, deadline) {
    clearTimeout(timer);
    timer = setTimeout(() => { void load(token); }, Math.max(1000, deadline - now()));
  }
  async function load(token) {
    const { key, point } = selected;
    if (disposed || token !== generation) return;
    readStoredCache();
    const time = now(), entry = cache.get(key), retry = retries.get(key) ?? 0;
    if (globalThis.document?.hidden) {
      schedule(token, time + 60000);
      return;
    }
    if (usable(entry, time) && time < entry.expiresAt && time < entry.weather.validMs + hour) {
      publish(entry.checkedInSession ? 'live' : 'cached', entry.weather);
      schedule(token, Math.min(entry.expiresAt, entry.weather.validMs + hour));
      return;
    }
    const pending = time < Math.max(retry, entry?.expiresAt ?? 0);
    const cached = usable(entry, time) ? entry.weather : null;
    publish(cached ? 'cached' : pending ? 'demo' : 'loading', cached, pending ? 'unavailable' : undefined);
    if (pending) {
      schedule(token, Math.max(retry, entry?.expiresAt ?? 0));
      return;
    }
    try {
      const next = await request(point, key);
      if (disposed || token !== generation) return;
      publish('live', next.weather);
      schedule(token, next.expiresAt);
    } catch {
      if (disposed) return;
      retries.set(key, now() + 5 * 60000);
      if (retries.size > cacheLimit) retries.delete(retries.keys().next().value);
      if (token !== generation) return;
      publish(cached ? 'cached' : 'demo', cached, 'unavailable');
      schedule(token, retries.get(key));
    }
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    selectPoint({ lat, lon, name = '所选地点' } = xiamenWeatherPoint) {
      if (disposed || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return;
      const gridLat = (Math.round(lat * 20) / 20).toFixed(2);
      const gridLon = (Math.round(lon * 20) / 20).toFixed(2);
      const key = gridLat + ',' + gridLon;
      if (selected?.key === key && selected.point.lat === lat && selected.point.lon === lon && selected.point.name === name) return;
      selected = { key, point: Object.freeze({ lat, lon, name, gridLat: +gridLat, gridLon: +gridLon }) };
      clearTimeout(timer);
      const token = ++generation;
      readStoredCache();
      const entry = cache.get(key), cached = usable(entry, now()) ? entry.weather : null;
      const status = !cached ? 'loading' : entry.checkedInSession && now() < Math.min(entry.expiresAt, cached.validMs + hour) ? 'live' : 'cached';
      publish(status, cached);
      timer = setTimeout(() => { void load(token); }, 260);
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
      for (const { controller } of requests.values()) controller.abort();
      listeners.clear();
    },
  };
}
