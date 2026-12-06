import assert from 'node:assert/strict';
import { test } from 'node:test';

test('floor plan drops old camera input immediately and expires live poses without another message', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  t.mock.method(performance, 'now', () => Date.now());
  const frames = [];
  const stored = new Map();
  let lastPose;
  let channel;
  let cone;
  let dot;
  const context = new Proxy({
    arc(x, y, _radius, from, to) {
      if (from !== 0) cone = (from + to) / 2;
      else dot = [x, y];
    },
  }, { get: (target, key) => target[key] ?? (() => {}) });
  const globals = {
    BroadcastChannel: class extends EventTarget {
      constructor() { super(); channel = this; }
      postMessage(message) { if (message.kind === 'camera') lastPose = message; }
    },
    document: { getElementById: id => id === 'plan' ? { clientWidth: 600, clientHeight: 400, getContext: () => context } : {} },
    localStorage: { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) },
    requestAnimationFrame: callback => frames.push(callback),
    ResizeObserver: class { observe() {} },
    window: new EventTarget(),
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const { dispatch, publishCamera } = await import('../js/sync.js');
  await import('../js/plan.js');
  const flush = () => frames.splice(0).forEach(frame => frame());
  const receive = message => channel.dispatchEvent(new MessageEvent('message', { data: message }));
  const drawPose = yaw => {
    flush();
    assert.ok(Math.abs(cone - (-yaw - Math.PI / 2)) < 1e-9, `cone should reflect yaw ${yaw}, got ${-cone - Math.PI / 2}`);
  };
  const sendPose = yaw => {
    publishCamera({ house: 'condo', room: 'living', x: 1, z: 2, yaw });
    receive(lastPose);
  };

  dispatch({ type: 'select', selections: { house: 'condo' } }); dispatch({ type: 'dreamCity', value: 'paris' }); // the one room is the condo; the marker appears once a city is chosen
  drawPose(0);
  sendPose(1);
  drawPose(1);
  dispatch({ type: 'step', delta: 1 });
  drawPose(1);
  const oldPose = lastPose;
  dispatch({ type: 'turn', yaw: .31 });
  drawPose(.31);
  dispatch({ type: 'turn', yaw: -.62 });
  receive(oldPose);
  drawPose(-.31);
  sendPose(.52);
  drawPose(.52);
  t.mock.timers.tick(1000);
  drawPose(-.31);
  dispatch({ type: 'turn', yaw: .31 });
  drawPose(0);
  const before = dot;
  dispatch({ type: 'navigate', strafe: 0, forward: 1, dt: .06, yaw: .4, pitch: .2 });
  drawPose(.4);
  assert.ok(dot[0] < before[0] && dot[1] < before[1], 'without a wall, shared state positions the plan dot');
  sendPose(-1);
  drawPose(.4);
});
