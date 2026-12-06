import { createSessionClock, serverClockOffset } from './clock.js';
import { room } from './room.js';
import { cameraInputKey, initialState, reduce } from './state.js';

export const CAMERA_POSE_TTL_MS = 900;
const NAVIGATION_POST_INTERVAL_MS = 100;
const clock = createSessionClock();
export const sessionNow = clock.now;

const key = room === 'default' ? 'dream-home-v1' : `dream-home-v1:${room}`;
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(key) : null;
const origin = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);
const listeners = new Set();
const cameraListeners = new Set();
const receivedPoses = new Map();
const stateURL = new URL('../api/state', import.meta.url);
const eventsURL = new URL('../api/events', import.meta.url);
stateURL.searchParams.set('room', room);
eventsURL.searchParams.set('room', room);
const embedded = window.parent && window.parent !== window && new URLSearchParams(window.location.search).has('embedded');
let connecting = !embedded;
let previewRelay = false;
let network = false;
let staticRelay;
let queuedActions = [];
let unsentState = null;
let stateTimer = null;
let stateInFlight = false;
let lastStatePost = -Infinity;
let poseInFlight = false;
let poseRevision = 0;
function read() {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function save(next) {
  try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
}
let snapshot = read();
if (!snapshot) {
  snapshot = { version: 0, origin, state: initialState(sessionNow()) };
  save(snapshot);
}
let camera = null;
function accept(next, authoritative = false) {
  if (!next || (!authoritative && (next.version < snapshot.version || (next.version === snapshot.version && next.origin <= snapshot.origin)))) return false;
  snapshot = next;
  save(next);
  for (const listener of listeners) listener(snapshot.state);
  return true;
}
function acceptCamera(next) {
  if (next.revision <= (receivedPoses.get(next.origin) ?? 0)) return;
  if (!receivedPoses.has(next.origin) && receivedPoses.size >= 64) receivedPoses.delete(receivedPoses.keys().next().value);
  receivedPoses.set(next.origin, next.revision);
  const now = performance.now();
  const age = next.ageMs ?? 0;
  if (age >= CAMERA_POSE_TTL_MS || (next.preview && camera && !camera.preview && now - camera.received < CAMERA_POSE_TTL_MS)) return;
  camera = { ...next, received: now - age };
  for (const listener of cameraListeners) listener(camera);
  return true;
}
function useServerClock(offset) {
  clock.setOffset(offset);
  if (!snapshot.serverClock) accept({
    ...snapshot, serverClock: true, state: { ...snapshot.state, panStart: snapshot.state.panStart + offset },
  }, true);
}
function shareServerClock() {
  if (previewRelay && clock.offset !== null) channel?.postMessage({ kind: 'server-clock', offset: clock.offset });
}
channel?.addEventListener('message', ({ data }) => {
  if (data?.kind === 'state') {
    // Don't give an earlier action in an embedded burst a version newer than its successors.
    if (previewRelay && staticRelay && data.relay) accept(read());
    accept(data.snapshot);
    if (previewRelay && data.relay) {
      if (network) sendState(data.snapshot, data.relay.action.type === 'navigate');
      else if (staticRelay && data.snapshot.version === snapshot.version && data.snapshot.origin === snapshot.origin) {
        publishStaticState(data.snapshot, data.relay.action.type === 'navigate');
      }
      else if (connecting) queuedActions.push(data.relay);
    }
  } else if (data?.kind === 'camera') {
    acceptCamera(data.camera);
    if (previewRelay && data.relay) sendPose(data.camera);
  } else if (data?.kind === 'static-state') {
    accept(data.snapshot);
  } else if (data?.kind === 'server-state') {
    accept(data.snapshot, embedded && data.authoritative);
  } else if (data?.kind === 'clock-request') {
    shareServerClock();
  } else if (data?.kind === 'server-clock' && embedded) {
    useServerClock(data.offset);
  }
});
if (embedded) channel?.postMessage({ kind: 'clock-request' });
window.addEventListener('storage', event => { if (event.key === key) accept(read()); });
export function enablePreviewRelay() {
  previewRelay = true;
}
export function subscribe(listener) {
  listeners.add(listener);
  listener(snapshot.state);
  return () => listeners.delete(listener);
}
export function subscribeCamera(listener) {
  cameraListeners.add(listener);
  if (camera) listener(camera);
  return () => cameraListeners.delete(listener);
}
export function dispatch(action) {
  accept(read());
  const now = clock.localNow();
  const version = staticRelay ? staticVersion(snapshot.version + 1, now) : snapshot.version + 1;
  const next = { ...snapshot, version, origin, state: reduce(snapshot.state, action, sessionNow(now)) };
  channel?.postMessage({ kind: 'state', snapshot: next, relay: embedded ? { action, now } : null });
  accept(next);
  if (network) sendState(next, action.type === 'navigate');
  else if (staticRelay) publishStaticState(next, action.type === 'navigate');
  else if (connecting) queuedActions.push({ action, now });
}
export function publishCamera(pose) {
  const camera = { ...pose, origin, revision: ++poseRevision, inputKey: cameraInputKey(snapshot.state) };
  channel?.postMessage({ kind: 'camera', camera, relay: embedded });
  sendPose(camera);
}
function sendPose(camera) {
  if (staticRelay) {
    staticRelay.publishPose(camera);
    return;
  }
  if (!network || poseInFlight) return;
  poseInFlight = true;
  post('pose', camera).catch(() => {}).finally(() => { poseInFlight = false; });
}

function post(type, payload) {
  return fetch(stateURL, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, payload, clientId: payload.origin }), keepalive: true,
  });
}
function ingest(remote, authoritative = false) {
  const next = remote.state && clock.offset !== null ? { ...remote.state, serverClock: true } : remote.state;
  if (accept(next, authoritative) && previewRelay) channel?.postMessage({ kind: 'server-state', snapshot: next, authoritative });
  if (remote.pose) {
    acceptCamera(remote.pose);
    if (previewRelay) channel?.postMessage({ kind: 'camera', camera: remote.pose });
  }
}
function sendState(next, throttled = false) {
  if (!unsentState || next.version >= unsentState.version) unsentState = next;
  if (stateInFlight) return;
  clearTimeout(stateTimer);
  const delay = NAVIGATION_POST_INTERVAL_MS - (performance.now() - lastStatePost);
  if (throttled && delay > 0) stateTimer = setTimeout(flushState, delay);
  else flushState();
}
async function flushState() {
  if (!unsentState || stateInFlight) return;
  const next = unsentState;
  stateInFlight = true;
  lastStatePost = performance.now();
  try {
    const response = await post('state', next);
    if (!response.ok) return;
    ingest(await response.json());
    if (unsentState === next) unsentState = null;
  } catch {} finally {
    stateInFlight = false;
    if (unsentState && unsentState !== next) sendState(unsentState, true);
  }
}
const staticVersion = (version, now = clock.localNow()) => Math.max(version, Math.trunc(now) * 1000);
function publishStaticState(next, moving) {
  const version = staticVersion(next.version);
  if (version > next.version) {
    next = { ...next, version };
    accept(next);
    channel?.postMessage({ kind: 'static-state', snapshot: next });
  }
  staticRelay.publishState(next, moving);
}

