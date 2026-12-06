import { installControls } from './controls.js';
import { CUSTOM_LIMIT, interpretCustomPreferences, promptTags, samePreferences, sanitizePreference, savedCustomPreferences } from './custom.js';
import { recommendMusic } from './music-director.js';
import { option, prompts, rooms } from './prompts.js';
import { playingTurntablePreview } from './state.js';
import { dispatch, subscribe } from './sync.js';
import { createVoice } from './voice.js';
import { enableAudio } from './wall-audio.js';

const $ = id => document.getElementById(id);
let state;
let renderedStep = -1;
let renderedPreference;
let clearKey;
let listening = false;
let voiceKey;
const input = $('custom-input');
const placeholders = {
  house: 'Describe anything: a work studio in Kyoto, 5 beds, a dog and a piano…',
  city: 'Describe anything: a villa near the ocean, a garden and a cat…',
  tone: 'Describe anything: soft lavender and birch, a fireplace and a library…',
};
input.maxLength = CUSTOM_LIMIT * 2;
function applyCustom(key, text, selections) {
  dispatch({ type: 'custom', key: 'note', scope: key, text: sanitizePreference(text), selections });
}
$('custom-form').onsubmit = event => {
  event.preventDefault();
  const text = sanitizePreference(input.value);
  if (!text) return;
  input.value = text;
  applyCustom(prompts[state.step].key, text);
};
$('clear-custom').onclick = () => {
  input.value = '';
  dispatch({ type: 'clear-custom', key: clearKey });
  input.focus();
};
function button(text) {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = text;
  return el;
}
function card(o, key) {
  const el = button('');
  el.className = 'choice';
  el.dataset.id = o.id;
  const mark = document.createElement('span');
  mark.className = 'choice-mark';
  mark.setAttribute('aria-hidden', 'true');
  if (o.colors) {
    mark.classList.add('swatches');
    for (const color of o.colors.slice(0, 4)) {
      const swatch = document.createElement('i');
      swatch.style.background = color;
      mark.append(swatch);
    }
  } else {
    mark.textContent = o.mark;
  }
  const label = document.createElement('strong');
  label.textContent = o.label;
  const note = document.createElement('span');
  note.className = 'choice-note';
  note.textContent = o.note;
  el.append(mark, label, note);
  el.addEventListener('click', () => dispatch({ type: 'select', selections: { [key]: o.id } }));
  return el;
}
const stages = [...prompts.map((_, i) => `${i + 1}/${prompts.length}`), 'Reveal'].map(label => {
  const el = document.createElement('span');
  el.textContent = label;
  $('progress').append(el);
  return el;
});
for (const [id, label] of Object.entries(rooms)) {
  const el = button(label);
  el.className = 'quiet';
  el.dataset.room = id;
  el.addEventListener('click', () => dispatch({ type: 'room', room: id }));
  $('room-buttons').append(el);
}
const updateControls = installControls(dispatch, () => state);
document.getElementById('studio-jump').onclick = () => dispatch({ type: 'room', room: 'bedroom' });
const turns = { left: { yaw: Math.PI / 4 }, right: { yaw: -Math.PI / 4 }, up: { pitch: 0.13 }, down: { pitch: -0.13 } };
document.querySelectorAll('[data-turn]').forEach(el => el.addEventListener('click', () => dispatch({ type: 'turn', ...turns[el.dataset.turn] })));
$('previous').onclick = () => dispatch({ type: 'step', delta: -1 });
$('next').onclick = () => dispatch({ type: 'step', delta: 1 });
$('build').onclick = () => {
  if (state.phase === 'reveal') $('reset').click();
  else dispatch({ type: 'reveal' });
};
$('reset').onclick = () => {
  if (listening) voice.cancel();
  input.value = '';
  $('transcript').textContent = voice && !$('voice').disabled ? 'Make it your own' : 'Voice unavailable — type or tap a card';
  $('voice-status').textContent = '';
  dispatch({ type: 'reset' });
};
$('pan').onclick = () => dispatch({ type: 'pan' });
const musicSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
$('music-toggle').onclick = () => {
  if (state.music?.playing) dispatch({ type: 'music-stop' });
  else {
    enableAudio();
    dispatch({ type: 'music-play', seed: musicSeed() });
  }
};
$('music-regenerate').onclick = () => dispatch({ type: 'music-regenerate', seed: musicSeed() });

