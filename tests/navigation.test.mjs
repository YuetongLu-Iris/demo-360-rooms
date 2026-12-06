import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { cinematicYawMode, dreamCameraYaw } from '../js/dreamspace.js';
import { cameraPosition, followPosition, travel, walk } from '../js/navigation.js';
import { houses, roomBounds } from '../js/prompts.js';
import { cameraYaw, initialState, reduce } from '../js/state.js';

test('the themed room keeps left and right turns during questions and the ending', () => {
  const start = reduce(initialState(1000), { type: 'select', selections: { city: 'new_york' } }, 1000);
  const time = 6000;
  const guided = (state, now = 1000) => dreamCameraYaw(state, cameraYaw(state, now), time);
  const drag = reduce(start, { type: 'navigate', yaw: -.5, pitch: 0, forward: 0, strafe: 0, dt: .03 }, 1000);
  const turn = reduce(drag, { type: 'turn', yaw: 1 }, 1000);
  for (const scene of [{ auraQ: { options: [{ id: 'lights' }] } }, { story: { ending: true } }]) {
    const reveal = { ...scene, phase: 'reveal' };
    const neutral = guided({ ...start, ...reveal });
    assert.ok(Math.abs(guided({ ...drag, ...reveal }) - (neutral - .5)) < 1e-12);
    assert.ok(Math.abs(guided({ ...turn, ...reveal }) - (neutral + .5)) < 1e-12);
  }
  assert.equal(guided(drag, 20_000), cameraYaw(drag, 20_000));
});

for (const [phase, action, sway] of [
  ['a question', { type: 'aura', options: [{ id: 'lights', label: 'Turn on the lights' }] }, .1],
  ['the finale', { type: 'story', patch: { ending: true } }, .05],
]) {
  const paris = reduce(initialState(1000), { type: 'custom', key: 'city', text: 'Paris' }, 1000);
  const start = reduce(paris, { type: 'reveal' }, 1000);
  const state = reduce(start, action, 11_000);
  const now = 71_000;
  const time = 8000;

  test(`the standard wall keeps Auto-Pan during ${phase} in an unthemed city`, () => {
    const kyoto = reduce(start, { type: 'custom', key: 'city', text: 'Kyoto' }, 1000);
    const revealed = reduce(kyoto, { type: 'reveal' }, 1000);
    const standard = reduce(revealed, action, 11_000);
    const heading = cameraYaw(standard, now);
    assert.ok(heading > Math.PI);
    assert.equal(heading, cameraYaw(revealed, now));
    const turn = reduce(standard, { type: 'turn', yaw: -.05 }, now);
    assert.equal(turn.yaw, heading - .05);
  });

  test(`Auto-Pan leaves the room framed during ${phase} with no look input`, () => {
    assert.equal(state.autoPan, true);
    assert.ok(cameraYaw(start, now) > Math.PI);
    assert.equal(cameraYaw(state, now), state.yaw);
    assert.notEqual(dreamCameraYaw(state, cameraYaw(state, now), time), state.yaw);
    for (const t of [11_000, 41_000, now]) {
      const yaw = dreamCameraYaw(state, cameraYaw(state, t), t);
      assert.ok(Math.abs(yaw) <= sway, `expected only cinematic sway, got ${yaw}`);
    }
  });

  test(`the first drag during ${phase} starts from the framed heading`, () => {
    const renderedYaw = state => dreamCameraYaw(state, cameraYaw(state, now), time);
    const before = renderedYaw(state);
    for (const [gesture, yaw, pitch] of [['short right drag', -.05, 0], ['vertical drag', 0, .12]]) {
      const after = reduce(state, { type: 'navigate', yaw, pitch, forward: 0, strafe: 0, dt: .03 }, now);
      const yawChange = renderedYaw(after) - before;
      assert.ok(Math.abs(yawChange - yaw) < 1e-12, `${gesture}: expected yaw change ${yaw}, got ${yawChange}`);
      assert.equal(after.yaw, yaw);
      assert.equal(after.pitch, pitch);
    }
  });

  test(`the themed city's 3D fallback follows a short left drag during ${phase}`, () => {
    const wall = readFileSync(new URL('../js/wall.js', import.meta.url), 'utf8');
    const turn = wall.match(/^  const turn = (.+);$/m)?.[1];
    assert.ok(turn, 'expected the wall draw heading');
    const now = 31_000;
    const sessionNow = () => now;
    const document = { body: { classList: { contains: () => false } } };
    const fallbackYaw = current => runInNewContext(turn, { cameraYaw, current, sessionNow, document });
    const yaw = .05;
    const after = reduce(state, { type: 'navigate', yaw, pitch: 0, forward: 0, strafe: 0, dt: .03 }, now);
    assert.equal(fallbackYaw(after) - fallbackYaw(state), yaw);
  });
}

