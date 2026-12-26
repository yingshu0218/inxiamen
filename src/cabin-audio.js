import durations from './cabin-announcement-durations.json' with { type: 'json' };

// The route chooses a programme by position, including when joining midway.
const harborMusic = { file: 'gulangyu-waves', title: '鼓浪屿之波' };
const taxiMusic = { file: 'dimanche-et-fetes', title: '假日时光' };
const legacyFarewell = { file: 'blue-sky-egret', title: '蓝天白鹭之歌' };
const boarding = { file: 'xiamenair-boarding', title: '鹭岛登机', xiamenOnly: true };
const deplaning = { file: 'xiamenair-deplaning', title: '海湾归航', xiamenOnly: true };
const speechClip = (file, title) => ({ file, title, duration: durations[file] });
const welcome = speechClip('pa-welcome', '欢迎抵达厦门');
const neutralWelcome = speechClip('pa-welcome-neutral', '欢迎抵达厦门');
const shortLanding = speechClip('pa-landing-short', '着陆准备');
const cabinPrograms = {
  clouds: {
    music: { file: 'kitto-mata-itsuka', title: '一定会再会（きっとまたいつか）' },
    speech: speechClip('pa-descent', '下降准备'),
  },
  city: {
    music: taxiMusic,
    speech: speechClip('pa-city', '杏林湾观景'),
  },
  harbor: {
    music: harborMusic,
    speech: null,
  },
  landing: {
    music: harborMusic,
    speech: speechClip('pa-landing', '着陆准备'),
  },
  quiet: { music: null, speech: null },
  landed: { music: taxiMusic, speech: speechClip('pa-taxi', '滑行安全提示') },
  parked: { music: deplaning, speech: welcome },
};
export const cabinTracks = [cabinPrograms.clouds.music, taxiMusic, harborMusic, legacyFarewell, boarding, deplaning];

export function cabinProgram(stage, airline) {
  const program = cabinPrograms[stage] ?? cabinPrograms.quiet;
  if (airline === 'xiamenair') return program;
  const arrived = stage === 'landed' || stage === 'parked';
  return { music: arrived ? cabinPrograms.harbor.music : null,
    speech: stage === 'parked' ? neutralWelcome : program.speech };
}

const album = [boarding, cabinPrograms.clouds.music, taxiMusic, harborMusic, legacyFarewell, deplaning];
const approachSet = [boarding, cabinPrograms.clouds.music, taxiMusic, harborMusic, legacyFarewell];

// A phase boundary changes the next selection, never the voice already
// playing. Preserve the exact offset through the sterile landing interval.
export function cabinMusic(flight, channel, choice) {
  const { airline, cabinStage: stage } = flight;
  const { clip, finished } = channel;
  const program = cabinProgram(stage, airline).music;
  if (choice !== 'auto' && choice !== 'album') {
    const selected = cabinTracks.find(item => item.file === choice);
    return selected?.xiamenOnly && airline !== 'xiamenair' ? program : selected;
  }
  if (airline !== 'xiamenair') return program;
  if (stage === 'quiet' || (clip && !finished)) return clip;
  if (choice === 'album') return album[album.indexOf(clip) + 1] ?? deplaning;
  if (stage === 'parked') return deplaning;
  if (stage === 'landed') {
    if (clip === deplaning || clip === taxiMusic || cabinSpeechWindow(flight) < 32) return deplaning;
    return taxiMusic;
  }
  if (!clip) return stage === 'clouds' ? boarding : program;
  return approachSet[(approachSet.indexOf(clip) + 1) % approachSet.length];
}

export function cabinSpeechWindow(flight) {
  return flight.cabinSpeechLeft / flight.playback;
}

export function cabinAnnouncement(flight) {
  const stage = flight.joinedHarbor && flight.cabinStage === 'harbor' ? 'clouds' : flight.cabinStage;
  const { speech } = cabinProgram(stage, flight.airline);
  if (!speech) return null;
  const remaining = cabinSpeechWindow(flight) - .35;
  if (flight.cabinStage === 'landing' && (flight.shortCabinApproach || remaining < speech.duration)) {
    return remaining >= shortLanding.duration ? shortLanding : null;
  }
  return remaining >= speech.duration ? speech : null;
}

// Each channel holds only its current decoded clip. Loading never starts playback
// itself, so a late response cannot speak over a pause or a different flight.
export class CabinChannel {
  constructor(ctx, output, fadeIn) {
    this.ctx = ctx;
    this.output = output;
    this.fadeIn = fadeIn;
    this.clip = null;
    this.offset = 0;
    this.retryAfter = 0;
    this.quietUntil = 0;
  }
  select(clip, restart = false) {
    if (this.clip === clip && !restart) return;
    this.pause();
    if (this.clip !== clip) {
      this.request?.abort();
      this.request = null;
      this.buffer = null;
      this.clip = clip;
    }
    this.offset = 0;
    this.finished = false;
    this.retryAfter = 0;
  }
  async load() {
    if (!this.clip || this.buffer || this.request || performance.now() < this.retryAfter) return;
    const request = new AbortController();
    this.request = request;
    try {
      const response = await fetch('/audio/' + this.clip.file + '.mp3', { signal: request.signal });
      if (!response.ok) throw new Error('客舱音频加载失败');
      const bytes = await response.arrayBuffer();
      if (this.request !== request) return;
      const buffer = await this.ctx.decodeAudioData(bytes);
      if (this.request === request) this.buffer = buffer;
    } catch {
      if (this.request === request) this.retryAfter = performance.now() + 5000;
    } finally {
      if (this.request === request) this.request = null;
    }
  }
  play() {
    if (!this.clip || this.finished || this.voice || this.ctx.state !== 'running' ||
        this.ctx.currentTime < this.quietUntil) return false;
    if (!this.buffer) {
      this.load();
      return false;
    }
    const now = this.ctx.currentTime;
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    source.buffer = this.buffer;
    gain.gain.setValueAtTime(0, now);
    gain.gain.setTargetAtTime(1, now, this.fadeIn);
    source.connect(gain).connect(this.output);
    const voice = { source, gain, started: now - this.offset };
    this.voice = voice;
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (this.voice === voice) {
        this.voice = null;
        this.finished = true;
      }
    };
    source.start(now, this.offset);
    return true;
  }
  get remaining() {
    if (this.finished) return 0;
    const offset = this.voice ? this.ctx.currentTime - this.voice.started : this.offset;
    return Math.max(0, (this.buffer?.duration ?? this.clip?.duration ?? 0) - offset);
  }
  pause() {
    if (!this.voice) return;
    const { source, gain, started } = this.voice, now = this.ctx.currentTime;
    this.voice = null;
    this.offset = Math.min(this.buffer.duration, now - started);
    this.finished = this.offset >= this.buffer.duration;
    this.quietUntil = now + .06;
    gain.gain.setTargetAtTime(0, now, .012);
    source.stop(this.quietUntil);
  }
}