const unavailable = () => {
  $('voice').disabled = true;
  $('transcript').textContent = 'Voice unavailable — type or tap a card';
};
const voice = createVoice({
  onStart() { listening = true; $('voice').textContent = 'Stop Listening'; $('transcript').textContent = 'Listening…'; },
  onText(text) { $('transcript').textContent = text; },
  onResult(text, { selections, useCustom }) {
    if (useCustom) {
      applyCustom(voiceKey, text, selections);
      $('voice-status').textContent = 'Custom preference applied';
      return;
    }
    const labels = Object.entries(selections).map(([key, id]) => option(key, id).label);
    $('voice-status').textContent = $('transcript').textContent = `Selected: ${labels.join(' · ')}`;
    dispatch({ type: 'select', selections });
  },
  onError(error) {
    if (error === 'aborted') return;
    if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network', 'unavailable'].includes(error)) unavailable();
    else $('transcript').textContent = 'No speech captured. Try again, type, or tap a card.';
  },
  onEnd() { listening = false; $('voice').textContent = 'Tap to Speak'; },
});
if (voice) $('voice').onclick = () => {
  $('voice-status').textContent = '';
  if (listening) voice.stop();
  else {
    voiceKey = prompts[state.step].key;
    voice.start();
  }
};
else unavailable();

subscribe(next => {
  const previous = state;
  state = next;
  if (!previous || previous.music?.playing !== state.music?.playing) {
    $('music-toggle').textContent = state.music?.playing ? 'Stop Music' : 'Start Music';
  }
  const turntablePlaying = Boolean(playingTurntablePreview(state));
  if (!previous || previous.music?.track !== state.music?.track || previous.music?.playing !== state.music?.playing
    || Boolean(playingTurntablePreview(previous)) !== turntablePlaying) {
    const track = state.music?.track;
    const direction = track && (track.direction ?? recommendMusic(track.selections));
    const label = !state.music?.playing ? 'Ready to play' : turntablePlaying ? 'Paused for the turntable' : 'Now playing';
    const status = direction ? `${label}: ${direction.name} — ${direction.reason}` : '';
    if ($('music-status').textContent !== status) $('music-status').textContent = status;
  }
  if (!previous || previous.fixedAngle !== state.fixedAngle) updateControls(state);
  if (previous && previous.step === state.step && previous.phase === state.phase
    && previous.room === state.room && previous.autoPan === state.autoPan
    && previous.musicPrompt === state.musicPrompt && samePreferences(previous, state)) return;
  const p = prompts[state.step];
  const { custom: preferences, noteFields, noteScope } = savedCustomPreferences(state);
  clearKey = state.musicPrompt ? 'music' : preferences.note && (!preferences[p.key] || noteFields.includes(p.key)) ? 'note' : p.key;
  const custom = sanitizePreference(state.musicPrompt ?? preferences[clearKey]);
  const { spec } = interpretCustomPreferences(state);
  const revealed = state.phase === 'reveal';
  const active = revealed ? prompts.length : state.step;
  stages.forEach((el, i) => {
    el.classList.toggle('current', i === active);
    el.classList.toggle('complete', i < active);
    if (i === active) el.setAttribute('aria-current', 'step');
    else el.removeAttribute('aria-current');
  });
  $('question').textContent = revealed ? 'This is your Dream Home.' : p.title;
  $('intro').textContent = revealed ? 'Look up at the wall to see the home you made.' : p.intro;
  if (renderedStep !== state.step) {
    $('options').replaceChildren(...p.options.map(o => card(o, p.key)));
    input.placeholder = placeholders[p.key];
    renderedStep = state.step;
  }
  const editable = state.musicPrompt ?? (p.key === noteScope ? preferences.note : noteFields.includes(p.key) ? '' : preferences[p.key]);
  if (renderedPreference !== editable || previous?.step !== state.step) input.value = editable;
  renderedPreference = editable;
  $('custom-chip').hidden = !custom;
  $('custom-value').textContent = custom;
  $('custom-value').title = custom;
  $('custom-tags').replaceChildren(...promptTags(spec).map(tag => {
    const chip = document.createElement('span');
    chip.textContent = chip.title = tag;
    return chip;
  }));
  const studio = spec.rooms.some(r => r.id === 'studio');
  $('studio-jump').hidden = !studio;
  $('studio-jump').setAttribute('aria-pressed', String(state.room === 'bedroom'));
  for (const el of $('options').children) el.setAttribute('aria-pressed', String(!preferences[p.key] && el.dataset.id === state.selections[p.key]));
  for (const el of $('room-buttons').children) {
    el.hidden = el.dataset.room === 'bedroom' && studio;
    el.setAttribute('aria-pressed', String(el.dataset.room === state.room));
  }
  $('previous').disabled = state.step === 0 && !revealed;
  $('next').disabled = state.step === prompts.length - 1;
  $('build').textContent = revealed ? 'Generate New' : 'Build My Room';
  $('pan').textContent = `Auto-Pan: ${state.autoPan ? 'On' : 'Off'}`;
  $('pan').setAttribute('aria-pressed', String(state.autoPan));
});