test('Auto-Pan resumes after an Aura answer without baking time spent in the question', () => {
  const paris = reduce(initialState(1000), { type: 'custom', key: 'city', text: 'Paris' }, 1000);
  const start = reduce(paris, { type: 'reveal' }, 1000);
  const question = reduce(start, { type: 'aura', options: [{ id: 'lights', label: 'Turn on the lights' }] }, 2000);
  const now = 71_000;
  const answer = reduce(question, { type: 'aura-pick', id: 'lights' }, now);
  assert.equal(cameraYaw(answer, now), 0);
  assert.ok(cameraYaw(answer, now + 1000) > 0);
});

test('the unmoved themed room sways through story beats and reset clears the pause', () => {
  const paris = reduce(initialState(1000), { type: 'custom', key: 'city', text: 'Paris' }, 1000);
  const dark = reduce(paris, { type: 'story', patch: { lights: false } }, 1000);
  const start = reduce(dark, { type: 'reveal' }, 1000);
  const question = reduce(start, { type: 'aura', options: [{ id: 'lights', label: 'Turn on the lights' }] }, 2000);
  const answered = reduce(question, { type: 'aura-pick', id: 'lights' }, 3000);
  const lit = reduce(answered, { type: 'story', patch: { lights: true } }, 4100);
  const beat = reduce(lit, { type: 'aura', text: 'Your room is ready.' }, 4100);
  const next = reduce(beat, { type: 'aura', options: [{ id: 'art', label: 'Art' }] }, 6700);
  assert.equal(beat.auraQ, null);
  for (const state of [answered, beat, next]) {
    assert.equal(cinematicYawMode(state), 'guided');
    assert.equal(cameraYaw(state, 70_000), state.yaw);
    assert.notEqual(dreamCameraYaw(state, state.yaw, 8000), state.yaw);
  }
  const reset = reduce(beat, { type: 'reset' }, 70_000);
  assert.equal(cinematicYawMode(reset), null);
  assert.equal(cameraYaw(reset, 70_000), 0);
  assert.ok(cameraYaw(reset, 71_000) > 0);
});

test('walking respects outer walls and both partitions in every house', () => {
  for (const [house, { width, depth }] of Object.entries(houses)) {
    const [left, right] = roomBounds(house, 'living');
    assert.equal(travel(house, { x: 0, z: 2 }, 20, 0).x, right - .45);
    assert.equal(travel(house, { x: 0, z: -2 }, -20, 0).x, left + .45);
    assert.equal(travel(house, { x: 0, z: 0 }, 40, 0).x, width / 2 - .45);
    assert.equal(travel(house, { x: 0, z: 0 }, 0, -40).z, -depth / 2 + .45);
    assert.ok(Math.abs(travel(house, { x: right, z: 0 }, 0, 3).z - .9) < 1e-9);
    assert.deepEqual(walk(house, { x: 0, z: 0 }, 0, 0, 1, .05), { x: 0, z: -.19 });
  }
});

