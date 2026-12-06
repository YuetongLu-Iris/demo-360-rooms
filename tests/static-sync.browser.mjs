import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const host = process.env.DREAM_HOME_STATIC_URL ?? 'http://127.0.0.1:8765';
const debuggerURL = process.env.CHROME_DEBUG_URL ?? 'http://127.0.0.1:9223';
assert.equal((await fetch(new URL('./api/state', host))).status, 404);
const room = 'test-' + crypto.randomUUID();
const { webSocketDebuggerUrl } = await (await fetch(new URL('/json/version', debuggerURL))).json();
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
async function eventually(check, problem) {
  const end = Date.now() + 15000;
  while (Date.now() < end) {
    const result = await check();
    if (result) return result;
    await delay(50);
  }
  throw Error(problem);
}
const contexts = [];
async function page(surface, path) {
  const { browserContextId } = await send('Target.createBrowserContext');
  contexts.push(browserContextId);
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params) => send(method, params, sessionId);
  const evalJS = async expression => {
    const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  await call('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
  await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  await call('Page.navigate', { url: new URL(`./?surface=${surface}&room=${room}`, host).href });
  await eventually(() => evalJS(`location.pathname.endsWith('/${path}') && document.readyState === 'complete'`), 'wrong surface');
  await evalJS(`(async () => {
    window.sample = [];
    (await import('./js/sync.js')).subscribe(state => sample.push(state));
  })()`);
  return { call, evalJS };
}

try {
  const [panel, wall] = await Promise.all([page('panel', 'panel.html'), page('projector-wall', 'wall.html')]);
  const note = 'A villa in Kyoto with a piano';
  await panel.evalJS(`document.getElementById('custom-input').value = ${JSON.stringify(note)};
    document.getElementById('custom-form').requestSubmit(); document.getElementById('build').click();`);
  await eventually(() => wall.evalJS(`document.querySelector('#reveal.visible #reveal-note')?.textContent === ${JSON.stringify(note)}`),
    'panel prompt did not render on the isolated projector');
  console.log('Static-only isolated Chrome contexts: panel prompt appeared on the projector');

  await panel.call('Page.bringToFront');
  const initialYaw = await panel.evalJS('sample.at(-1).yaw');
  const pads = await panel.evalJS(`['move-joystick', 'look-pad'].map(id => {
    const r = document.getElementById(id).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })`);
  const walk = { id: 0, x: pads[0].x, y: pads[0].y - 16 };
  const look = { id: 1, x: pads[1].x, y: pads[1].y };
  await panel.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [walk, look] });
  for (let i = 0; i < 17; i++) {
    await panel.call('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [walk, { ...look, x: look.x + i * 2, y: look.y + i }] });
    await delay(42);
  }
  await panel.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const finalPosition = await panel.evalJS('sample.at(-1).position');
  assert.ok(finalPosition, 'panel did not record joystick movement');
  const poses = await eventually(() => wall.evalJS(`(() => {
    const moving = sample.filter(s => s.position && Math.abs(s.yaw - ${initialYaw}) > .02 && Math.abs(s.pitch) > .015);
    const positions = new Set(moving.map(s => s.position.z)).size;
    return positions >= 5 ? positions : 0;
  })()`), 'simultaneous walk and look did not reach the projector').catch(async error => {
    for (const [name, page] of [['panel', panel], ['wall', wall]]) {
      console.error(name, await page.evalJS(`sample.slice(-12).map(({ yaw, pitch, position, fixedAngle }) => ({ yaw, pitch, position, fixedAngle }))`));
    }
    throw error;
  });
  console.log(`Two-touch joystick and look: projector received ${poses} distinct movement samples with position, yaw and pitch`);

  const late = await page('projector-wall', 'wall.html');
  await eventually(() => late.evalJS(`sample.at(-1)?.custom.note === ${JSON.stringify(note)}
    && sample.at(-1)?.position?.z === ${finalPosition.z}`),
    'fresh projector did not hydrate the latest design and camera position');
  console.log('A third isolated context hydrated the design and camera position from retained state');
  await panel.evalJS(`document.querySelector('#reset').click()`);
  await eventually(() => late.evalJS(`sample.at(-1)?.phase === 'attract' && !sample.at(-1)?.custom.note`),
    'panel reset was not received by the late projector');
  console.log('Panel reset propagated to the late projector');
} finally {
  await Promise.all(contexts.map(browserContextId => send('Target.disposeBrowserContext', { browserContextId })));
  socket.close();
}
