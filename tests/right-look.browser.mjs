import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const host = process.env.DREAM_HOME_STATIC_URL ?? 'http://127.0.0.1:8765/';
const debuggerURL = process.env.CHROME_DEBUG_URL ?? 'http://127.0.0.1:9223/';
assert.equal((await fetch(new URL('./api/state', host))).status, 404);
const { webSocketDebuggerUrl } = await (await fetch(new URL('./json/version', debuggerURL))).json();
const socket = new WebSocket(webSocketDebuggerUrl);
await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
const requests = new Map();
let id = 0;
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data);
  if (!message.id) return;
  const { resolve, reject } = requests.get(message.id);
  requests.delete(message.id);
  if (message.error) reject(Error(message.error.message));
  else resolve(message.result);
});
function send(method, params = {}, sessionId) {
  return new Promise((resolve, reject) => {
    requests.set(++id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

async function eventually(check, failure) {
  const end = Date.now() + 15000;
  let sample;
  while (Date.now() < end) {
    sample = await check();
    if (sample?.ok) return sample;
    await delay(50);
  }
  throw Error(failure + ': ' + JSON.stringify(sample));
}
const contexts = [];
async function context() {
  const { browserContextId } = await send('Target.createBrowserContext');
  contexts.push(browserContextId);
  return browserContextId;
}
async function page(browserContextId, path, room, mqtt) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params) => send(method, params, sessionId);
  await call('Emulation.setDeviceMetricsOverride', { width: 1200, height: 770, deviceScaleFactor: 1, mobile: false });
  await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  if (!mqtt) await call('Page.addScriptToEvaluateOnNewDocument', { source: 'globalThis.WebSocket = undefined;' });
  const url = new URL(path, host);
  url.searchParams.set('room', room);
  await call('Page.navigate', { url: url.href });
  const evalJS = async (expression, iframe) => {
    if (iframe) expression = `document.querySelector('${iframe}')?.contentWindow.eval(${JSON.stringify(expression)})`;
    const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  return { call, evalJS };
}

async function exercise(mode) {
  const turntable = mode === 'Turntable';
  const preview = mode === 'Venue Preview' || turntable;
  const mqtt = mode === 'MQTT';
  const room = 'look-test-' + crypto.randomUUID();
  const panelContext = await context();
  const panel = await page(panelContext, preview ? './' : './panel.html', room, mqtt);
  const wall = preview ? panel : await page(mqtt ? await context() : panelContext, './wall.html', room, mqtt);
  const panelFrame = preview ? '.preview-panel' : undefined;
  const wallFrame = preview ? '.preview-wall' : undefined;
  try {
    await eventually(() => panel.evalJS("({ ok: Boolean(document.getElementById('build')?.onclick) })", panelFrame), 'panel not ready');
    await eventually(() => wall.evalJS("({ ok: !!window.dreamRoom && document.body.classList.contains('tz-frame-on') })", wallFrame), 'wall question frame not ready');
    await wall.evalJS("(async () => (await import('./js/sync.js')).subscribe(state => window.lookTestState = state))()", wallFrame);
    await panel.evalJS(`(async () => {
      const { dispatch, subscribe } = await import('./js/sync.js');
      subscribe(state => window.lookTestState = state);
      window.lookTestDispatch = dispatch;
    })()`, panelFrame);
    await wall.call('Page.bringToFront');
    for (const [action, applied] of [
      [{ type: 'custom', key: 'city', text: 'Paris' }, "lookTestState.custom.city === 'Paris'"],
      [{ type: 'reveal' }, "lookTestState.phase === 'reveal'"],
      [{ type: 'aura', text: 'Shall we turn on the lights?', options: [{ id: 'lights', label: 'Turn on the lights' }] }, "lookTestState.auraQ?.options.length === 1"],
    ]) {
      await panel.evalJS(`lookTestDispatch(${JSON.stringify(action)})`, panelFrame);
      await eventually(() => wall.evalJS(`({ ok: ${applied} })`, wallFrame), `wall did not receive ${action.type}`);
    }
    await panel.evalJS("lookTestDispatch({ type: 'turn', yaw: -lookTestState.yaw })", panelFrame);
    await eventually(() => wall.evalJS('({ ok: Math.abs(lookTestState.yaw) < .01 })', wallFrame), 'wall did not receive centered heading');
    await eventually(() => wall.evalJS(`(() => {
      const { phase, custom, auraQ, autoPan } = lookTestState;
      const shown = document.querySelector('.dr-canvas.on') !== null;
      return { ok: autoPan && phase === 'reveal' && auraQ?.options.length && !auraQ.chosen && shown, shown, phase, city: custom.city, auraQ, autoPan };
    })()`, wallFrame), 'guided room not visible');

    const sample = '({ yaw: dreamRoom.camera.rotation.y, pitch: dreamRoom.camera.rotation.x, target: dreamRoom.want.yaw, state: lookTestState.yaw, asking: lookTestState.auraQ?.options.length > 0 && !lookTestState.auraQ.chosen })';
    if (turntable) {
      const apply = async (action, condition) => {
        await panel.evalJS(`lookTestDispatch(${JSON.stringify(action)})`, panelFrame);
        await eventually(() => wall.evalJS(`({ ok: ${condition} })`, wallFrame), 'wall did not receive turntable state');
      };
      const settled = () => eventually(async () => {
        const { yaw, target } = await wall.evalJS(sample, wallFrame);
        return { ok: Math.abs(yaw - target) < .08, yaw, target };
      }, 'camera did not return to the shared Look heading');
      await apply({ type: 'aura', text: '' }, '!lookTestState.auraQ');
      await apply({ type: 'fixed-angle' }, 'lookTestState.fixedAngle');
      await apply({ type: 'turn', yaw: -1 }, 'lookTestState.yaw < -.9');
      await settled();
      await apply({ type: 'taste', kind: 'song', value: { title: 'Test record', preview: 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==' } }, "lookTestState.tastes?.song?.title === 'Test record'");
      await eventually(async () => {
        const { yaw, target } = await wall.evalJS(sample, wallFrame);
        return { ok: Math.abs(yaw - target) > .2, yaw, target };
      }, 'camera did not aim when the new song arrived');
      await settled();
      await apply({ type: 'story', patch: { playing: true } }, 'lookTestState.story?.playing');
      await eventually(async () => {
        const { yaw, target } = await wall.evalJS(sample, wallFrame);
        return { ok: Math.abs(yaw - target) > .2, yaw, target };
      }, 'camera did not aim when Play it placed the record');
      await settled();
      await panel.evalJS("document.querySelector('.tz-song-toggle').click()", panelFrame);
      await eventually(() => wall.evalJS('({ ok: lookTestState.story?.playing === false })', wallFrame), 'Stop song did not reach the wall');
      await wall.evalJS('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))', wallFrame);
      await panel.evalJS("document.querySelector('.tz-song-toggle').click()", panelFrame);
      await eventually(() => wall.evalJS('({ ok: lookTestState.story?.playing === true })', wallFrame), 'Start song did not reach the wall');
      const heading = await wall.evalJS('dreamRoom.want.yaw', wallFrame);
      await panel.evalJS("lookTestDispatch({ type: 'turn', yaw: -.45 })", panelFrame);
      const after = await wall.evalJS(`(async () => {
        const start = performance.now();
        do {
          await new Promise(resolve => requestAnimationFrame(resolve));
          const { yaw, target } = ${sample};
          if (target < ${heading - .35} && yaw < ${heading - .10}) return { yaw, target, ms: performance.now() - start };
        } while (performance.now() - start < 2500);
        return { yaw: dreamRoom.camera.rotation.y, target: dreamRoom.want.yaw };
      })()`, wallFrame);
      assert.ok(after.ms < 2500, 'Start song interrupted Look: ' + JSON.stringify(after));
      console.log('Turntable: Play it aimed at the record; Start song kept Look responsive');
      return;
    }
    for (const [name, dx, dy, axis] of [['up', 0, -28, 'pitch'], ['down', 0, 28, 'pitch'], ['right', 48, 0, 'yaw'], ['left', -48, 0, 'yaw']]) {
      const before = await wall.evalJS(sample, wallFrame);
      const beforePanel = await panel.evalJS('lookTestState.' + axis, panelFrame);
      await panel.call('Page.bringToFront');
      const pad = await panel.evalJS(`(() => {
        const frame = ${preview ? "document.querySelector('.preview-panel')" : 'null'};
        const bounds = (frame?.contentDocument ?? document).getElementById('look-pad').getBoundingClientRect();
        const offset = frame?.getBoundingClientRect();
        return { x: bounds.left + bounds.width / 2 + (offset?.left ?? 0), y: bounds.top + bounds.height / 2 + (offset?.top ?? 0) };
      })()`);
      const touch = (type, touchPoints = []) => panel.call('Input.dispatchTouchEvent', { type, touchPoints });
      await touch('touchStart', [pad]);
      await touch('touchMove', [{ x: pad.x + dx, y: pad.y + dy }]);
      await touch('touchEnd');
      const sign = -Math.sign(dx || dy);
      await eventually(async () => {
        const angle = await panel.evalJS('lookTestState.' + axis, panelFrame);
        return { angle, ok: (angle - beforePanel) * sign > .13 };
      }, `${mode}: ${name} touch did not change panel ${axis}`);
      await wall.call('Page.bringToFront');
      await eventually(async () => {
        const after = await wall.evalJS(sample, wallFrame);
        const change = (after[axis] - before[axis]) * sign;
        const moved = axis === 'yaw'
          ? (after.state - before.state) * sign > .20 && Math.abs(after.target - after.state) <= .10
            && change > .075
          : change > .075;
        return { ...after, ok: after.asking && moved };
      }, `${mode}: ${name} touch changed panel ${axis} but did not turn the wall camera`);
      console.log(`${mode}: ${name} touch turned the wall camera (${axis}) while a question was open`);
    }
  } finally {
    await Promise.all(contexts.splice(0).map(browserContextId => send('Target.disposeBrowserContext', { browserContextId })));
  }
}

try {
  for (const mode of process.argv.length > 2 ? process.argv.slice(2) : ['Venue Preview', 'BroadcastChannel', 'MQTT', 'Turntable']) {
    await exercise(mode);
  }
} finally { socket.close(); }
