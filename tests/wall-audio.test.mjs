import assert from 'node:assert/strict';
import { test } from 'node:test';

test('the preview panel opts in explicitly and crossfades looping audio with legacy Web Audio APIs', async t => {
  const sources = [];
  const renders = [];
  const enable = new EventTarget();
  const gain = { value: .55, setValueAtTime() {}, cancelScheduledValues() {}, linearRampToValueAtTime() {} };
  const output = { gain, connect() { return output; } };
  const window = new EventTarget();
  window.parent = {};
  window.location = { search: '?embedded=1' };
  const turntable = Object.assign(new EventTarget(), { dataset: {}, paused: true });
  window.tzAudio = turntable;
  const globals = {
    BroadcastChannel: undefined,
    document: { getElementById: id => id === 'preview-enable-music' ? enable : null },
    navigator: { userActivation: { hasBeenActive: true } },
    window,
    webkitAudioContext: class extends EventTarget {
      state = 'running';
      currentTime = 1;
      createGain() { return output; }
      createBufferSource() {
        const source = {
          connect: () => output,
          start(time) { this.started = time; },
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
    webkitOfflineAudioContext: class {
      createGain() { return { ...output, gain: { ...gain, exponentialRampToValueAtTime() {} } }; }
      createOscillator() { return { frequency: {}, connect: () => output, start() {}, stop() {} }; }
      createDelay() { return { delayTime: {}, connect: () => output }; }
      createBuffer(_channels, length) { return { getChannelData: () => new Float32Array(length) }; }
      createBufferSource() { return { connect() {}, start() {}, stop() {} }; }
      startRendering() { renders.push(buffer => this.oncomplete({ renderedBuffer: buffer })); }
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const { dispatch } = await import('../js/sync.js');
  const { monitorTurntablePlayback } = await import('../js/turntable.js');
  monitorTurntablePlayback(turntable);
  const { enableAudio } = await import('../js/wall-audio.js');
  dispatch({ type: 'music-play', seed: 1 });
  await new Promise(setImmediate);
  assert.equal(sources.length, 0);
  assert.equal(enable.hidden, false);
  dispatch({ type: 'taste', kind: 'song', value: { preview: 'https://example.test/preview.mp3' } });
  dispatch({ type: 'story', patch: { playing: true } });
  assert.equal(enable.hidden, false);
  enableAudio();
  renders.shift()({});
  await new Promise(setImmediate);
  assert.equal(sources.length, 1);
  dispatch({ type: 'select', selections: { city: 'tokyo' } });
  assert.equal(sources[0].stopped, undefined);
  renders.shift()({});
  await new Promise(setImmediate);
  assert.equal(sources.length, 2);
  assert.equal(sources[0].stopped, sources[1].started + .36);
  dispatch({ type: 'music-regenerate', seed: 3 });
  dispatch({ type: 'music-stop' });
  assert.equal(sources[1].stopped, 1.12);
  renders.shift()({});
  await new Promise(setImmediate);
  assert.equal(sources.length, 2);
  dispatch({ type: 'reset' });
  dispatch({ type: 'music-play', seed: 4 });
  renders.shift()({});
  await new Promise(setImmediate);
  dispatch({ type: 'reset', keepWelcomeMusic: true });
  dispatch({ type: 'start' });
  assert.equal(sources.length, 3);
  assert.equal(sources[2].stopped, undefined);
  dispatch({ type: 'story', patch: { playing: true } });
  assert.equal(sources[2].stopped, undefined);
  dispatch({ type: 'story', patch: { playing: false } });
  dispatch({ type: 'taste', kind: 'song', value: { preview: 'https://example.test/preview.mp3' } });
  assert.equal(sources[2].stopped, undefined);
  dispatch({ type: 'story', patch: { playing: true } });
  turntable.dispatchEvent(new Event('play'));
  assert.equal(sources[2].stopped, undefined);
  turntable.paused = false;
  turntable.dispatchEvent(new Event('playing'));
  assert.equal(sources[2].stopped, 1.12);
  dispatch({ type: 'story', patch: { playing: false } });
  turntable.paused = true;
  turntable.dispatchEvent(new Event('pause'));
  assert.equal(sources.length, 4);
  dispatch({ type: 'story', patch: { playing: true } });
  turntable.paused = false;
  turntable.dispatchEvent(new Event('playing'));
  dispatch({ type: 'music-stop' });
  dispatch({ type: 'story', patch: { playing: false } });
  turntable.paused = true;
  turntable.dispatchEvent(new Event('error'));
  assert.equal(sources.length, 4);
});
