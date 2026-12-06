import { generateMusic, patches } from './music.js';
import { sessionNow, subscribe } from './sync.js';
import { subscribeTurntablePlayback, turntableIsPlaying } from './turntable.js';

const enable = document.getElementById(window.parent === window ? 'enable-music' : 'preview-enable-music');
const crossfade = .36;
const playbackLevel = .9;
let audio;
let requested;
let clip;
let playing;

function brushNoise(offline, sampleRate) {
  const buffer = offline.createBuffer(1, Math.ceil(.25 * sampleRate), sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 1;
  let previous = 0;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const sample = seed / 2 ** 31 - 1;
    data[i] = (sample - previous) * .5;
    previous = sample;
  }
  return buffer;
}

function renderTrack(track) {
  const { beats, notes, secondsPerBeat, brightness, room } = generateMusic(track);
  const duration = beats * secondsPerBeat;
  const sampleRate = 22050;
  const OfflineContext = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
  const offline = new OfflineContext(1, Math.ceil(duration * 2 * sampleRate), sampleRate);
  const mix = offline.createGain();
  mix.connect(offline.destination);
  for (const [time, level] of [[.057, room], [.109, room * .65], [.173, room * .4]]) {
    const reflection = offline.createDelay();
    reflection.delayTime.value = time;
    const wet = offline.createGain();
    wet.gain.value = level;
    mix.connect(reflection).connect(wet).connect(offline.destination);
  }
  const noise = brushNoise(offline, sampleRate);
  for (let cycle = 0; cycle < 2; cycle++) {
    for (const { beat, pitch, length, level, voice } of notes) {
      const start = cycle * duration + beat * secondsPerBeat;
      const end = start + length * secondsPerBeat;
      const patch = patches[voice];
      const peak = start + Math.min(patch?.attack ?? .01, (end - start) * .35);
      const envelope = offline.createGain();
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(level, peak);
      if (patch?.sustain || voice === 'strings' || voice === 'reed') {
        envelope.gain.setValueAtTime(level, end - Math.min(.1, (end - peak) * .5));
      } else {
        envelope.gain.exponentialRampToValueAtTime(level * .32, peak + (end - peak) * .44);
      }
      envelope.gain.exponentialRampToValueAtTime(.0001, end);
      envelope.connect(mix);
      if (!patch) {
        const brush = offline.createBufferSource();
        brush.buffer = noise;
        brush.connect(envelope);
        brush.start(start, (Math.floor(beat * 317) % 83) / 1000);
        brush.stop(end);
        continue;
      }
      const hz = 440 * 2 ** ((pitch - 69) / 12);
      for (const [ratio, volume] of patch.partials) {
        if (hz * ratio >= sampleRate / 2) continue;
        const osc = offline.createOscillator();
        const partial = offline.createGain();
        osc.frequency.value = hz * ratio;
        partial.gain.value = volume * (ratio > 1.1 ? brightness : 1);
        osc.connect(partial).connect(envelope);
        osc.start(start);
        osc.stop(end);
      }
    }
  }
  const completed = new Promise(resolve => { offline.oncomplete = event => resolve(event.renderedBuffer); });
  return (offline.startRendering() ?? completed).then(buffer => ({ buffer, duration }));
}

function fadeOut(now, duration) {
  const gain = playing.gain.gain;
  if (typeof gain.cancelAndHoldAtTime === 'function') gain.cancelAndHoldAtTime(now);
  else {
    const level = gain.value;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(level, now);
  }
  gain.linearRampToValueAtTime(0, now + duration);
  playing.source.stop(now + duration);
  playing = null;
}

function update() {
  enable.hidden = !requested || audio?.state === 'running';
  if (!requested || turntableIsPlaying()) {
    if (playing) fadeOut(audio.currentTime, .12);
    return;
  }
  if (audio?.state !== 'running' || (playing?.key === requested.key && playing.startedAt === requested.startedAt)) return;
  if (clip?.key !== requested.key) {
    const next = { key: requested.key };
    clip = next;
    renderTrack(requested).then(rendered => {
      Object.assign(next, rendered);
      if (clip === next) update();
    });
  }
  if (!clip.buffer) return;
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  const now = audio.currentTime;
  source.buffer = clip.buffer;
  source.loop = true;
  source.loopStart = clip.duration;
  source.loopEnd = clip.duration * 2;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(playbackLevel, now + (playing ? crossfade : .15));
  source.connect(gain).connect(audio.destination);
  source.onended = () => { source.disconnect(); gain.disconnect(); };
  const elapsed = Math.max(0, (sessionNow() - requested.startedAt) / 1000);
  source.start(now, clip.duration + elapsed % clip.duration);
  if (playing) fadeOut(now, crossfade);
  playing = { key: clip.key, startedAt: requested.startedAt, source, gain };
}

export function enableAudio() {
  if (!enable) return;
  if (!audio) {
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Context || !(globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext)) {
      enable.textContent = 'Sound unavailable in this browser';
      enable.disabled = true;
      return;
    }
    audio = new Context();
    audio.addEventListener('statechange', update);
  }
  if (audio.state !== 'running') audio.resume().catch(update);
  update();
}

if (enable) {
  enable.addEventListener('click', enableAudio);
  subscribeTurntablePlayback(update);
  subscribe(state => {
    const track = state.music?.track;
    requested = state.music?.playing && track ? {
      ...track, key: JSON.stringify(track), startedAt: state.music.startedAt,
    } : null;
    update();
  });
}