test('a display catching up after missed updates finds the doorway rather than crossing a wall', () => {
  const house = 'single_family';
  const [, wall] = roomBounds(house, 'living');
  const target = { x: wall + 1, z: 2.5 };
  let position = { x: wall - 1, z: 2.5 };
  for (let i = 0; i < 100; i++) {
    position = followPosition(house, position, target, .15);
    if (Math.abs(position.x - wall) < .45) assert.ok(Math.abs(position.z) <= .9 + 1e-9);
  }
  assert.ok(Math.hypot(target.x - position.x, target.z - position.z) < .01);
});

test('extreme and nonfinite synced positions stay within bounds without extra collision work', () => {
  const house = 'mansion';
  const { width, depth } = houses[house];
  const xLimit = width / 2 - .45;
  const zLimit = depth / 2 - .45;
  const started = performance.now();
  const origin = { x: 0, z: 0 };
  const extreme = { x: 1e9, z: -1e9 };
  const invalid = { x: NaN, z: Infinity };
  for (const position of [
    travel(house, extreme, -1e9, 1e9),
    travel(house, invalid, NaN, -Infinity),
    followPosition(house, origin, extreme, 1),
    followPosition(house, { x: -Infinity, z: NaN }, invalid, .15),
  ]) {
    assert.ok(Math.abs(position.x) <= xLimit && Math.abs(position.z) <= zLimit, JSON.stringify(position));
  }
  assert.ok(performance.now() - started < 1000, 'collision work must not scale with extreme coordinates');
  assert.deepEqual(cameraPosition({ selections: { house }, position: extreme }, 0), { x: xLimit, z: -zLimit });
  assert.deepEqual(cameraPosition({ selections: { house }, position: invalid }, 0), { x: 0, z: zLimit });
});

test('the camera clears both doorway edges and converges along the partition', () => {
  for (const house of Object.keys(houses)) {
    for (const wall of roomBounds(house, 'living')) {
      for (const side of [-1, 1]) {
        const target = { x: wall + side * .45, z: side * 2.5 };
        let position = { x: wall + side * .41, z: side * .87 };
        for (let i = 0; i < 120; i++) {
          const next = followPosition(house, position, target, .15);
          if (next.x > wall - .45 && next.x < wall + .45) assert.ok(Math.abs(next.z) <= .9 + 1e-9);
          position = next;
        }
        assert.deepEqual(position, target, `${house}, partition ${wall}, side ${side}`);
      }
    }
  }
});

test('navigation carries position and view, holds pan, and preserves fixed-angle turns and room jumps', () => {
  const start = initialState(1000);
  const initial = cameraPosition(start, 0);
  const navigate = { type: 'navigate', yaw: .3, pitch: .2, forward: 1, strafe: 0, dt: .03 };
  const moving = reduce(start, navigate, 1000);
  assert.ok(moving.position.x < initial.x && moving.position.z < initial.z);
  assert.equal(moving.pitch, .2);
  assert.equal(cameraYaw(moving, 4999), .3);
  assert.ok(cameraYaw(moving, 5100) > .3);
  const locked = reduce(moving, { type: 'fixed-angle' }, 1100);
  const walking = reduce(locked, navigate, 1200);
  assert.equal(cameraYaw(walking, 10000), .3);
  assert.equal(walking.pitch, .2);
  const turned = reduce(walking, { type: 'turn', yaw: Math.PI / 4 }, 1200);
  const jumped = reduce(turned, { type: 'room', room: 'bedroom' }, 1300);
  assert.equal(jumped.position, null);
  assert.equal(jumped.room, 'bedroom');
  assert.equal(cameraYaw(jumped, 10000), .3 + Math.PI / 4);
  assert.equal(reduce(walking, { type: 'select', selections: { house: 'condo' } }, 1300).position, null);
  assert.equal(reduce(walking, { type: 'reset' }, 1400).fixedAngle, false);
});
