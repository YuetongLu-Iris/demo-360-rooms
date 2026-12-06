import assert from 'node:assert/strict';
import { test } from 'node:test';

test('the wall stops and replaces looping audio without cancelAndHoldAtTime', async t => {
  const sources = [];
  const enable = new EventTarget();
  const gain = { value: .55, setValueAtTime() {}, cancelScheduledValues() {}, linearRampToValueAtTime() {} };
  const output = { gain, connect() { return output; } };
  const window = new EventTarget();
  window.parent = {};
  window.location = { search: '?embedded=1' };
  const globals = {
    BroadcastChannel: undefined,
    document: { getElementById: () => enable },
    window,
    AudioContext: class extends EventTarget {
      state = 'running';
      currentTime = 1;
      createGain() { return output; }
      createBufferSource() {
        const source = {
          connect: () => output,
          start() { this.started = true; },
          stop(time) {
            assert.ok(this.started);
            assert.equal(this.stopped, undefined);
            this.stopped = time;
          },
        };
        sources.push(source);
        return source;
      }
    },
    OfflineAudioContext: class {
      createGain() { return { ...output, gain: { ...gain, exponentialRampToValueAtTime() {} } }; }
      createOscillator() { return { frequency: {}, connect: () => output, start() {}, stop() {} }; }
      async startRendering() { return {}; }
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const { dispatch } = await import('../js/sync.js');
  await import('../js/wall-audio.js');
  dispatch({ type: 'music-play', seed: 1 });
  enable.dispatchEvent(new Event('click'));
  await new Promise(setImmediate);
  assert.equal(sources.length, 1);
  dispatch({ type: 'music-regenerate', seed: 2 });
  await new Promise(setImmediate);
  assert.equal(sources.length, 2);
  assert.equal(sources[0].stopped, 1.12);
  dispatch({ type: 'music-stop' });
  assert.equal(sources[1].stopped, 1.12);
});
