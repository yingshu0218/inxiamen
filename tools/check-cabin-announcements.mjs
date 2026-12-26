// Exercise the real flight and audio controllers without opening a 3D window.
// Optional --render uses an isolated install of node-web-audio-api and FFmpeg.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';

const render = process.argv[2] === '--render';
const dest = process.argv[4];
const sampleRate = 24000;
const NativeOffline = render ?
  (await import(pathToFileURL(process.argv[3]))).OfflineAudioContext : null;
const vite = await createServer({ configFile: false, logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
const directories = ['audio', 'aircraft/787/sounds'];
const assets = directories.flatMap(dir => readdirSync(join('public', dir))
  .filter(file => /\.(wav|mp3)$/.test(file)).map(file => '/' + dir + '/' + file));
const durations = new Map(assets.map(path => [path, +execFileSync('ffprobe', ['-v', 'error',
  '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', 'public' + path]).toString()]));
const session = new Map();
globalThis.localStorage = { getItem: key => session.get(key) ?? null,
  setItem: (key, value) => session.set(key, value) };
const previousFetch = globalThis.fetch;
globalThis.fetch = async path => path.startsWith('/audio/') || path.startsWith('/aircraft/787/sounds/') ?
  { ok: durations.has(path), arrayBuffer: async () => ({ path }) } : previousFetch(path);

function stubNode() {
  const param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {},
    exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  return { gain: param(), frequency: param(), Q: param(), pan: param(),
    connect(node) { return node; }, disconnect() {}, start() {} };
}

class ClockedAudio {
  constructor(seconds, native) {
    this.currentTime = 0;
    this.sampleRate = sampleRate;
    this.state = 'running';
    this.native = native ? new NativeOffline(2, Math.ceil(seconds * sampleRate), sampleRate) : null;
    this.destination = this.native?.destination ?? stubNode();
    this.sources = [];
    this.buffers = new Map();
    this.paths = new WeakMap();
  }
  async decodeAudioData({ path }) {
    if (!this.buffers.has(path)) {
      const file = this.native && readFileSync('public' + path);
      const data = this.native ? this.native.decodeAudioData(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)) :
        Promise.resolve(this.createBuffer(1, Math.ceil(this.sampleRate * durations.get(path)), this.sampleRate));
      this.buffers.set(path, data.then(buffer => {
        this.paths.set(buffer, path);
        return buffer;
      }));
    }
    return this.buffers.get(path);
  }
  async resume() {}
  keep(node) { node.disconnect = () => {}; return node; }
  createGain() { return this.keep(this.native?.createGain() ?? stubNode()); }
  createOscillator() { return this.native?.createOscillator() ?? stubNode(); }
  createBiquadFilter() { return this.native?.createBiquadFilter() ?? stubNode(); }
  createStereoPanner() { return this.keep(this.native?.createStereoPanner() ?? stubNode()); }
  createBuffer(channels, length, rate) {
    if (this.native) return this.native.createBuffer(channels, length, rate);
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { numberOfChannels: channels, length, sampleRate: rate, duration: length / rate,
      getChannelData: index => data[index] };
  }
  createBufferSource() {
    const native = this.native?.createBufferSource();
    const clock = this;
    const source = {
      loop: false, playbackRate: native?.playbackRate ?? stubNode().gain,
      connect(target) { native?.connect(target); return target; },
      disconnect() {},
      start(time = 0, offset = 0) {
        this.from = time;
        this.offset = offset;
        this.end = this.loop ? Infinity : time + (this.buffer.duration - offset) / (this.playbackRate.value || 1);
        this.path = clock.paths.get(this.buffer);
        if (native) {
          native.buffer = this.buffer;
          native.loop = this.loop;
          native.start(time, offset);
        }
        clock.sources.push(this);
      },
      stop(time) {
        this.end = Math.min(this.end, time);
        native?.stop(time);
      },
    };
    return source;
  }
  advance(time) {
    this.currentTime = time;
    for (const source of this.sources) {
      if (source.end <= time && !source.ended) {
        source.ended = true;
        source.onended?.();
      }
    }
  }
  async export(path) {
    const buffer = await this.native.startRendering();
    const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
    const pcm = new Float32Array(left.length * 2);
    for (let i = 0; i < left.length; i++) {
      pcm[2 * i] = left[i];
      pcm[2 * i + 1] = right[i];
    }
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(sampleRate), '-ac', '2',
      '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '96k', path], { input: Buffer.from(pcm.buffer) });
  }
}

try {
  const { FlightSound } = await vite.ssrLoadModule('/src/sound.js');
  const { AirlinerArrival, arrivalStops } = await vite.ssrLoadModule('/src/airliner-arrival.js');
  const shortFile = 'pa-landing-short', welcome = 'pa-welcome', neutral = 'pa-welcome-neutral';
  const open = async (id, rate, airline = 'xiamenair', useNative = false) => {
    const clock = new ClockedAudio(480, useNative);
    if (useNative) await Promise.all(assets.map(path => clock.decodeAudioData({ path })));
    globalThis.window = { AudioContext: function() { return clock; } };
    session.clear();
    const sound = new FlightSound();
    sound.unlock();
    const flight = new AirlinerArrival(5.36);
    function restart() {
      flight.spawnAt(arrivalStops.find(stop => stop.id === id).distance);
      flight.playback = rate;
      flight.airline = airline;
      sound.resetFlight(true, flight);
    }
    restart();
    return { flight, clock, sound, restart };
  };
  const rundown = [];
  const ticks = async (scenario, seconds, control, stopAfterParking = true) => {
    const { flight, clock, sound } = scenario;
    const steps = 6;
    let ground, taxi, park, quiet;
    for (let tick = 0; tick <= seconds * 10; tick++) {
      const now = tick / 10;
      clock.advance(now);
      for (let step = 0; step < steps && tick; step++) flight.update(1 / (10 * steps));
      if (flight.grounded) ground ??= now;
      if (flight.cabinStage === 'quiet') quiet ??= now;
      if (flight.phase === 'taxi') taxi ??= now;
      if (flight.arrived) park ??= now;
      const view = control?.(scenario, now);
      if (view !== 'away') sound.update(flight, { rain: 0 }, view ?? 'rightWindow');
      // Promise chains settle between audio ticks.
      await new Promise(resolve => setImmediate(resolve));
      if (stopAfterParking && park !== undefined && now >= park + 160) break;
    }
    const pack = source => ({ file: source.path.split('/').at(-1).slice(0, -4),
      from: source.from, to: +source.end.toFixed(3), offset: +source.offset.toFixed(3) });
    const music = clock.sources.filter(s => s.path?.startsWith('/audio/') && !s.path.includes('/pa-')).map(pack);
    const speech = clock.sources.filter(s => s.path?.startsWith('/audio/pa-')).map(pack);
    for (let i = 1; i < speech.length; i++) assert(speech[i].from + .001 >= speech[i - 1].to, 'overlapping speech');
    return { quiet, ground, taxi, park, speech, music };
  };
  for (const [id, rate, airline, wanted] of [
    ['787', 1, 'xiamenair', ['pa-descent', 'pa-landing', 'pa-taxi', welcome]],
    ['787-short', 1, 'xiamenair', [shortFile, 'pa-taxi', welcome]],
    ['787', 2, 'xiamenair', ['pa-descent', 'pa-landing', 'pa-taxi', welcome]],
    ['787-short', 2, 'xiamenair', [shortFile, 'pa-taxi', welcome]],
    ['787', 4, 'xiamenair', ['pa-descent', 'pa-landing', 'pa-taxi', welcome]],
    ['787-short', 4, 'xiamenair', [shortFile, 'pa-taxi', welcome]],
    ['787-final', 1, 'xiamenair', [shortFile, 'pa-taxi', welcome]],
    ['787-final', 2, 'xiamenair', ['pa-taxi', welcome]],
    ['787-final', 4, 'xiamenair', ['pa-taxi', welcome]],
    ['787-full', 1, 'xiamenair', ['pa-descent', 'pa-city', 'pa-landing', 'pa-taxi', welcome]],
    ['787-full', 4, 'xiamenair', ['pa-descent', 'pa-city', 'pa-landing', 'pa-taxi', welcome]],
    ['787-taxi', 1, 'hainan', ['pa-taxi', neutral]],
    ['787', 1, 'china-southern', ['pa-descent', 'pa-landing', 'pa-taxi', neutral]],
  ]) {
    const native = render && id === '787' && rate === 1 && airline === 'xiamenair';
    const scenario = await open(id, rate, airline, native);
    const result = await ticks(scenario, native ? 478 : 1000);
    assert.deepEqual(result.speech.map(event => event.file), wanted, [id, rate, airline].join('/'));
    for (const event of result.speech) {
      const length = durations.get('/audio/' + event.file + '.mp3');
      assert(Math.abs(event.to - event.from - length) < .085, event.file + ' clipped');
      if (event.file.includes('landing')) assert(event.to <= result.quiet);
      if (event.file === 'pa-taxi') assert(event.from >= result.taxi && event.to <= result.park);
      if (event.file.startsWith('pa-welcome')) assert(event.from >= result.park);
    }
    if (airline === 'xiamenair') assert.equal(result.music.filter(e => e.file === 'xiamenair-deplaning').length, 1);
    else assert(!result.music.some(e => e.file.startsWith('xiamenair-')));
    if (id === '787' && rate === 1 && airline === 'xiamenair') {
      const arrivalMusic = result.music.find(e => e.file === 'xiamenair-deplaning');
      assert(arrivalMusic.from < result.park && arrivalMusic.to - result.speech.at(-1).to > 40);
    }
    if (native) await scenario.clock.export(join(dest, 'default-787-offline-mix.mp3'));
    rundown.push({ id, rate, airline, ...result });
  }

  // A full album can outlast a short accelerated flight. It must play out
  // without switching at the gate or replaying the head of a paused piece.
  for (const [id, rate] of [['787', 1], ['787-short', 4], ['787-full', 1]]) {
    const session = await open(id, rate, 'xiamenair');
    session.sound.chooseMusic('album');
    const { music } = await ticks(session, 500, null, false);
    const wanted = ['xiamenair-boarding', 'kitto-mata-itsuka', 'dimanche-et-fetes',
      'gulangyu-waves', 'blue-sky-egret', 'xiamenair-deplaning'];
    assert.deepEqual(music.filter(e => !e.offset).map(e => e.file), wanted);
    for (const file of wanted) {
      const events = music.filter(e => e.file === file);
      const duration = durations.get('/audio/' + file + '.mp3');
      const last = events.at(-1);
      assert(Math.abs(last.to - last.from + last.offset - duration) < .01, file + ' clipped');
      if (events.length > 1) assert(Math.abs(events[0].to - events[0].from - last.offset) < .08);
    }
    rundown.push({ album: id, rate, music });
  }

  const check = (id, rate) => open(id, rate);
  let scenario = await check('787-short', 1);
  let result = await ticks(scenario, 50, ({ sound }, now) => {
    if (now === 1) sound.quiet({ leaveCabin: true });
    if (now >= 1 && now < 4) return 'away';
    return now >= 7 ? 'chase' : 'rightWindow';
  });
  assert.equal(result.speech.length, 1);
  assert(result.speech[0].to < 1.1);

  scenario = await check('787-short', 1);
  result = await ticks(scenario, 24, ({ sound, flight, restart }, now) => {
    if (now === 1) flight.playback = 4;
    if (now === 2) sound.toggle();
    if (now === 5) sound.toggle();
    if (now === 9) restart();
    if (now === 19) sound.replaySpeech(flight);
  });
  assert.deepEqual(result.speech.map(s => s.file), [shortFile, shortFile, shortFile]);
  assert(result.speech[0].to < 2.1 && result.speech[1].from >= 9 && result.speech[2].from >= 19);
  rundown.push({ controls: 'speed, mute, restart, replay', speech: result.speech });

  scenario = await check('787-taxi', 1);
  scenario.sound.toggle();
  result = await ticks(scenario, 170, ({ sound, flight }) => {
    if (flight.arrived && !sound.enabled) sound.toggle();
  });
  assert.deepEqual(result.speech.map(s => s.file), [welcome]);
  rundown.push({ controls: 'first audio at stand', ...result });

  const normalFetch = globalThis.fetch;
  let release;
  globalThis.fetch = async (path, ...args) => {
    if (path === '/audio/pa-landing-short.mp3') await new Promise(resolve => { release = resolve; });
    return normalFetch(path, ...args);
  };
  try {
    scenario = await check('787-short', 1);
    scenario.flight.spawnAt(arrivalStops.find(stop => stop.id === '787-taxi').distance);
    scenario.flight.update(1000);
    scenario.flight.airline = 'hainan';
    scenario.sound.resetFlight(true, scenario.flight);
    scenario.sound.chooseMusic('xiamenair-boarding');
    scenario.sound.setVolume(.35);
    assert.equal(new FlightSound().volume, .35);
    release();
    result = await ticks(scenario, 18);
    assert.deepEqual(result.speech.map(s => s.file), [neutral]);
    assert.deepEqual(result.music.map(s => s.file), ['gulangyu-waves']);
    rundown.push({ controls: 'late fetch, jump to the stand, airline change and saved volume', ...result });
  } finally { globalThis.fetch = normalFetch; }
  console.log(JSON.stringify(rundown, null, 2));
} finally {
  globalThis.fetch = previousFetch;
  await vite.close();
}
