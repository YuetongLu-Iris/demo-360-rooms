import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSessionClock, serverClockOffset } from '../js/clock.js';
import { cameraYaw, initialState, reduce } from '../js/state.js';

test('restarting the story clears every previous choice and starts choosing in one update', () => {
  const active = [
    { type: 'dreamCity', value: 'paris' },
    { type: 'custom', key: 'city', text: 'Paris' },
    { type: 'taste', kind: 'song', value: { title: 'Record', preview: 'https://example.test/song.mp3' } },
    { type: 'story', patch: { lights: true, playing: true } },
    { type: 'aura', kind: 'play', text: 'Play it?', options: [{ id: 'play', label: 'Play it' }] },
    { type: 'reveal' },
  ].reduce((state, action) => reduce(state, action, 100), initialState(100));
  assert.deepEqual(reduce(active, { type: 'restart-story' }, 200), { ...initialState(200), phase: 'choose' });
});

test('restoring a question checkpoint preserves earlier choices and discards later answers', () => {
  const home = reduce(initialState(100), { type: 'dreamCity', value: 'tokyo' }, 100);
  const dark = reduce(reduce(home, { type: 'reveal' }), { type: 'story', patch: { lights: false } });
  const checkpoint = reduce(dark, { type: 'aura', text: 'Welcome home' });
  const lit = reduce(checkpoint, { type: 'story', patch: { lights: true } });
  const canvas = reduce(lit, { type: 'taste', kind: 'art', value: { title: 'Test canvas' } });
  assert.deepEqual(reduce(canvas, { type: 'restore-story', checkpoint }), { ...dark, aura: '', auraQ: null });
});

test('LAN clock keeps camera heading and the four-second nudge pause across ±60s skew', () => {
  let time = 100000;
  const clocks = [0, 60000, -60000].map(skew => {
    const clock = createSessionClock(() => time + skew);
    clock.setOffset(serverClockOffset(time + 25, clock.localNow(), clock.localNow() + 50));
    return clock;
  });
  const [panel, wall, plan] = clocks;
  let state = initialState(panel.now());
  time += 1000;
  for (const clock of clocks) assert.equal(cameraYaw(state, clock.now()), .055);

  state = reduce(state, { type: 'turn', yaw: .31 }, wall.now());
  const paused = state.yaw;
  time += 3999;
  for (const clock of clocks) assert.equal(cameraYaw(state, clock.now()), paused);
  time += 1001;
  for (const clock of clocks) assert.ok(Math.abs(cameraYaw(state, clock.now()) - (paused + .055)) < 1e-9);

  state = reduce(state, { type: 'pan' }, plan.now());
  time += 60000;
  for (const clock of clocks) assert.equal(cameraYaw(state, clock.now()), state.yaw);
});
