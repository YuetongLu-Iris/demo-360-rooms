import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auraLines, createAuraNarrator } from '../js/narration.js';

function narration() {
  class Utterance { constructor(text) { this.text = text; } }
  const speeches = [];
  class Synthesis extends EventTarget {
    voices = [];
    cancels = 0;
    getVoices() { return this.voices; }
    speak(utterance) { speeches.push(utterance); }
    cancel() { this.cancels++; }
  }
  const synth = new Synthesis();
  return { narrator: createAuraNarrator(synth, Utterance), synth, speeches };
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

test('canceling pending speech does not advance the story', () => {
  const { narrator, synth, speeches } = narration();
  narrator.speak(auraLines.city, () => assert.fail('Canceled line completed'));
  const oldError = speeches[0].onerror;
  narrator.cancel();
  oldError();
  assert.equal(synth.cancels, 1);
});
