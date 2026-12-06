import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSessionClock, serverClockOffset } from '../js/clock.js';
import { cameraInputKey, cameraYaw, initialState, reduce } from '../js/state.js';
import { turntablePreview } from '../js/turntable.js';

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

test('Back preserves live camera controls and playback until it removes the selected record', () => {
  const home = { ...initialState(100), phase: 'reveal', dreamCity: 'tokyo', custom: { city: 'Tokyo' }, story: { lights: true } };
  const preview = 'https://example.test/record.mp3';
  const actions = [
    { type: 'taste', kind: 'song', value: { title: 'Record', preview } },
    { type: 'room', room: 'kitchen' },
    { type: 'navigate', yaw: .7, pitch: -.25, strafe: 1, forward: 0, dt: .05 },
    { type: 'pan' },
    { type: 'fixed-angle' },
    { type: 'time', value: 'day' },
  ];
  const selected = reduce(home, actions[0], 100);
  const played = reduce(selected, { type: 'story', patch: { playing: true } }, 100);
  const atStar = actions.slice(1).reduce((state, action) => reduce(state, action, 200), played);
  const paused = reduce(atStar, { type: 'story', patch: { playing: false, star: true } }, 200);
  const later = 5000;
  const backWhilePaused = reduce(paused, { type: 'restore-story', checkpoint: structuredClone(played) }, later);
  assert.equal(cameraInputKey(backWhilePaused), cameraInputKey(paused));
  assert.equal(backWhilePaused.timeOfDay, 'day');
  assert.deepEqual(backWhilePaused.story, { lights: true, playing: false });
  assert.equal(turntablePreview(backWhilePaused), undefined);

  const backWhilePlaying = reduce(atStar, { type: 'restore-story', checkpoint: selected }, later);
  assert.equal(backWhilePlaying.story.playing, true);
  assert.equal(turntablePreview(backWhilePlaying), preview);
  const beforeSong = reduce(backWhilePlaying, { type: 'restore-story', checkpoint: home }, later);
  assert.equal(cameraInputKey(beforeSong), cameraInputKey(atStar));
  assert.equal(beforeSong.tastes?.song, undefined);
  assert.equal(beforeSong.story.playing, undefined);
  assert.equal(turntablePreview(beforeSong), undefined);
});

test('Back to city selection does not carry themed room time into Auto-Pan', () => {
  const apply = (state, now, actions) => actions.reduce((s, action) => reduce(s, action, now), state);
  const cityQuestion = reduce(initialState(0), { type: 'restart-story' }, 0);
  const tokyo = apply(cityQuestion, 0, [
    { type: 'dreamCity', value: 'tokyo' },
    { type: 'select', selections: { city: 'tokyo', house: 'condo', tone: 'warm_oak' } },
    { type: 'story', patch: { lights: false } },
    { type: 'reveal' },
    { type: 'aura', kind: 'lights', options: [{ id: 'lights', label: 'Turn on the lights' }] },
    { type: 'turn', yaw: .25 },
  ]);
  const backTime = 60000;
  assert.equal(cameraYaw(tokyo, backTime), .25);
  const back = reduce(tokyo, { type: 'restore-story', checkpoint: cityQuestion }, backTime);
  const kyotoTime = backTime + 1000;
  const kyoto = apply(back, kyotoTime, [
    { type: 'dreamCity', value: null },
    { type: 'custom', key: 'city', text: 'Kyoto' },
    { type: 'select', selections: { house: 'condo', tone: 'warm_oak' } },
    { type: 'story', patch: { lights: false } },
    { type: 'reveal' },
  ]);
  assert.equal(cameraYaw(back, backTime), .25);
  assert.ok(Math.abs(cameraYaw(kyoto, kyotoTime) - .305) < 1e-9);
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
