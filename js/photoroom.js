// The Gemini room photos rebuilt as walkable 3D rooms (camera projection mapping).
// Each photo gets a proxy room (floor, ceiling, far wall, side walls) plus boxes for the big furniture, fitted to the
// photo's one-point perspective. Every surface is textured by projecting the photo from the "photo camera", so from
// that pose the 3D view IS the photo; walking and turning then shows real parallax. Window openings are cut out of the
// far wall and the view outside sits on its own plane 6 m further out.
// window.photoRoom: show(city, room), hide(), placeTaste(...) — driven by js/tastes.js.
import * as THREE from '../vendor/three.module.js';
import { subscribe, sessionNow } from './sync.js';
import { cameraYaw } from './state.js';
import { cameraPosition } from './navigation.js';

const EYE = 1.5;
// Photos, in % of the image: far wall corners (xl, xr, floor line yf, ceiling line yc), window openings in the far wall,
// and furniture boxes. A box is [x0, y0, x1, y1] of its front face; it stands on the floor at the depth its bottom edge
// gives, unless dist (metres from the photo camera) is set; depth is how far back it goes (- = towards the camera).
export const PHOTOS = {
  'paris-home': {
    vfov: 45, wall: { xl: 23.8, xr: 80.8, yf: 80, yc: 1 },
    windows: [[25.8, 8, 34.6, 74], [45.1, 5, 53.4, 66], [63.0, 8, 70.6, 74]],
    boxes: [
      { r: [42.4, 65.8, 58.2, 81.6], depth: .28 },                // walnut sideboard
      { r: [54.4, 49.5, 57.6, 66], dist: 5.9, depth: .2, lift: true }, // table lamp on it
      { r: [41, 84, 58.5, 92], dist: 3.4, depth: .7, lift: true },    // coffee tables
      { r: [26, 86, 74, 100], dist: 2.0, depth: -.9 },                // sofa back, foreground
    ],
  },
};

/* ---------- renderer on its own canvas, in the photo layer's place ---------- */
const canvas = document.createElement('canvas'); canvas.className = 'pr-canvas';
const css = document.createElement('style');
css.textContent = `.pr-canvas { position: fixed; inset: 0; width: 100%; height: 100%; z-index: 2; pointer-events: none; opacity: 0; transition: opacity 2.4s ease; }
.pr-canvas.on { opacity: 1; }`;
document.head.append(css); document.body.prepend(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // photo pixels pass straight through
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 4, .05, 200);
camera.rotation.order = 'YXZ';

