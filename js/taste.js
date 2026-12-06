import { assetURL, manifest } from './assets.js';
import { interpretCustomPreferences, promptTags, samePreferences } from './custom.js';
import { prompts } from './prompts.js';
import { subscribe } from './sync.js';

const $ = id => document.getElementById(id);
let revision = 0;
let previous;
subscribe(async state => {
  if (previous && previous.phase === state.phase && previous.step === state.step
    && samePreferences(previous, state)) return;
  previous = state;
  const current = ++revision;
  const p = prompts[state.step];
  const revealed = state.phase === 'reveal';
  const design = interpretCustomPreferences(state);
  const { tone, note, spec } = design;
  const selection = design[p.key];
  $('board-stage').textContent = revealed ? 'Your Taste Board · Reveal' : `Your Taste Board · ${state.step + 1}/${prompts.length}`;
  $('board-question').textContent = revealed ? 'Your Dream Home' : p.title;
  $('reference-caption').textContent = note || selection.note;
  document.body.style.setProperty('--reference-light', tone.colors[0]);
  document.body.style.setProperty('--reference-accent', tone.colors[2]);
  $('board-options').replaceChildren(...prompts.map(({ key }) => {
    const o = design[key];
    const item = document.createElement('section');
    item.className = 'board-option';
    const title = document.createElement('strong');
    title.textContent = o.label;
    const detail = document.createElement('span');
    detail.textContent = key === 'house' && note ? promptTags(spec).join(' · ') || o.note : o.note;
    item.append(title, detail);
    if (o.colors) {
      const swatches = document.createElement('div');
      swatches.className = 'swatches';
      for (const color of o.colors) {
        const dot = document.createElement('i');
        dot.style.background = color;
        swatches.append(dot);
      }
      item.append(swatches);
    }
    return item;
  }));
  const refs = (await manifest).refs;
  if (current !== revision) return;
  const path = selection.custom || note ? null : refs?.[p.key]?.[selection.id] ?? (revealed ? refs?.house?.[design.house.id] : null);
  const image = $('reference');
  const fallback = $('reference-fallback');
  image.hidden = true;
  fallback.hidden = false;
  image.onload = () => { image.hidden = false; fallback.hidden = true; };
  image.onerror = () => { image.hidden = true; fallback.hidden = false; };
  if (path) {
    const url = assetURL(path);
    image.alt = `Reference image for ${selection.label}`;
    if (image.src === url && image.complete && image.naturalWidth) image.onload();
    else image.src = url;
  } else image.removeAttribute('src');
});
