import { manualWeather } from './weather-patterns.js';

// Display order and names for selectable scene weather. IDs also identify
// rendering presets, including the original flight defaults and forecasts.
export const weatherModes = Object.freeze({
  cloudless: '无云',
  clear: '晴朗（有云）',
  scattered: '稀疏云',
  cumulus: '晴间积云',
  cloudy: '多云',
  overcast: '阴天 · 大片覆盖',
  mist: '海雾',
  'light-rain': '小雨',
  'moderate-rain': '中雨',
  'heavy-rain': '大雨',
  rain: '阵雨',
  thunderstorm: '雷阵雨',
  natural: '自然演变',
  live: '当地天气',
});

// Random is a one-shot action. The actual preset remains selected and
// shareable. Never subscribe to a weather service as a side effect of a draw.
export function randomWeather(current, random = Math.random) {
  const pool = Object.keys(manualWeather).filter(mode => mode !== current);
  return pool[Math.floor(random() * pool.length)];
}

export function readViewWeather(params) {
  if (params.getAll('weather').length !== 1) return;
  const mode = params.get('weather');
  if (mode === 'random') return randomWeather();
  if (mode === 'natural' || Object.hasOwn(manualWeather, mode)) return mode;
}
