import { cameraInputKey, initialState, reduce } from './state.js';

export const CAMERA_POSE_TTL_MS = 900;

const key = 'dream-home-v1';
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(key) : null;
const origin = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);
const listeners = new Set();
const cameraListeners = new Set();
function read() {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
let snapshot = read();
if (!snapshot) {
  snapshot = { version: 0, origin, state: initialState() };
  try { localStorage.setItem(key, JSON.stringify(snapshot)); } catch {}
}
let camera = null;
function accept(next) {
  if (!next || next.version < snapshot.version || (next.version === snapshot.version && next.origin <= snapshot.origin)) return;
  snapshot = next;
  for (const listener of listeners) listener(snapshot.state);
}
function acceptCamera(next) {
  if (next.preview && camera && !camera.preview && performance.now() - camera.received < CAMERA_POSE_TTL_MS) return;
  camera = { ...next, received: performance.now() };
  for (const listener of cameraListeners) listener(camera);
}
channel?.addEventListener('message', ({ data }) => {
  if (data?.kind === 'state') accept(data.snapshot);
  else if (data?.kind === 'camera') acceptCamera(data.camera);
});
window.addEventListener('storage', event => { if (event.key === key) accept(read()); });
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
  const next = { version: snapshot.version + 1, origin, state: reduce(snapshot.state, action) };
  try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
  channel?.postMessage({ kind: 'state', snapshot: next });
  accept(next);
}
export function publishCamera(camera) {
  channel?.postMessage({ kind: 'camera', camera: { ...camera, inputKey: cameraInputKey(snapshot.state) } });
}
