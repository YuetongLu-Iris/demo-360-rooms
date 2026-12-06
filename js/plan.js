import { interpretCustomPreferences, samePreferences, suiteLabel } from './custom.js';
import { houses, roomBounds } from './prompts.js';
import { customFeatures, generatedPlan, layout, petPositions } from './layout.js';
import { angleDelta, cameraPosition, DOOR_HALF_WIDTH, followPosition } from './navigation.js';
import { cameraInputKey, cameraYaw } from './state.js';
import { DS, toDream } from './dreamspace.js';
import { CAMERA_POSE_TTL_MS, sessionNow, subscribe, subscribeCamera } from './sync.js';

const INK = '#15161B', QUIET = 'rgba(21,22,27,.5)', ACCENT = '#8f7cf2';
const ROOMS = { bedroom: [-11.5, -4.6], living: [-4.6, 4.6], kitchen: [4.6, 11.5] };
const ROOM_LABELS = { bedroom: 'Bedroom', living: 'Living Room', kitchen: 'Kitchen' };
const NEUTRAL = { sky: ['#f1f1f4', '#e9e9ee'], floor: '#efece6', here: '#f7f4ee', rug: 'rgba(21,22,27,.05)' };
const DREAM_CITIES = {
  paris: { label: 'Paris', view: 'Eiffel Tower', sky: ['#d9e6f2', '#eef2f6'], floor: '#e3cfae', here: '#ecdcc0', rug: '#ddd3c4' },
  ny: { label: 'New York', view: 'Skyline', sky: ['#c8d3df', '#e3e8ee'], floor: '#cfcac2', here: '#dcd7cf', rug: '#bdb6aa' },
  tokyo: { label: 'Tokyo', view: 'City lights', sky: ['#e6dbe7', '#f1ecf1'], floor: '#e6d6b8', here: '#efe2c9', rug: '#d7ccb8' },
  amalfi: { label: 'Amalfi', view: 'The sea', sky: ['#bfe1f0', '#e4f3f8'], floor: '#efe5d4', here: '#f6eee0', rug: '#d9e6ea' },
};
const canvas = document.getElementById('plan');
const ctx = canvas.getContext('2d');
let state;
let design;
let floor;
let features;
let pets;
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
  // The one dream room (js/dreamspace.js), drawn with the same furniture positions as the 3D home.
  const house = 'condo';
  const city = DREAM_CITIES[state.dreamCity] || null;
  const look = city || NEUTRAL;
  const { X0, X1, Z0, Z1 } = DS, RW = X1 - X0, RD = Z1 - Z0;
  const s = Math.min(w / (RW + 2), h / (RD + 3.2));
  const cx = w / 2 - (X0 + X1) / 2 * s;
  const cy = h / 2 - (Z0 + Z1) / 2 * s + s * .6;
  const X = x => cx + x * s;
  const Z = z => cy + z * s;
  const rect = (x, z, a, b, fill, stroke, r = .12) => {
    ctx.beginPath(); ctx.roundRect(X(x - a / 2), Z(z - b / 2), a * s, b * s, r * s);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(1, s * .03); ctx.stroke(); }
  };
  const circle = (x, z, r, fill, stroke) => {
    ctx.beginPath(); ctx.arc(X(x), Z(z), r * s, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(1, s * .03); ctx.stroke(); }
  };
  const text = (t, x, z, size, color = INK, weight = 400) => {
    ctx.font = `${weight} ${size * s}px Outfit, sans-serif`;
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, X(x), Z(z));
  };
  const sky = ctx.createLinearGradient?.(0, Z(Z0 - 1.3), 0, Z(Z0)) ?? null; // plain colour where gradients are unavailable
  sky?.addColorStop(0, look.sky[0]); sky?.addColorStop(1, look.sky[1]);
  ctx.fillStyle = sky ?? look.sky[1]; ctx.fillRect(X(X0), Z(Z0 - 1.3), RW * s, 1.3 * s);
  if (city) text(`${city.label} · ${city.view}`, 0, Z0 - .65, .34, INK, 400);
  rect(0, (Z0 + Z1) / 2, RW, RD, look.here, null, 0);
  const F = 'rgba(255,255,255,.95)', E = 'rgba(21,22,27,.5)';
  rect(0, .05, 3.4, 2.5, look.rug, null, .25);                 // rug
  rect(0, Z0 + .38, 2.2, .5, F, E, .05);                        // sideboard + turntable
  circle(-.29, Z0 + .38, .15, null, E);
  rect(0, .95, 2.8, .95, F, E, .2);                             // sofa
  rect(0, 1.33, 2.8, .2, 'rgba(21,22,27,.12)', null, .08);
  circle(-.35, -.2, .45, F, E); circle(.38, 0, .38, F, E);      // coffee tables
  circle(-2.0, .45, .22, F, E); circle(2.6, 1.7, .18, F, E); // side table, floor lamp
  rect(X1 - .3, -.6, .42, 2.2, F, E, .04);                      // bookshelf
  rect(X0 + .1, -.5, .08, 1.74, F, E, .02);                     // the canvas
  rect(0, Z1 - .1, 3.2, .06, 'rgba(160,190,255,.7)', null, .02); // the projection wall
  rect(0, .62, .34, .3, F, E, .04);                             // projector (ceiling)
  rect(X1 - .1, -2.3, .06, 1.0, '#c9b9a2', null, 0);            // door
  // Christmas: the tree with gifts, the same in every city
  circle(-2.95, -2.3, .68, '#2f5e3a'); circle(-2.95, -2.3, .12, '#d9a441');
  for (const [gx, gz] of [[-3.4, -1.75], [-2.85, -1.55], [-2.45, -1.85], [-3.05, -1.25]]) rect(gx, gz, .26, .24, '#a8202a', null, .03);
  // the visitor's tastes, marked where they live
  const t = state.tastes || {};
  const mark = (on, x, z, label) => { if (!on) return; circle(x, z, .17, ACCENT); text(label, x, z + .42, .28, INK, 400); };
  mark(t.art, X0 + .55, -.5, 'Art');
  mark(t.film, 0, Z1 - .5, 'Film');
  mark(t.song, -.29, Z0 + .85, 'Record');
  mark(t.book, X1 - .75, -.95, 'Book');
  // walls, with the window wall in glass blue
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, s * .1); ctx.lineCap = 'round';
  const seg = (x1, z1, x2, z2) => { ctx.beginPath(); ctx.moveTo(X(x1), Z(z1)); ctx.lineTo(X(x2), Z(z2)); ctx.stroke(); };
  seg(X0, Z1, X1, Z1); seg(X0, Z0, X0, Z1); seg(X1, Z0, X1, Z1);
  ctx.strokeStyle = '#7fb4d6'; ctx.lineWidth = Math.max(1.5, s * .08); seg(X0, Z0, X1, Z0);
  text('Living Room', 0, Z1 + .5, .32, QUIET, 400);
  if (!city) { clearTimeout(fallbackTick); lastFrame = time; return; } // no visitor marker until a city is chosen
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
  const mapped = toDream(displayed.x, displayed.z), pose = { ...displayed, ...mapped };
  const angle = -pose.yaw - Math.PI / 2;
  const px = X(pose.x);
  const pz = Z(pose.z);
  const cone = ctx.createRadialGradient?.(px, pz, 0, px, pz, s * 2.2) ?? null;
  cone?.addColorStop(0, 'rgba(160,190,255,.55)'); cone?.addColorStop(1, 'rgba(160,190,255,0)');
  ctx.beginPath(); ctx.moveTo(px, pz); ctx.arc(px, pz, s * 2.2, angle - .7, angle + .7); ctx.closePath();
  ctx.fillStyle = cone ?? 'rgba(160,190,255,.3)'; ctx.fill();
  ctx.beginPath(); ctx.arc(px, pz, s * .3, 0, 2 * Math.PI);
  ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(160,140,255,.8)'; ctx.shadowBlur = s * .6; ctx.fill(); ctx.shadowBlur = 0;
  ctx.lineWidth = Math.max(1.5, s * .08); ctx.strokeStyle = INK; ctx.stroke();
  text('You', pose.x, pose.z + .5, .3, INK, 400);
}
subscribe(next => {
  const previous = state;
  state = next;
  const changed = !samePreferences(previous, state);
  if (changed) {
    design = interpretCustomPreferences(state);
    floor = generatedPlan(design.house.id, design.spec);
    features = customFeatures(design.house.id, design.spec);
    pets = petPositions(design.house.id, design.spec);

    canvas.ariaLabel = ['Live top-down plan and wall camera heading', design.city.label, ...Object.values(floor.main), ...floor.rooms.map(r => r.label)].join(' · ');
  }
  const city = DREAM_CITIES[state.dreamCity];
  document.getElementById('plan-title').textContent = city ? `${city.label} home` : 'Your dream home';
  document.getElementById('plan-label').textContent = city ? 'You are in the living room' : 'Choose a city to begin';
  schedule();
});
subscribeCamera(next => {
  camera = next;
  clearTimeout(cameraExpiry);
  cameraExpiry = setTimeout(schedule, Math.ceil(Math.max(0, CAMERA_POSE_TTL_MS - (performance.now() - next.received))));
  schedule();
});
new ResizeObserver(schedule).observe(canvas);
document.fonts?.load('400 16px Outfit').then(schedule); document.fonts?.ready.then(schedule); // redraw once Outfit is in
