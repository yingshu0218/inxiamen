// The same normalized precipitation and cloud inputs feed both forecast and
// simulated weather. The meter values are scene parameters for the manual presets.
export const cloudPresets = Object.freeze({
  cloudless: { label:'无云', cloud:0, lowCloud:0, midCloud:0, highCloud:0, cloudBaseM:1000, cloudThicknessM:1000, mist:.045, rain:0 },
  scattered: { label:'稀疏云', cloud:.23, lowCloud:.27, midCloud:.15, highCloud:.06, cloudBaseM:860, cloudThicknessM:1360, mist:.065, rain:0 },
  overcast: { label:'大片覆盖', cloud:.90, lowCloud:.92, midCloud:.54, highCloud:.18, cloudBaseM:740, cloudThicknessM:1550, mist:.16, rain:0 },
});

export const manualWeather = Object.freeze({
  ...cloudPresets,
  clear: { cloud:.12, mist:.045, rain:0 },
  cumulus: { cloud:.49, mist:.12, rain:0 },
  mist: { cloud:.59, mist:.85, rain:0 },
  cloudy: { cloud:.64, lowCloud:.58, midCloud:.42, highCloud:.19, cloudBaseM:890, cloudThicknessM:1450, mist:.12, rain:0 },
  'light-rain': { cloud:.77, lowCloud:.69, midCloud:.47, highCloud:.16, cloudBaseM:680, cloudThicknessM:1120, mist:.28, rain:.20 },
  'moderate-rain': { cloud:.88, lowCloud:.84, midCloud:.64, highCloud:.24, cloudBaseM:520, cloudThicknessM:1450, mist:.47, rain:.51 },
  'heavy-rain': { cloud:.96, lowCloud:.96, midCloud:.75, highCloud:.32, cloudBaseM:360, cloudThicknessM:1800, mist:.67, rain:.93 },
  rain: { cloud:.78, lowCloud:.76, midCloud:.48, highCloud:.16, cloudBaseM:620, cloudThicknessM:1640, mist:.30, rain:.78 },
  thunderstorm: { cloud:.94, lowCloud:.93, midCloud:.74, highCloud:.37, cloudBaseM:480, cloudThicknessM:2350, mist:.46, rain:1 },
});

function smoothUnit(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

// A wet opening, a receding shower, a dry gap and a second advancing edge.
// Phase follows elapsed simulation time, including replay speed and pause.
export function showerEnvelope(seconds) {
  const phase = ((seconds + 6) % 38 + 38) % 38;
  return smoothUnit(phase / 6) * (1 - smoothUnit((phase - 15) / 9));
}

export function stormFlash(seconds) {
  const phase = ((seconds % 38) + 38) % 38;
  // Separated intracloud discharges with a soft decay after each strike.
  const strike = phase < 6 ? 1.8 : 9.4;
  const age = phase - strike;
  return age < 0 || age > .72 ? 0 : smoothUnit(age / .075) * (1 - smoothUnit((age - .075) / .645));
}

export function precipitationAt(mode, weather, elapsed, naturalRain) {
  const symbol = weather?.symbol ?? '';
  const storm = mode === 'thunderstorm' || (mode === 'live' && symbol.includes('thunder')) ||
    (mode === 'natural' && naturalRain > .72);
  const showers = mode === 'rain' || mode === 'thunderstorm' || (mode === 'live' && symbol.includes('showers'));
  const envelope = showers ? showerEnvelope(elapsed) : 1;
  return { rain:(weather?.rain ?? naturalRain) * envelope, flash:storm ? stormFlash(elapsed) : 0 };
}
