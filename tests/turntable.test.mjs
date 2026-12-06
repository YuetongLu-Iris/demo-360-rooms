import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTurntablePlayer } from '../js/turntable.js';

test('a blocked turntable preview retries on interaction, and reset stops it', async () => {
  const interactions = new EventTarget();
  let attempts = 0;
  const audio = {
    paused: true,
    async play() {
      if (++attempts === 1) throw new DOMException('Gesture required', 'NotAllowedError');
      this.paused = false;
    },
    pause() { this.paused = true; },
  };
  const play = createTurntablePlayer(audio, interactions);
  play();
  assert.equal(attempts, 0);
  await play('/song.mp3');
  assert.equal(audio.src, '/song.mp3');
  play('/song.mp3');
  assert.equal(attempts, 1);
  interactions.dispatchEvent(new Event('click'));
  await Promise.resolve();
  assert.equal(audio.paused, false);
  interactions.dispatchEvent(new Event('keydown'));
  assert.equal(attempts, 2);
  play();
  assert.equal(audio.paused, true);
});

test('errors from a cleared preview cannot schedule a playback retry', async () => {
  const interactions = new EventTarget();
  let reject;
  let attempts = 0;
  const audio = { paused: true, play: () => new Promise((resolve, fail) => { ++attempts; reject = fail; }) };
  const play = createTurntablePlayer(audio, interactions);
  const pending = play('/song.mp3');
  play();
  reject(new DOMException('Gesture required', 'NotAllowedError'));
  await pending;
  interactions.dispatchEvent(new Event('click'));
  assert.equal(attempts, 1);
});

test('a new selected song attempts autoplay without another interaction', async () => {
  const attempts = [];
  const audio = {
    async play() {
      attempts.push(this.src);
      if (attempts.length === 1) throw new DOMException('Gesture required', 'NotAllowedError');
    },
  };
  const play = createTurntablePlayer(audio, new EventTarget());
  await play('/first.mp3');
  await play('/second.mp3');
  assert.deepEqual(attempts, ['/first.mp3', '/second.mp3']);
});
