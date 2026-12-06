import { generateMusic } from './music.js';
import { sessionNow, subscribe } from './sync.js';

const enable = document.getElementById('enable-music');
const accompaniment = { wave: 'sine', harmonic: 2, mix: .11, attack: .08 };
const crossfade = .36;
let audio;
let requested;
let clip;
let playing;

function renderTrack(track) {
  const { beats, notes, secondsPerBeat, patch } = generateMusic(track);
  const duration = beats * secondsPerBeat;
  const sampleRate = 22050;
  const offline = new OfflineAudioContext(1, Math.ceil(duration * 2 * sampleRate), sampleRate);
  for (let cycle = 0; cycle < 2; cycle++) {
    for (const { beat, pitch, length, level, lead } of notes) {
      const { wave, harmonic, mix, attack } = lead ? patch : accompaniment;
      const start = cycle * duration + beat * secondsPerBeat;
      const end = start + length * secondsPerBeat;
      const envelope = offline.createGain();
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(level, start + attack);
      envelope.gain.exponentialRampToValueAtTime(.0001, end);
      envelope.connect(offline.destination);
      const hz = 440 * 2 ** ((pitch - 69) / 12);
      for (const [frequency, volume, type] of [[hz, 1 - mix, wave], [hz * harmonic, mix, 'sine']]) {
        const osc = offline.createOscillator();
        const voice = offline.createGain();
        osc.frequency.value = frequency;
        osc.type = type;
        voice.gain.value = volume;
        osc.connect(voice).connect(envelope);
        osc.start(start);
        osc.stop(end);
      }
    }
  }
  return offline.startRendering().then(buffer => ({ buffer, duration }));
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
  if (!requested) {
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
  gain.gain.linearRampToValueAtTime(.55, now + (playing ? crossfade : .15));
  source.connect(gain).connect(audio.destination);
  source.onended = () => { source.disconnect(); gain.disconnect(); };
  const elapsed = Math.max(0, (sessionNow() - requested.startedAt) / 1000);
  source.start(now, clip.duration + elapsed % clip.duration);
  if (playing) fadeOut(now, crossfade);
  playing = { key: clip.key, startedAt: requested.startedAt, source, gain };
}

function enableAudio() {
  if (!audio) {
    audio = new AudioContext();
    audio.addEventListener('statechange', update);
  }
  if (audio.state !== 'running') audio.resume().catch(update);
  update();
}

enable.addEventListener('click', enableAudio);
subscribe(state => {
  const track = state.music?.track;
  requested = state.music?.playing && track ? {
    ...track, key: JSON.stringify([track.seed, track.selections.house, track.selections.city, track.selections.tone]), startedAt: state.music.startedAt,
  } : null;
  if (requested && !audio && window.parent === window && navigator.userActivation?.hasBeenActive) enableAudio();
  else update();
});
