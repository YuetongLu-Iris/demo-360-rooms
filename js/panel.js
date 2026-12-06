import { installControls } from './controls.js';
import { option, prompts, rooms } from './prompts.js';
import { dispatch, subscribe } from './sync.js';
import { createVoice } from './voice.js';

const $ = id => document.getElementById(id);
let state;
let renderedStep = -1;
let listening = false;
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
const turns = { left: { yaw: Math.PI / 4 }, right: { yaw: -Math.PI / 4 }, up: { pitch: 0.13 }, down: { pitch: -0.13 } };
document.querySelectorAll('[data-turn]').forEach(el => el.addEventListener('click', () => dispatch({ type: 'turn', ...turns[el.dataset.turn] })));
$('previous').onclick = () => dispatch({ type: 'step', delta: -1 });
$('next').onclick = () => dispatch({ type: 'step', delta: 1 });
$('build').onclick = () => dispatch({ type: state.phase === 'reveal' ? 'reset' : 'reveal' });
$('reset').onclick = () => {
  if (listening) voice.cancel();
  $('transcript').textContent = voice && !$('voice').disabled ? 'Or just tap a card' : 'Voice unavailable in this browser — use touch';
  $('voice-status').textContent = '';
  dispatch({ type: 'reset' });
};
$('pan').onclick = () => dispatch({ type: 'pan' });
const musicSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
$('music-toggle').onclick = () => dispatch(state.music?.playing ? { type: 'music-stop' } : { type: 'music-play', seed: musicSeed() });
$('music-regenerate').onclick = () => dispatch({ type: 'music-regenerate', seed: musicSeed() });

const unavailable = () => {
  $('voice').disabled = true;
  $('transcript').textContent = 'Voice unavailable in this browser — use touch';
};
const voice = createVoice({
  onStart() { listening = true; $('voice').textContent = 'Stop Listening'; $('transcript').textContent = 'Listening…'; },
  onText(text) { $('transcript').textContent = text; },
  onResult(selections) {
    const labels = Object.entries(selections).map(([key, id]) => option(key, id).label);
    $('voice-status').textContent = labels.length ? `Selected: ${labels.join(' · ')}` : 'No options matched. Try the card name or tap a card.';
    if (labels.length) dispatch({ type: 'select', selections });
  },
  onError(error) {
    if (error === 'aborted') return;
    if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network', 'unavailable'].includes(error)) unavailable();
    else $('voice-status').textContent = 'No speech captured. Try again or tap a card.';
  },
  onEnd() { listening = false; $('voice').textContent = 'Tap to Speak'; },
});
if (voice) $('voice').onclick = () => {
  $('voice-status').textContent = '';
  if (listening) voice.stop();
  else voice.start();
};
else unavailable();

subscribe(next => {
  const previous = state;
  state = next;
  if (!previous || previous.fixedAngle !== state.fixedAngle) updateControls(state);
  if (previous && previous.step === state.step && previous.phase === state.phase
    && previous.room === state.room && previous.autoPan === state.autoPan
    && prompts.every(p => previous.selections[p.key] === state.selections[p.key])) return;
  const p = prompts[state.step];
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
    renderedStep = state.step;
  }
  for (const el of $('options').children) el.setAttribute('aria-pressed', String(el.dataset.id === state.selections[p.key]));
  for (const el of $('room-buttons').children) el.setAttribute('aria-pressed', String(el.dataset.room === state.room));
  $('previous').disabled = state.step === 0 && !revealed;
  $('next').disabled = state.step === prompts.length - 1;
  $('build').textContent = revealed ? 'Generate New' : 'Build My Room';
  $('pan').textContent = `Auto-Pan: ${state.autoPan ? 'On' : 'Off'}`;
  $('pan').setAttribute('aria-pressed', String(state.autoPan));
  $('music-toggle').textContent = state.music?.playing ? 'Stop Music' : 'Start Music';
});
