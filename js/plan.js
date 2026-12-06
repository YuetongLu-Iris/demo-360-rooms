import { houses, option, roomBounds, rooms } from './prompts.js';
import { layout } from './layout.js';
import { angleDelta, cameraPosition, DOOR_HALF_WIDTH, followPosition } from './navigation.js';
import { cameraInputKey, cameraYaw } from './state.js';
import { CAMERA_POSE_TTL_MS, sessionNow, subscribe, subscribeCamera } from './sync.js';

const canvas = document.getElementById('plan');
const ctx = canvas.getContext('2d');
let state;
let camera;
let cameraExpiry;
let fallbackTick;
let displayed;
let lastFrame;
let queued = false;
function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(time => { queued = false; draw(time); });
}
function draw(time) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!state || !w || !h) return;
  const ratio = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const { house, tone, city } = state.selections;
  const { width, depth, patio } = houses[house];
  const [wall, wood, textile, accent] = option('tone', tone).colors;
  const outside = option('city', city);
  const s = Math.min(w / (width + 3), h / (depth + patio + 7));
  const cx = w / 2;
  const cy = h / 2 + patio * s * .5;
  const X = x => cx + x * s;
  const Z = z => cy + z * s;
  const box = (x, z, a, b, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(X(x), Z(z), a * s, b * s);
  };
  const line = (x1, z1, x2, z2, color, thickness) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness * s;
    ctx.beginPath();
    ctx.moveTo(X(x1), Z(z1));
    ctx.lineTo(X(x2), Z(z2));
    ctx.stroke();
  };
  box(-width / 2, -depth / 2 - patio - 1.5, width, patio + 1.5, outside.sky[0]);
  box(-width / 2, -depth / 2 - patio, width, patio, outside.ground);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${s * .63}px system-ui`;
  ctx.fillStyle = '#272e2b';
  ctx.fillText(`${outside.label} · ${house === 'condo' ? 'Balcony' : 'Patio'}`, cx, Z(-depth / 2 - patio - .73));
  for (const [key, label] of Object.entries(rooms)) {
    const [left, right] = roomBounds(house, key);
    box(left, -depth / 2, right - left, depth, key === state.room ? wall : wood);
    if (key !== 'kitchen') box(left + .5, -depth * .24, right - left - 1, depth * .53, textile);
    ctx.fillStyle = '#342a25';
    ctx.fillText(label, X((left + right) / 2), Z(depth / 2 + .85));
    if (key !== 'kitchen') {
      line(right, -depth / 2, right, -DOOR_HALF_WIDTH, accent, .22);
      line(right, DOOR_HALF_WIDTH, right, depth / 2, accent, .22);
    }
  }
  for (const f of layout(house)) {
    const { x, z, w: fw, d, type } = f;
    if (type === 'plant') {
      ctx.fillStyle = '#627a55';
      ctx.beginPath();
      ctx.arc(X(x), Z(z), fw * s * .55, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    box(x - fw / 2, z - d / 2, fw, d, accent);
    box(x - fw / 2 + .07, z - d / 2 + .07, fw - .14, d - .14, ['bed','chair','sofa'].includes(type) ? textile : wood);
    if (type === 'bed' || type === 'sofa') box(x - fw * .4, z + d * .23, fw * .8, d * .21, wall);
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = s * .18;
  ctx.strokeRect(X(-width / 2), Z(-depth / 2), width * s, depth * s);
  line(-width / 2, -depth / 2, width / 2, -depth / 2, '#649aaa', .16);
  const live = !state.position && camera?.house === house && camera.room === state.room
    && camera.inputKey === cameraInputKey(state) && performance.now() - camera.received < CAMERA_POSE_TTL_MS;
  clearTimeout(fallbackTick);
  const yaw = cameraYaw(state, sessionNow());
  const goal = live ? camera : { ...cameraPosition(state, yaw), yaw };
  if (!state.position || displayed?.house !== house || !Number.isFinite(time)) displayed = { ...goal, house };
  else {
    const dt = Math.min(time - lastFrame, 50);
    const speed = 1 - Math.exp(-dt * .015);
    const delta = angleDelta(yaw - displayed.yaw);
    if (Math.hypot(goal.x - displayed.x, goal.z - displayed.z) > .012 || Math.abs(delta) > .002) {
      const { x, z } = followPosition(house, displayed, goal, speed);
      if (Math.hypot(x - displayed.x, z - displayed.z) > .001 || Math.abs(delta) > .002) schedule();
      displayed = { x, z, yaw: displayed.yaw + delta * speed, house };
    } else displayed = { ...goal, house };
  }
  lastFrame = time;
  if (!queued && !live && state.autoPan && !state.fixedAngle) fallbackTick = setTimeout(schedule, 115);
  const pose = displayed;
  const angle = -pose.yaw - Math.PI / 2;
  const px = X(pose.x);
  const pz = Z(pose.z);
  ctx.beginPath();
  ctx.moveTo(px, pz);
  ctx.arc(px, pz, s * 2.5, angle - .48, angle + .48);
  ctx.closePath();
  ctx.fillStyle = '#fff1a9b8';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(px, pz, s * .24, 0, 2 * Math.PI);
  ctx.fillStyle = '#292923';
  ctx.fill();
}
subscribe(next => {
  const previous = state;
  state = next;
  if (previous?.selections.house !== state.selections.house) document.getElementById('plan-title').textContent = option('house', state.selections.house).label;
  if (previous?.room !== state.room) document.getElementById('plan-label').textContent = `Wall camera · ${rooms[state.room]}`;
  schedule();
});
subscribeCamera(next => {
  camera = next;
  clearTimeout(cameraExpiry);
  cameraExpiry = setTimeout(schedule, Math.ceil(Math.max(0, CAMERA_POSE_TTL_MS - (performance.now() - next.received))));
  schedule();
});
new ResizeObserver(schedule).observe(canvas);
