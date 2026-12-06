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
const closeContexts = () => Promise.all(contexts.splice(0).map(browserContextId => send('Target.disposeBrowserContext', { browserContextId })));
async function page(surface, path, roomName = room, initScript) {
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
  if (initScript) {
    await call('Page.enable');
    await call('Page.addScriptToEvaluateOnNewDocument', { source: initScript });
  }
  const url = new URL(surface ? './' : './' + path, host);
  url.searchParams.set('room', roomName);
  if (surface) url.searchParams.set('surface', surface);
  await call('Page.navigate', { url: url.href });
  await eventually(() => evalJS(`location.pathname.endsWith('/${path}') && document.readyState === 'complete'`), 'wrong surface');
  await evalJS(`(async () => {
    window.sample = [];
    (await import('./js/sync.js')).subscribe(state => sample.push(state));
  })()`);
  return { call, evalJS };
}

async function previewNarration() {
  const previewRoom = room + '-preview';
  const wave = Buffer.concat([Buffer.from('UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQgAAAA=', 'base64'), Buffer.alloc(1600)]);
  wave.writeUInt32LE(wave.length - 8, 4);
  wave.writeUInt32LE(wave.length - 44, 40);
  for (let i = 0; i < 800; i++) wave.writeInt16LE(Math.round(Math.sin(i * Math.PI * .11) * 4000), 44 + i * 2);
  const preview = await page(null, '', previewRoom, `
    window.auraCitySpeech = [];
    window.songSearches = [];
    const originalFetch = window.fetch;
    window.fetch = (url, ...args) => {
      if (!String(url).startsWith('https://itunes.apple.com/search?media=music')) return originalFetch(url, ...args);
      songSearches.push(url);
      return Promise.resolve(Response.json({ results: [{
        trackName: 'Test record',
        previewUrl: 'data:audio/wav;base64,${wave.toString('base64')}',
      }] }));
    };
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class {
      constructor(text) { this.text = text; }
    } });
    Object.defineProperty(window, 'speechSynthesis', { value: {
      getVoices: () => [{ name: 'Samantha', lang: 'en-US' }],
      speak(utterance) {
        const line = { text: utterance.text, active: navigator.userActivation.hasBeenActive, voice: utterance.voice?.name, rate: utterance.rate };
        auraCitySpeech.push(line);
        setTimeout(() => {
          if (line.canceled) return;
          utterance.onstart?.();
          utterance.onend?.();
          line.ended = true;
        }, 100);
      },
      cancel() { if (auraCitySpeech.at(-1) && !auraCitySpeech.at(-1).ended) auraCitySpeech.at(-1).canceled = true; },
    } });
  `);
  const panel = "document.querySelector('.preview-panel')?.contentWindow";
  const wall = "document.querySelector('.preview-wall')?.contentWindow";
  await preview.call('Page.bringToFront');
  await eventually(() => preview.evalJS(`Array.isArray(${panel}?.auraCitySpeech) && !!${panel}.document.querySelector('.tz-begin')`), 'preview Begin and speech probe not ready');
  const back = `${panel}.document.querySelector('.tz-back')`;
  assert.equal(await preview.evalJS(`${back}.hidden`), true, 'Back is hidden before Begin');
  await preview.evalJS(`window.staticEcho = [];
    window.previewChannel = new BroadcastChannel('dream-home-v1:${previewRoom}');
    previewChannel.onmessage = ({ data }) => {
      if (data?.kind === 'static-state') staticEcho.push(data.snapshot.state);
    };`);
  await eventually(() => preview.evalJS(`(async () => {
    if (staticEcho.length) return true;
    const { dispatch } = await ${panel}.eval("import('./js/sync.js')");
    dispatch({ type: 'turn', yaw: 0 });
    return false;
  })()`), 'static preview relay not ready');
  const point = await preview.evalJS(`(() => {
    const frame = document.querySelector('.preview-panel');
    const b = frame.contentDocument.querySelector('.tz-begin').getBoundingClientRect();
    const f = frame.getBoundingClientRect();
    return { x: f.x + b.x + b.width / 2, y: f.y + b.y + b.height / 2 };
  })()`);
  await preview.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await preview.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await eventually(() => preview.evalJS(`staticEcho.some(s => s.auraQ?.options?.some(o => o.id === 'paris'))
    && ${panel}?.auraCitySpeech?.some(line => line.text === 'Where shall I take you?' && line.active && line.ended
      && line.voice === 'Samantha' && line.rate === .95)
    && !!${panel}.document.querySelector('.tz-answers [data-id=paris]')`),
    'static preview canceled the city prompt instead of keeping the journey active');
  console.log('Static venue preview: Begin kept the city question and its system-voice narration active');
  assert.equal(await preview.evalJS(`${panel}.document.querySelector('.tz-talk').checkVisibility()`), true, 'Record is visible');
  await eventually(() => preview.evalJS(`${wall}.document.querySelector('.tz-vframe')?.contentDocument
    ?.querySelectorAll('.city-choice .cities figure').length === 4`), 'wall city previews did not render');
  assert.equal(await preview.evalJS(`${back}.checkVisibility()`), true, 'Back is visible at the first question');
  assert.equal(await preview.evalJS(`${back}.disabled`), true, 'Back has nowhere to go at the first question');

  const answers = id => `.tz-answers [data-id="${id}"]`;
  const select = async id => {
    const selector = JSON.stringify(answers(id));
    await eventually(() => preview.evalJS(`!!${panel}.document.querySelector(${selector})`), `missing ${id} choice`);
    await preview.evalJS(`${panel}.document.querySelector(${selector}).click()`);
  };
  const skipButton = `${panel}.document.querySelector('.tz-skip')`;
  assert.equal(await preview.evalJS(`${skipButton}.hidden`), true, 'city must be selected');
  const touchButton = async (buttonSelector, question, failure, minHeight = 44) => {
    const point = await eventually(() => preview.evalJS(`(() => {
      const frame = document.querySelector('.preview-panel');
      const doc = frame.contentDocument;
      const button = doc.querySelector(${JSON.stringify(buttonSelector)});
      if (!doc.querySelector(${JSON.stringify(question)}) || !button?.checkVisibility() || button.disabled) return;
      button.scrollIntoView({ block: 'nearest' });
      const b = button.getBoundingClientRect(), f = frame.getBoundingClientRect();
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      if (b.height < ${minHeight} || doc.elementFromPoint(x, y) !== button) return;
      return { x: x + f.x, y: y + f.y };
    })()`), failure);
    await preview.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await preview.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const skip = id => touchButton('.tz-skip', answers(id), `Skip is not visible and touchable for ${id}`);
  const goBack = id => touchButton('.tz-back', answers(id), `Back is not visible and touchable at ${id}`);
  await select('paris');
  await goBack('lights');
  await eventually(() => preview.evalJS(`staticEcho.at(-1)?.auraQ?.kind === 'city' && !staticEcho.at(-1)?.dreamCity`),
    'Back from lights did not restore the city question');
  await select('tokyo');
  await eventually(() => preview.evalJS(`!!${panel}.document.querySelector(${JSON.stringify(answers('lights'))})`), 'lights question not shown');
  assert.equal(await preview.evalJS(`${skipButton}.hidden`), true, 'lights must be turned on');
  await select('lights');
  await goBack('mark-rothko');
  await preview.evalJS(`(async () => {
    const { subscribe } = await ${wall}.eval("import('./js/sync.js')");
    subscribe(state => window.backWallState = state);
  })()`);
  const restoredLights = `s?.phase === 'reveal' && s.dreamCity === 'tokyo' && s.story?.lights === false
    && s.auraQ?.kind === 'lights' && s.auraQ.step === 2 && !s.auraQ.chosen`;
  await eventually(() => preview.evalJS(`((s) => ${restoredLights})(backWallState)
    && ${panel}.auraCitySpeech.filter(line => line.text === 'Shall we turn on the lights?' && line.ended && line.voice === 'Samantha').length >= 2`),
    'Back from canvas did not keep Tokyo and restore the wall lights question and narration');
  const late = await page(null, 'pool-left.html', previewRoom);
  await eventually(() => late.evalJS(`((s) => ${restoredLights})(sample.at(-1))
    && document.querySelector('.tz-history .tz-h b')?.textContent === 'Tokyo'`),
    'late pool did not hydrate the previous question and kept city');
  await preview.call('Page.bringToFront');
  console.log('Static venue preview: Back returned lights to city, then canvas to lights while preserving the new city on the wall and late pool');
  await select('lights');
  await skip('mark-rothko');
  assert.deepEqual(await preview.evalJS(`[${panel}.songSearches.length, ${panel}.tzAudio.paused]`), [0, true],
    'turning on the lights unexpectedly requested or started a song');
  await select('last-christmas');
  await eventually(() => preview.evalJS(`!!${panel}.document.querySelector(${JSON.stringify(answers('play'))})`), 'Play it was not shown');
  assert.deepEqual(await preview.evalJS(`[${panel}.songSearches.length, ${panel}.tzAudio.paused]`), [1, true],
    'choosing a Christmas song unexpectedly started it');
  await touchButton(answers('play'), answers('play'), 'Play it was not touchable', 1);
  await eventually(() => preview.evalJS(`${panel}.tzAudio?.currentTime > 0 && !${panel}.tzAudio.paused`), 'Play it did not start the song fixture');
  const toggle = '.tz-song-toggle';
  const songToggle = `${panel}.document.querySelector('${toggle}')`;
  await touchButton(toggle, answers('star'), 'Stop song was not touchable', 1);
  await eventually(() => preview.evalJS(`${songToggle}.textContent === 'Start song' && !backWallState.story.playing
    && ${panel}.tzAudio.paused`), 'Stop song did not pause playback');
  await touchButton(toggle, answers('star'), 'Start song was not touchable', 1);
  await eventually(() => preview.evalJS(`${songToggle}.textContent === 'Stop song' && backWallState.story.playing
    && !${panel}.tzAudio.paused`), 'Start song did not resume playback');
  console.log('Static venue preview: lights and song selection did not autoplay; Play it, Stop song and Start song controlled playback');
  const currentLook = await preview.evalJS(`(async () => {
    const { dispatch, subscribe } = await ${panel}.eval("import('./js/sync.js')");
    dispatch({ type: 'turn', yaw: .66, pitch: -.27 });
    let look;
    subscribe(s => { look = { yaw: s.yaw, pitch: s.pitch, panStart: s.panStart }; })();
    return look;
  })()`);
  await goBack('star');
  await eventually(() => preview.evalJS(`backWallState?.auraQ?.kind === 'play' && backWallState.story?.playing
    && backWallState.tastes?.song?.title === 'Test record' && !${panel}.tzAudio.paused
    && Object.entries(${JSON.stringify(currentLook)}).every(([key, value]) => backWallState[key] === value)`),
    'Back did not preserve playback and camera look on the Play it question');
  await goBack('play');
  await eventually(() => preview.evalJS(`backWallState?.auraQ?.kind === 'song' && !backWallState.tastes?.song && ${panel}.tzAudio.paused`),
    'Back to the song question did not clear the old song choice and stop playback');
  console.log('Static venue preview: Back kept the wall look and active playback, then stopped playback when it cleared the song');
  await skip('last-christmas');
  const snowVisible = `(() => {
    let snow;
    ${wall}.dreamRoom?.scene.traverse(o => { if (o.isPoints && o.geometry.attributes.position.count === 1800) snow = o; });
    return snow?.visible;
  })()`;
  await eventually(() => preview.evalJS(`(${snowVisible}) === false`), 'snow was not hidden before placing the star');
  await select('star');
  await eventually(() => preview.evalJS(`backWallState?.story?.star && !backWallState.story.ending && ${snowVisible}`),
    'placing the star did not start snow before the ending');
  console.log('Static venue preview: placing the star started snow before the ending');
  await select('movie');
  await skip('am-lie');
  await select('yes');
  await skip('the-little-prince');
  await eventually(() => preview.evalJS(`staticEcho.some(s => s.story?.ending && !Object.keys(s.tastes || {}).length)`),
    'skipping the optional choices did not reach the ending without saving them');
  console.log('Static venue preview: city and lights were required; touching Skip advanced past canvas, song, movie and book');
  await touchButton('.tz-back', '.tz-begin', 'Back is not visible and touchable at the ending');
  await eventually(() => late.evalJS(`sample.at(-1)?.auraQ?.kind === 'book' && !sample.at(-1)?.story?.ending`),
    'Back from the ending did not return to the book question');
}

async function standaloneSync() {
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
}

try {
  await previewNarration();
  await closeContexts();
  if (!process.argv.includes('--preview-only')) await standaloneSync();
} finally {
  await closeContexts();
  socket.close();
}