const vert = `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const frag = `
uniform sampler2D map; uniform mat4 photoVP; uniform vec4 crop; uniform vec4 wins[4]; uniform int nWin; uniform float cut; uniform float fade;
varying vec3 vW;
void main() {
  vec4 c = photoVP * vec4(vW, 1.0);
  vec2 ndc = c.xy / max(c.w, 1e-4);
  if (c.w <= 0.0) ndc = vec2(0.0, -1.0);
  vec2 uv = clamp(ndc * 0.5 + 0.5, 0.0, 1.0);                // outside the photo: its edge colours carry on
  if (cut > 0.5) for (int i = 0; i < 4; i++) { if (i >= nWin) break; vec4 r = wins[i]; if (uv.x > r.x && uv.x < r.z && uv.y > r.y && uv.y < r.w) discard; }
  vec2 t = vec2(crop.x + uv.x * (crop.z - crop.x), crop.y + uv.y * (crop.w - crop.y));
  vec3 col = texture2D(map, t).rgb;
  // softly blur what the photo never saw (far outside its frame)
  vec2 out2 = abs(ndc) - 1.0; float o = clamp(max(out2.x, out2.y) * 2.0, 0.0, 1.0);
  if (o > 0.0) { vec3 b = vec3(0.0); for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) b += texture2D(map, t + vec2(float(i), float(j)) * 0.012).rgb; col = mix(col, b / 25.0, o); }
  gl_FragColor = vec4(col * fade, 1.0);
}`;

let room = null; // { key, group, photoCam, meshes, model, tex }
const loader = new THREE.TextureLoader();
const texCache = {};
const loadTex = src => texCache[src] || (texCache[src] = new Promise(res => loader.load(src, t => { t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; res(t); }, undefined, () => res(null))));

function buildRoom(key, tex, cropPct) {
  const P = PHOTOS[key]; if (!P) return null;
  const group = new THREE.Group();
  const iw = tex.image.width * (1 - (cropPct[1] + cropPct[3]) / 100), ih = tex.image.height * (1 - (cropPct[0] + cropPct[2]) / 100);
  const aspect = iw / ih, tanV = Math.tan(THREE.MathUtils.degToRad(P.vfov / 2)), tanH = tanV * aspect;
  const photoCam = new THREE.PerspectiveCamera(P.vfov, aspect, .05, 300); photoCam.position.set(0, EYE, 0); photoCam.updateMatrixWorld(); photoCam.updateProjectionMatrix();
  const photoVP = new THREE.Matrix4().multiplyMatrices(photoCam.projectionMatrix, photoCam.matrixWorldInverse);
  const U = x => x / 50 - 1, V = y => 1 - y / 50; // image % -> NDC
  const at = (x, y, Z) => new THREE.Vector3(U(x) * tanH * Z, EYE + V(y) * tanV * Z, -Z); // the point seen at (x, y), Z metres out
  const Df = EYE / (-V(P.wall.yf) * tanV), H = EYE + V(P.wall.yc) * tanV * Df;
  const xl = U(P.wall.xl) * tanH * Df, xr = U(P.wall.xr) * tanH * Df;
  const [ct, cr, cb, cl] = cropPct.map(v => v / 100);
  const crop = new THREE.Vector4(cl, cb, 1 - cr, 1 - ct); // texture uv rect of the used part (uv y up)
  const wins = Array.from({ length: 4 }, (_, i) => { const w = P.windows[i]; return w ? new THREE.Vector4(w[0] / 100, 1 - w[3] / 100, w[2] / 100, 1 - w[1] / 100) : new THREE.Vector4(); });
  const material = (cut = 0) => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide,
    uniforms: { map: { value: tex }, photoVP: { value: photoVP }, crop: { value: crop }, wins: { value: wins }, nWin: { value: P.windows.length }, cut: { value: cut }, fade: { value: 1 } } });
  const meshes = [];
  const quad = (a, b, c, d, mat) => { // corners in order around the face
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a.toArray(), ...b.toArray(), ...c.toArray(), ...a.toArray(), ...c.toArray(), ...d.toArray()], 3));
    g.computeVertexNormals(); const mesh = new THREE.Mesh(g, mat); group.add(mesh); meshes.push(mesh); return mesh;
  };
  const near = -1.5, far = -Df; // the room runs from behind the camera to the far wall
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const mat0 = material(0);
  quad(V3(xl, 0, near), V3(xr, 0, near), V3(xr, 0, far), V3(xl, 0, far), mat0);   // floor
  quad(V3(xl, H, near), V3(xl, H, far), V3(xr, H, far), V3(xr, H, near), mat0);   // ceiling
  quad(V3(xl, 0, near), V3(xl, 0, far), V3(xl, H, far), V3(xl, H, near), mat0);   // left wall
  quad(V3(xr, 0, far), V3(xr, 0, near), V3(xr, H, near), V3(xr, H, far), mat0);   // right wall
  quad(V3(xl, 0, far), V3(xr, 0, far), V3(xr, H, far), V3(xl, H, far), material(1)); // far wall, windows cut out
  quad(V3(xl, -H, near), V3(xr, -H, near), V3(xr, 2 * H, near), V3(xl, 2 * H, near), mat0); // behind the camera: edge colours
  // the view outside: 6 m beyond the window wall, same projection (so it lines up from the photo pose and slides as you move)
  const Do = Df + 6, k = Do / Df;
  quad(V3(xl * k * 1.4, -EYE * k, -Do), V3(xr * k * 1.4, -EYE * k, -Do), V3(xr * k * 1.4, (H - EYE) * k * 1.6 + EYE, -Do), V3(xl * k * 1.4, (H - EYE) * k * 1.6 + EYE, -Do), mat0).renderOrder = -1;
  // furniture boxes
  const solids = [];
  for (const b of P.boxes) {
    const [x0, y0, x1, y1] = b.r;
    const Z = b.dist || EYE / (-V(y1) * tanV);
    const tl = at(x0, y0, Z), tr = at(x1, y0, Z), br = at(x1, y1, Z), bl = at(x0, y1, Z);
    if (!b.lift) { bl.y = 0; br.y = 0; }
    const dz = b.depth || .3; const back = v => V3(v.x, v.y, v.z - dz);
    const m = mat0;
    quad(bl, br, tr, tl, m);                         // front
    quad(back(tl), tl, tr, back(tr), m);              // top
    quad(back(bl), bl, tl, back(tl), m);              // left side
    quad(br, back(br), back(tr), tr, m);              // right side
    solids.push({ x0: Math.min(tl.x, bl.x) - .25, x1: Math.max(tr.x, br.x) + .25, z0: Math.min(tl.z, tl.z - dz) - .25, z1: Math.max(tl.z, tl.z - dz) + .25 });
  }
  return { key, group, photoCam, meshes, solids, dims: { Df, H, xl, xr }, at, U, V, tanV, tanH, aspect, vfov: P.vfov, mats: [mat0] };
}

/* ---------- camera: starts at the photo pose; the joystick, look pad and turn buttons move it within limits ---------- */
let state = null, shown = false, targetPos = new THREE.Vector3(0, EYE, 0), targetYaw = 0, targetPitch = 0, idleT = 0, lastMove = 0;
const LIM = { yaw: THREE.MathUtils.degToRad(35), pitch: THREE.MathUtils.degToRad(10) };
function follow(s, now) {
  if (!room) return;
  const { Df, xl, xr } = room.dims;
  let dx = 0, dz = 0;
  if (s.position) {
    const baseline = cameraPosition({ ...s, position: null }, 0);
    dx = (s.position.x - baseline.x) * .8; dz = (s.position.z - baseline.z) * .8;
  }
  const maxX = (xr - xl) / 6, minZ = -Df * .6 + 1.5;
  dx = THREE.MathUtils.clamp(dx, -maxX, maxX); dz = THREE.MathUtils.clamp(dz, Math.max(minZ, -Df * .55), .8);
  for (const b of room.solids) if (dx > b.x0 && dx < b.x1 && dz < b.z1 && dz > b.z0) dz = b.z1; // stop at the furniture
  if (targetPos.x !== dx || targetPos.z !== dz) lastMove = now;
  targetPos.set(dx, EYE, dz);
  const yaw0 = cameraYaw({ ...s, position: null }, sessionNow() - 1e9) ?? 0; // the room's resting heading
  let yaw = (cameraYaw(s, sessionNow()) ?? 0) - (s.panStart ? 0 : 0);
  yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  targetYaw = THREE.MathUtils.clamp(yaw, -LIM.yaw, LIM.yaw);
  targetPitch = THREE.MathUtils.clamp((s.pitch || 0), -LIM.pitch, LIM.pitch);
  void yaw0;
}
let lastT = performance.now();
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (t - lastT) / 1000); lastT = t;
  if (!shown || !room) return;
  if (manual) manualStep(dt, t); else if (state) follow(state, t);
  const e = 1 - Math.exp(-dt * 2.6);
  // a slow idle drift so the room visibly breathes in 3D when nobody touches the controls
  idleT += dt; const idle = t - lastMove > 2500 ? 1 : 0;
  const drift = new THREE.Vector3(Math.sin(idleT * .21) * .28 * idle, Math.sin(idleT * .13) * .04 * idle, Math.sin(idleT * .17) * .25 * idle);
  camera.position.lerp(targetPos.clone().add(drift), e);
  camera.rotation.y += ((targetYaw + Math.sin(idleT * .11) * .05 * idle) - camera.rotation.y) * e;
  camera.rotation.x += (targetPitch - camera.rotation.x) * e;
  tick?.(t, dt);
  renderer.render(scene, camera);
}
let tick = null;
// test mode (room3d.html): keyboard and mouse drive the camera directly
let manual = false; const keys = {};
addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; if (e.key === 'p') { targetPos.set(0, EYE, 0); targetYaw = 0; targetPitch = 0; } });
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
let drag = null; addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; }); addEventListener('pointerup', () => { drag = null; });
addEventListener('pointermove', e => { if (!manual || !drag) return; targetYaw -= (e.clientX - drag[0]) * .004; targetPitch = THREE.MathUtils.clamp(targetPitch - (e.clientY - drag[1]) * .003, -.6, .6); drag = [e.clientX, e.clientY]; });
function manualStep(dt, t) {
  const f = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0), r = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
  if (f || r) { lastMove = t; const y = targetYaw; targetPos.x += (Math.cos(y) * r - Math.sin(y) * f) * dt * 1.6; targetPos.z += (-Math.sin(y) * r - Math.cos(y) * f) * dt * 1.6; }
  if (keys.q) targetYaw += dt; if (keys.e) targetYaw -= dt;
}
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // match the photo's horizontal field so the wall shows the whole photo width at the photo pose
  if (room) camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(room.tanH / camera.aspect));
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
requestAnimationFrame(frame);
subscribe(s => { state = s; });

/* ---------- public ---------- */
let want = null;
async function show(city, which = 'home', crop = [0, 0, 0, 0]) {
  const key = `${city}-${which}`;
  if (!PHOTOS[key]) { hide(); return false; }
  want = key;
  if (room?.key !== key) {
    const tex = await loadTex(`./assets/dream/${key}.jpg`); if (want !== key || !tex) return false;
    if (room) { scene.remove(room.group); room.group.traverse(o => o.geometry?.dispose()); }
    room = buildRoom(key, tex, crop); scene.add(room.group);
    camera.position.set(0, EYE, 0); camera.rotation.set(0, 0, 0); resize();
    window.photoRoom.room = room; window.photoRoom.onRoom?.(room);
  }
  shown = true; canvas.classList.add('on'); return true;
}
function hide() { want = null; shown = false; canvas.classList.remove('on'); }
window.photoRoom = Object.assign(window.photoRoom || {}, { show, hide, manual: on => { manual = on; }, has: (city, which = 'home') => Boolean(PHOTOS[`${city}-${which}`]), THREE, scene, camera, renderer, setTick: f => { tick = f; }, get room() { return room; }, set room(v) {} });