async function connectStatic() {
  if (!window.isSecureContext || typeof WebSocket !== 'function') return;
  const { startStaticSync } = await import('./static-sync.js');
  staticRelay = startStaticSync({
    deployment: new URL('../', import.meta.url).href, room,
    onState(next) {
      if (accept(next)) channel?.postMessage({ kind: 'static-state', snapshot: next });
    },
    onPose(pose) {
      if (acceptCamera(pose)) channel?.postMessage({ kind: 'camera', camera: pose });
    },
  });
  if (queuedActions.length) publishStaticState(snapshot);
}
async function connect() {
  try {
    const capability = await fetch(new URL('../assets/manifest.json', import.meta.url), { method: 'HEAD', cache: 'no-store' });
    if (capability.headers.get('X-Dream-Home-Sync') !== 'sse') {
      await connectStatic();
      return;
    }
    if (typeof EventSource !== 'function') return;
    const sentAt = clock.localNow();
    const response = await fetch(stateURL, { cache: 'no-store' });
    const receivedAt = clock.localNow();
    if (!response.ok) return;
    const time = response.headers.get('X-Dream-Home-Time');
    if (time !== null && Number.isFinite(Number(time))) {
      useServerClock(serverClockOffset(Number(time), sentAt, receivedAt));
      shareServerClock();
    }
    let remote = await response.json();
    let included = 0;
    if (!remote.state) {
      const seeded = { ...snapshot, origin };
      const count = queuedActions.length;
      const reply = await post('state', seeded);
      if (!reply.ok) return;
      remote = await reply.json();
      if (remote.state?.version === seeded.version && remote.state.origin === origin) included = count;
    }
    ingest(remote, true);
    const actions = queuedActions.slice(included);
    if (actions.length) {
      const state = actions.reduce((state, { action, now }) => reduce(state, action, sessionNow(now)), snapshot.state);
      const next = { ...snapshot, version: snapshot.version + actions.length, origin, state };
      channel?.postMessage({ kind: 'state', snapshot: next });
      accept(next);
      sendState(next);
    }
    const events = new EventSource(eventsURL);
    events.addEventListener('message', event => ingest(JSON.parse(event.data)));
    events.addEventListener('open', () => { if (unsentState) sendState(unsentState); });
    network = true;
  } catch {
    // Standalone static pages still synchronize within the same browser.
  } finally {
    connecting = false;
    queuedActions = [];
  }
}
if (connecting) connect();
