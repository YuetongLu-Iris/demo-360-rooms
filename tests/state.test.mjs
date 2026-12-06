import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSessionClock, serverClockOffset } from '../js/clock.js';
import { cameraYaw, initialState, reduce } from '../js/state.js';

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
