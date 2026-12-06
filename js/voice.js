import { prompts } from './prompts.js';

const filler = new Set('a an and at be can for home house i in is it like live me my of on or please prefer room the to want with would'.split(' '));
const words = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(/ +/);
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (const [i, char] of Array.from(a).entries()) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j++) next.push(Math.min(next[j] + 1, row[j + 1] + 1, row[j] + (char === b[j] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}
export function interpretTranscript(transcript) {
  const spoken = words(transcript);
  const selections = {};
  const matched = new Set();
  for (const p of prompts) {
    let score = 0;
    const hits = [];
    for (const o of p.options) for (const alias of [...o.aliases, o.label]) {
      const tokens = words(alias);
      for (let i = 0; i <= spoken.length - tokens.length; i++) {
        const heard = spoken.slice(i, i + tokens.length).join(' ');
        const expected = tokens.join(' ');
        const rank = heard === expected ? 100 + expected.length : expected.length > 5 && distance(heard, expected) === 1 ? expected.length : 0;
        if (rank) hits.push({ id: o.id, start: i, length: tokens.length });
        if (rank > score) {
          score = rank;
          selections[p.key] = o.id;
        }
      }
    }
    for (const { id, start, length } of hits) {
      if (id === selections[p.key]) for (let i = start; i < start + length; i++) matched.add(i);
    }
  }
  return { selections, useCustom: !matched.size || spoken.some((word, i) => word && !matched.has(i) && !filler.has(word)) };
}
export function matchTranscript(transcript) {
  return interpretTranscript(transcript).selections;
}
export function createVoice({ onStart, onText, onResult, onError, onEnd }) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) return null;
  try {
    const recognition = new Recognition();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.addEventListener('start', onStart);
    recognition.addEventListener('end', onEnd);
    recognition.addEventListener('error', event => onError(event.error));
    recognition.addEventListener('result', event => {
      const results = Array.from(event.results);
      onText(results.map(result => result[0].transcript).join(' '));
      const final = results.slice(event.resultIndex).filter(result => result.isFinal).map(result => result[0].transcript).join(' ');
      if (final) onResult(final, interpretTranscript(final));
    });
    return {
      start() { try { recognition.start(); } catch { onError('unavailable'); onEnd(); } },
      stop() { recognition.stop(); },
      cancel() { recognition.abort(); },
    };
  } catch {
    return null;
  }
}
