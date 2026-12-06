import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { auraLines } from '../js/narration.js';

const source = await readFile(new URL('../js/tastes.js', import.meta.url), 'utf8');
const speech = source.split('/* ----- speech out ----- */')[1].split('/* ----- mic level ----- */')[0];

function narration() {
  class Utterance { constructor(text) { this.text = text; } }
  const speeches = [], pending = [];
  class Synthesis extends EventTarget {
    voices = [];
    cancels = 0;
    getVoices() { return this.voices; }
    speak(utterance) { speeches.push(utterance); }
    cancel() { this.cancels++; }
  }
  const synth = new Synthesis();
  const narrator = runInNewContext(`${speech}
    ({ speak, cancel: () => { session += 1; synth.cancel(); } })`, {
    synth,
    SpeechSynthesisUtterance: Utterance,
    orb: { classList: { add() {}, remove() {} } },
    setTimeout: (fn, ms) => pending.push({ fn, ms }),
  });
  return { narrator, synth, speeches, pending };
}

test('Aura keeps the original voice priority, language, and rate when voices load', () => {
  const { narrator, synth, speeches } = narration();
  let done = 0;
  const voices = ['System English', 'Google US English', 'Ava', 'Samantha'].map(name => ({ name, lang: 'en-US' }));
  for (let n = voices.length; n >= 0; n--) {
    synth.voices = voices.slice(0, n);
    synth.dispatchEvent(new Event('voiceschanged'));
    const text = n > 0 ? auraLines.city : 'A dynamic reply';
    narrator.speak(text, () => { done++; });
    assert.equal(synth.cancels, voices.length - n + 1, 'cancel before every utterance, including the first');
    const speech = speeches.at(-1);
    assert.equal(speech.text, text);
    assert.equal(speech.voice, voices[n - 1]);
    assert.equal(speech.lang, 'en-US');
    assert.equal(speech.rate, .95);
    speech.onend();
  }
  assert.equal(done, 5);
});

test('a speech error completes the line without reattempting speech', () => {
  const { narrator, speeches } = narration();
  let done = 0;
  narrator.speak(auraLines.lights, () => { done++; });
  speeches[0].onerror();
  assert.equal(done, 1);
  assert.equal(speeches.length, 1);
});

test('the story timeout advances once without canceling speech', () => {
  const { narrator, synth, speeches, pending } = narration();
  let done = 0;
  narrator.speak(auraLines.lights, () => { done++; });
  assert.equal(pending[0].ms, 4000);
  pending[0].fn();
  speeches[0].onend();
  assert.equal(done, 1);
  assert.equal(synth.cancels, 1);
});

test('canceling pending speech does not advance the story', () => {
  const { narrator, synth, speeches } = narration();
  narrator.speak(auraLines.city, () => assert.fail('Canceled line completed'));
  const oldError = speeches[0].onerror;
  narrator.cancel();
  oldError();
  assert.equal(synth.cancels, 2);
});
