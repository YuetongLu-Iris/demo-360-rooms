import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTurntablePlayer } from '../js/turntable.js';

test('a blocked turntable preview can be enabled on the wall, and reset stops it', async () => {
  const enable = Object.assign(new EventTarget(), { hidden: true });
  let attempts = 0;
  const audio = {
    paused: true,
    async play() {
      if (++attempts === 1) throw new DOMException('Gesture required', 'NotAllowedError');
      this.paused = false;
    },
    pause() { this.paused = true; },
  };
  const play = createTurntablePlayer(audio, enable);
  play();
  assert.equal(attempts, 0);
  await assert.rejects(play('/song.mp3'), { name: 'NotAllowedError' });
  assert.equal(audio.src, '/song.mp3');
  assert.equal(enable.hidden, false);
  play('/song.mp3');
  assert.equal(attempts, 1);
  enable.dispatchEvent(new Event('click'));
  await Promise.resolve();
  assert.equal(audio.paused, false);
  assert.equal(enable.hidden, true);
  play();
  assert.equal(audio.paused, true);
});

test('errors from a cleared preview cannot reveal the turntable unlock button', async () => {
  const enable = Object.assign(new EventTarget(), { hidden: true });
  let reject;
  const audio = { paused: true, play: () => new Promise((resolve, fail) => { reject = fail; }) };
  const play = createTurntablePlayer(audio, enable);
  const pending = play('/song.mp3');
  play();
  reject(new DOMException('Gesture required', 'NotAllowedError'));
  await assert.rejects(pending, { name: 'NotAllowedError' });
  assert.equal(enable.hidden, true);
});
