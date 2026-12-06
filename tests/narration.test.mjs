import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { auraClip, auraLines, createAuraNarrator } from '../js/narration.js';

test('Aura has local audio for every built-in line and uses no clip for a dynamic reply', async () => {
  for (const line of Object.values(auraLines)) {
    const source = new URL(auraClip(line));
    const audio = await readFile(source);
    assert.equal(audio.subarray(0, 3).toString(), 'ID3', line);
    assert.ok(audio.length > 1000, line);
  }
  assert.equal(auraClip('A reply composed during the conversation.'), undefined);
});

function narration() {
  class Utterance { constructor(text) { this.text = text; } }
  const speeches = [], clips = [];
  const samantha = { name: 'Samantha', lang: 'en-US' };
  const synth = {
    voices: [{ name: 'Ava', lang: 'en-US' }, samantha],
    getVoices() { return this.voices; },
    speak(utterance) { speeches.push(utterance); },
    cancel() { this.cancels = (this.cancels || 0) + 1; },
  };
  const audio = {
    play() { clips.push(this.src); return Promise.resolve(); },
    pause() {},
  };
  const narrator = createAuraNarrator(synth, Utterance, audio);
  return { narrator, synth, audio, speeches, clips, samantha };
}

test('built-in and dynamic lines prefer a browser voice without also starting a clip', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { narrator, speeches, clips, samantha } = narration();
  let done = 0;
  for (const text of [auraLines.city, 'A dynamic reply']) {
    narrator.speak(text, () => { done++; });
    const speech = speeches.at(-1);
    assert.equal(speech.text, text);
    assert.equal(speech.voice, samantha);
    speech.onstart();
    t.mock.timers.tick(1600);
    speech.onend();
  }
  assert.equal(done, 2);
  assert.deepEqual(clips, []);
});

test('a line falls back once when voices are unavailable, speech errors or it never starts', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const failure of ['no voices', 'error', 'no start']) {
    const { narrator, synth, audio, speeches, clips } = narration();
    let done = 0;
    if (failure === 'no voices') synth.voices = [];
    narrator.speak(auraLines.lights, () => { done++; });
    if (failure === 'no voices') assert.equal(speeches.length, 0);
    if (failure === 'error') speeches[0].onerror();
    if (failure === 'no start') {
      assert.deepEqual(clips, []);
      t.mock.timers.tick(1600);
    }
    assert.deepEqual(clips, [auraClip(auraLines.lights)], failure);
    audio.onended();
    t.mock.timers.tick(5000);
    assert.equal(done, 1, failure);
    if (failure === 'no voices') {
      synth.voices = [{ name: 'System English', lang: 'en-US' }];
      narrator.speak(auraLines.art, () => {});
      assert.equal(speeches[0].text, auraLines.art);
      narrator.cancel();
    }
  }
});

test('canceling pending speech does not start a stale clip or advance the story', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { narrator, synth, speeches, clips } = narration();
  narrator.speak(auraLines.city, () => assert.fail('Canceled line completed'));
  const oldError = speeches[0].onerror;
  narrator.cancel();
  oldError();
  t.mock.timers.tick(5000);
  assert.equal(synth.cancels, 1);
  assert.deepEqual(clips, []);
});
