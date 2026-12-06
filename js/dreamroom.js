// One 3D living room, laid out like the Gemini reference photos, the same in every city; only its parts change per city
// (walls, floor, windows and the view, furniture style, lamps, mood). The teammate's joystick and look pad still drive
// the shared position; js/dreamspace.js maps it into this room. Christmas decorations and the movie-night projector
// are identical in every city. The visitor's tastes become real objects:
// the painting on the canvas, the film poster, the record and its sleeve on the turntable, the book on the shelf.
// window.dreamRoom: show(city), hide(). Test page: room3d.html?city=paris
import * as THREE from '../vendor/three.module.js';
import { CylindricalProjection, useCylindrical } from './cylindrical.js';
import { subscribe, sessionNow } from './sync.js';
import { cameraYaw } from './state.js';
document.fonts?.load('400 40px "Instrument Serif"'); document.fonts?.load('400 20px Outfit'); // warm the two typefaces before any canvas text is drawn
import { cameraPosition } from './navigation.js';
import { DS, toDream } from './dreamspace.js';
import { nightCity } from './nightcity.js';

const HOUSE = 'condo', X0 = DS.X0, X1 = DS.X1, Z0 = DS.Z0, Z1 = DS.Z1, W = X1 - X0, D = Z1 - Z0, ZC = (Z0 + Z1) / 2;
const EYE = 1.5; // photo camera height

/* ---------- renderer ---------- */
const canvas = document.createElement('canvas'); canvas.className = 'dr-canvas';
const style = document.createElement('style');
style.textContent = `.dr-canvas { position: fixed; inset: 0; width: 100%; height: 100%; z-index: 2; pointer-events: none; opacity: 0; transition: opacity 2.4s ease; } .dr-canvas.on { opacity: 1; }`;
document.head.append(style); document.body.prepend(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#d9dde3');
const camera = new THREE.PerspectiveCamera(38, 4, .08, 3200); camera.rotation.order = 'YXZ';
const projectionMode = new URLSearchParams(location.search).get('projection');
const hasHDRTargets = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
const drawingBuffer = new THREE.Vector2();
let cylinder;
let cylindrical;
const hemi = new THREE.HemisphereLight('#fff6e8', '#9c8670', 1.4);
const sun = new THREE.DirectionalLight('#ffe2b8', 3.2); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 8, bottom: -8, near: 1, far: 40 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
const sunTarget = new THREE.Object3D(); scene.add(sunTarget); sun.target = sunTarget;
const bounce = new THREE.DirectionalLight('#fff0dc', .5); bounce.position.set(0, 3, 6);
scene.add(hemi, sun, bounce);

/* ---------- painted surfaces ---------- */
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const maxAniso = renderer.capabilities.getMaxAnisotropy();
const canvasTex = (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, maxAniso); return t; };
const shade = (hex, k) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); };
const pick = a => a[(rnd() * a.length) | 0];
const PAINT = {
  herringbone: (cols, gap = 'rgba(0,0,0,.28)') => (x, w, h) => {
    x.fillStyle = cols[0]; x.fillRect(0, 0, w, h);
    const L = w / 4, T = L / 4; x.save(); x.translate(w / 2, h / 2); x.rotate(Math.PI / 4);
    for (let i = -14; i < 14; i++) for (let j = -14; j < 14; j++) {
      const bx = i * T * 2, by = j * L + i * T * 2;
      for (const [px, py, pw, ph] of [[bx, by, L, T], [bx + L - T, by + T, T, L]]) {
        x.fillStyle = shade(pick(cols), (rnd() - .5) * .07); x.fillRect(px, py, pw, ph);
        for (let k = 0; k < 6; k++) { x.fillStyle = `rgba(0,0,0,${rnd() * .06})`; const o = rnd(); pw > ph ? x.fillRect(px, py + o * ph, pw, 1) : x.fillRect(px + o * pw, py, 1, ph); }
        x.strokeStyle = gap; x.lineWidth = 1.4; x.strokeRect(px, py, pw, ph);
      }
    }
    x.restore();
  },
  planks: cols => (x, w, h) => {
    const n = 8, ph = h / n;
    for (let r = 0; r < n; r++) { let px = -rnd() * w * .5;
      while (px < w) { const pw = w * (.35 + rnd() * .4); x.fillStyle = shade(pick(cols), (rnd() - .5) * .07); x.fillRect(px, r * ph, pw, ph);
        for (let k = 0; k < 14; k++) { x.fillStyle = `rgba(0,0,0,${rnd() * .07})`; x.fillRect(px, r * ph + rnd() * ph, pw, 1); }
        x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(px, r * ph, 2, ph); px += pw; }
      x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, r * ph, w, 1.5); }
  },
  tiles: (cols, painted = .16) => (x, w, h) => {
    const n = 6, s = w / n; x.fillStyle = '#d6c5ad'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const px = i * s + 3, py = j * s + 3, ps = s - 6;
      if (rnd() < painted) { x.fillStyle = '#efe7d4'; x.fillRect(px, py, ps, ps); x.strokeStyle = '#3c6d8f'; x.lineWidth = s * .05; x.beginPath(); x.arc(px + ps / 2, py + ps / 2, ps * .3, 0, 7); x.stroke();
        x.fillStyle = '#d9a33a'; for (const [a, b] of [[.15, .15], [.85, .15], [.15, .85], [.85, .85]]) { x.beginPath(); x.arc(px + ps * a, py + ps * b, ps * .09, 0, 7); x.fill(); } }
      else { x.fillStyle = shade(pick(cols), (rnd() - .5) * .09); x.fillRect(px, py, ps, ps); }
      for (let k = 0; k < 24; k++) { x.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd() * .06})`; x.beginPath(); x.arc(px + rnd() * ps, py + rnd() * ps, rnd() * s * .08, 0, 7); x.fill(); } }
  },
  plain: col => (x, w, h) => { x.fillStyle = col; x.fillRect(0, 0, w, h); for (let k = 0; k < 3000; k++) { x.fillStyle = `rgba(0,0,0,${rnd() * .025})`; x.fillRect(rnd() * w, rnd() * h, 2, 2); } },
  concrete: col => (x, w, h) => {
    x.fillStyle = col; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 9000; k++) { x.fillStyle = rnd() < .5 ? `rgba(0,0,0,${rnd() * .07})` : `rgba(255,255,255,${rnd() * .06})`; x.beginPath(); x.arc(rnd() * w, rnd() * h, rnd() * 3, 0, 7); x.fill(); }
    for (let k = 0; k < 50; k++) { x.fillStyle = `rgba(0,0,0,${rnd() * .05})`; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 20 + rnd() * 80, 10 + rnd() * 40, rnd() * 3, 0, 7); x.fill(); }
    x.strokeStyle = 'rgba(0,0,0,.09)'; x.lineWidth = 2; for (let y = h / 4; y < h; y += h / 4) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = 'rgba(40,36,32,.55)'; x.beginPath(); x.arc((i + .5) * w / 4, (j + .5) * h / 4, 5, 0, 7); x.fill(); }
  },
  plaster: col => (x, w, h) => {
    x.fillStyle = col; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 220; k++) { x.fillStyle = `rgba(${rnd() < .6 ? '160,125,90' : '255,255,255'},${rnd() * .04})`; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 90, 8 + rnd() * 60, rnd() * 3, 0, 7); x.fill(); }
    for (let k = 0; k < 7000; k++) { x.fillStyle = `rgba(0,0,0,${rnd() * .05})`; x.fillRect(rnd() * w, rnd() * h, 2, 2); }
  },
  walnutPanel: col => (x, w, h) => { // vertical walnut boards (New York)
    for (let i = 0; i < 8; i++) { x.fillStyle = shade(col, (rnd() - .5) * .05); x.fillRect(i * w / 8, 0, w / 8, h); for (let k = 0; k < 60; k++) { x.fillStyle = `rgba(0,0,0,${rnd() * .08})`; x.fillRect(i * w / 8 + rnd() * w / 8, 0, 1, h); } x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(i * w / 8, 0, 2, h); }
  },
  fabric: col => (x, w, h) => { x.fillStyle = col; x.fillRect(0, 0, w, h); for (let k = 0; k < 6000; k++) { x.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd() * .05})`; x.fillRect(rnd() * w, rnd() * h, 1, 3); } },
};

/* ---------- the four cities: same rooms, their own parts ---------- */
const THEMES = {
  paris: {
    H: 3.3, wall: PAINT.plain('#ddcdb6'), floor: PAINT.herringbone(['#9c6a3e', '#8d5f34', '#a87a4c', '#946437']), floorScale: 2.4, ceiling: '#c9b9a2',
    mouldings: true, windows: 'french', frame: '#e2d6c4', views: { living: ['paris-side', 'paris-view', 'paris-side'], other: 'paris-side' },
    wood: '#5b3b27', sofa: '#7e4f3c', cushions: ['#b5843f', '#8c2f2b'], rug: '#b9a184', metal: '#c9a96a', shelf: '#d8c8b0', shelfWood: '#a87a4a',
    light: { exposure: 1.12, sun: '#ffd8a6', hemi: ['#fff3e2', '#a88c70'] }, lamp: 'table', pendant: 'none', plant: true, curtains: '#efe7da',
  },
  ny: {
    H: 3.5, wall: PAINT.plain('#d9cab5'), accent: PAINT.walnutPanel('#3d2a1e'), floor: PAINT.herringbone(['#4b3527', '#3e2c20', '#57402d', '#46311f'], 'rgba(0,0,0,.4)'), floorScale: 2.4, ceiling: '#a8977f',
    windows: 'steel', frame: '#141414', views: { living: ['ny-view'], other: 'ny-view' }, glassWall: true,
    wood: '#3a281d', sofa: '#8a4f36', cushions: ['#c9a46a', '#5a2e22'], rug: '#9c8a74', metal: '#b08a5a', shelf: '#2e2018', shelfWood: '#2e2018', shelfLight: true,
    light: { exposure: 1.0, sun: '#c9d6ff', hemi: ['#c8d2ec', '#5a4a3c'] }, lamp: 'mushroom', pendant: 'none', plant: false, curtains: null,
  },
  tokyo: {
    H: 2.9, wall: PAINT.concrete('#bbb4a8'), floor: PAINT.planks(['#8f5e35', '#9c6a3d', '#83552f', '#a57345']), floorScale: 2.8, ceiling: '#b3a084',
    windows: 'shoji', frame: '#7a4d2c', views: { living: ['tokyo-view'], other: 'tokyo-view' }, glassWall: true,
    wood: '#1f1d1b', sofa: '#5e5236', cushions: ['#a8642f', '#c9a46a'], rug: '#a48a62', metal: '#7a4d2c', shelf: '#6e4526', shelfWood: '#6e4526', lowFurniture: true,
    light: { exposure: 1.12, sun: '#ffcb85', hemi: ['#ffe6c2', '#7a5a40'] }, lamp: 'paper', pendant: 'lantern', plant: 'bonsai', curtains: null,
  },
  amalfi: {
    H: 3.2, wall: PAINT.plaster('#dccab0'), floor: PAINT.tiles(['#b0623e', '#a65a37', '#ba6d47', '#9e5532']), floorScale: 1.9, ceiling: '#c8b394',
    windows: 'arch', frame: '#8a5f38', views: { living: ['amalfi-view'], other: 'amalfi-view' },
    wood: '#b9a283', sofa: '#a86f45', cushions: ['#e0a92e', '#4f8f8a'], rug: '#b59a72', metal: '#a37a4a', shelf: '#d4c2a6', shelfWood: '#a88c66',
    light: { exposure: 1.2, sun: '#fff1d0', hemi: ['#fff7e8', '#b88c66'] }, lamp: 'table', pendant: 'none', plant: true, curtains: '#f1ece2',
  },
};

/* ---------- building ---------- */
const views = {};
const viewTex = name => views[name] || (views[name] = (() => { const t = new THREE.TextureLoader().load(`./assets/dream/views/${name}.jpg`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })());
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .75, envMapIntensity: .45, ...o });
// soft environment reflections: a warm room with a bright window band, prefiltered once
{ const eq = canvasTex(512, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fbf6ee'); g.addColorStop(.48, '#e9dfd0'); g.addColorStop(.52, '#b9a58c'); g.addColorStop(1, '#6e5a46'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#ffffff'; x.fillRect(w * .2, h * .22, w * .1, h * .3); x.fillStyle = '#fff1dc'; x.fillRect(w * .62, h * .3, w * .05, h * .1); });
  eq.mapping = THREE.EquirectangularReflectionMapping; const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(eq).texture; pm.dispose(); }
let home = null, theme = null, cityNow = null, lamps = [], viewMats = [], spin = [], slots = {};
function add(mesh, parent = home) { mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh; }
const box = (mat, w, h, d, x, y, z, parent) => { const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), parent); m.position.set(x, y, z); return m; };
const cyl = (mat, rt, rb, h, x, y, z, seg = 24, parent) => { const m = add(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat), parent); m.position.set(x, y, z); return m; };
const texMat = (paint, w, h, scale, o = {}) => { const t = canvasTex(512, 512, paint); t.repeat.set(w / scale[0], h / scale[1]); return std('#ffffff', { map: t, ...o }); };
const lamp = (x, y, z, power = 6, color = '#ffc98a', dist = 6) => { const l = new THREE.PointLight(color, power, dist, 1.8); l.position.set(x, y, z); home.add(l); lamps.push(l); return l; };

function wallSeg(T, x0, x1, y0, y1, z, alongX = true, paint = T.wall) { // a wall piece with its texture at true scale
  const len = alongX ? x1 - x0 : z[1] - z[0]; if (len < .01 || y1 - y0 < .01) return;
  const mat = texMat(paint, len, y1 - y0, [2, 2], { roughness: .92 });
  if (alongX) box(mat, len, y1 - y0, .2, (x0 + x1) / 2, (y0 + y1) / 2, z);
  else box(mat, .2, y1 - y0, len, x0, (y0 + y1) / 2, (z[0] + z[1]) / 2);
}
function mouldings(T, x0, x1, z, H, alongX = true) { // Paris: panel frames, chair rail, skirting, cornice
  const mat = std('#f6f1ea', { roughness: .6 }); const len = alongX ? x1 - x0 : z[1] - z[0]; if (len < .6) return;
  const place = (w, h, d, a, y) => alongX ? box(mat, w, h, d, a, y, z + (z < 0 ? .11 : -.11)) : box(mat, d, h, w, x0 + (x0 < 0 ? .11 : -.11), y, a);
  const c = alongX ? (x0 + x1) / 2 : (z[0] + z[1]) / 2;
  place(len, .14, .03, c, .07); place(len, .05, .03, c, .95); place(len, .16, .06, c, H - .1);
  const n = Math.max(1, Math.round(len / 1.4)), pw = len / n;
  for (let i = 0; i < n; i++) { const pc = c - len / 2 + pw * (i + .5);
    for (const [y0, y1] of [[.2, .82], [1.12, H - .45]]) { const hgt = y1 - y0, wid = pw - .3;
      place(wid, .03, .02, pc, y0); place(wid, .03, .02, pc, y1);
      for (const s of [-1, 1]) alongX ? box(mat, .03, hgt, .02, pc + s * wid / 2, (y0 + y1) / 2, z + (z < 0 ? .11 : -.11)) : box(mat, .02, hgt, .03, x0 + (x0 < 0 ? .11 : -.11), (y0 + y1) / 2, pc + s * wid / 2); } }
}

function build(city) {
  if (home) { scene.remove(home); home.traverse(o => { o.geometry?.dispose(); }); }
  home = new THREE.Group(); scene.add(home); lamps = []; viewMats = []; spin = []; slots = {}; fairy = { pos: [], col: [], phase: [], size: [] }; fairyMat = null; flames = []; halos = [];
  const T = theme = THEMES[city]; cityNow = city; seed = 11;
  const H = T.H;
  // floor and ceiling
  const fl = canvasTex(1024, 1024, T.floor); fl.repeat.set(W / T.floorScale, D / T.floorScale);
  const floor = add(new THREE.Mesh(new THREE.PlaneGeometry(W, D), std('#fff', { map: fl, roughness: .45, envMapIntensity: .7 }))); floor.rotation.x = -Math.PI / 2; floor.position.z = ZC; floor.castShadow = false;
  const ceil = add(new THREE.Mesh(new THREE.PlaneGeometry(W, D), std(T.ceiling, { roughness: .95 }))); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, ZC);
  // the window wall (back, z = Z0), arranged as in the photos
  const v = T.views.living;
  const openings = T.glassWall ? [{ x0: -2.9, x1: 2.9, y0: .3, y1: H - .25, view: v[0], main: true }]
    : T.windows === 'arch' ? [{ x0: -.95, x1: .95, y0: 0, y1: H - .5, view: v[0], arch: true, main: true }]
    : [{ x0: -2.35, x1: -1.45, y0: .1, y1: H - .6, view: v[0] }, { x0: -.8, x1: .8, y0: .1, y1: H - .45, view: v[1], main: true }, { x0: 1.45, x1: 2.35, y0: .1, y1: H - .6, view: v[2] }];
  slots.windows = openings;
  let x = X0;
  const frameMat = std(T.frame, { roughness: .5, metalness: T.windows === 'steel' ? .5 : 0 });
  for (const o of openings) {
    wallSeg(T, x, o.x0, 0, H, Z0); wallSeg(T, o.x0, o.x1, 0, o.y0, Z0); wallSeg(T, o.x0, o.x1, o.y1, H, Z0);
    if (T.mouldings) mouldings(T, x, o.x0, Z0, H);
    x = o.x1;
    const ow = o.x1 - o.x0, oh = o.y1 - o.y0, oc = (o.x0 + o.x1) / 2, oy = o.y0 + oh / 2;
    for (const s of [-1, 1]) box(frameMat, .08, oh, .24, oc + s * ow / 2, oy, Z0);
    box(frameMat, ow + .16, .08, .24, oc, o.y1, Z0); box(frameMat, ow + .16, .05, .3, oc, o.y0 + .02, Z0 + .02);
    if (T.windows === 'french') { box(frameMat, .05, oh, .06, oc, oy, Z0 - .04); box(frameMat, ow, .045, .06, oc, o.y0 + oh * .8, Z0 - .04); }
    if (T.windows === 'steel' || T.windows === 'shoji') { // mullion grid
      const nx = Math.round(ow / (T.windows === 'shoji' ? .55 : 1.1)), ny = T.windows === 'shoji' ? 6 : 3, t = T.windows === 'shoji' ? .035 : .05;
      for (let i = 1; i < nx; i++) box(frameMat, t, oh, .05, o.x0 + i * ow / nx, oy, Z0 - .03);
      for (let j = 1; j < ny; j++) box(frameMat, ow, t, .05, oc, o.y0 + j * oh / ny, Z0 - .03);
    }
    const out = o.main ? 6.6 : 7.4, k = (out + 5.6) / 5.6;
    // (the photo views are replaced by the 3D night city below)
    if (T.windows === 'french' || T.windows === 'arch') { // a balcony rail just outside
      const rail = std('#2b2a28', { roughness: .4, metalness: .6 });
      for (let i = 0; i <= Math.round(ow / .11); i++) box(rail, .018, .95, .018, o.x0 + i * .11, .475, Z0 - .55);
      box(rail, ow, .035, .04, oc, .95, Z0 - .55); box(std('#d9d2c4'), ow + .4, .06, .7, oc, -.03, Z0 - .45);
    }
    if (T.curtains) for (const s of [-1, 1]) { // sheer curtains at both sides
      const cm = std(T.curtains, { roughness: 1, transparent: true, opacity: .88, side: THREE.DoubleSide });
      for (let i = 0; i < 5; i++) box(cm, .11, H - .2, .05, oc + s * (ow / 2 + .1 + i * .065), (H - .2) / 2, Z0 + .22 + (i % 2) * .04);
    }
  }
  wallSeg(T, x, X1, 0, H, Z0); if (T.mouldings) mouldings(T, x, X1, Z0, H);
  // front wall (the projection wall) and the two side walls
  wallSeg(T, X0, X1, 0, H, Z1); if (T.mouldings) mouldings(T, X0, X1, Z1, H);
  for (const xe of [X0, X1]) { wallSeg(T, xe, xe, 0, H, [Z0, Z1], false, T.accent && xe > 0 ? T.accent : T.wall); if (T.mouldings) mouldings(T, xe, xe, [Z0, Z1], H, false); }
  // a closed panel door on the right wall, near the window wall, as in the photos
  const dm = std(T.frame === '#141414' ? '#2a211b' : T.frame, { roughness: .5 }), dz = -2.3;
  for (const s of [-1, 1]) box(dm, .08, 2.3, .09, X1 - .12, 1.15, dz + s * .5); box(dm, .08, .09, 1.09, X1 - .12, 2.3, dz);
  box(std(T.windows === 'shoji' ? '#c9a77c' : shade(T.ceiling, -.02), { roughness: .55 }), .05, 2.25, .92, X1 - .13, 1.125, dz);
  cyl(std('#c9a96a', { metalness: .8, roughness: .3 }), .02, .02, .1, X1 - .18, 1.05, dz + .35).rotation.z = Math.PI / 2;
  // the city outside, in 3D and at night
  outside = nightCity(THREE, city, { z: Z0 }); home.add(outside.group);
  scene.fog = new THREE.Fog(...({ paris: ['#3a3a5e', 90, 800], ny: ['#2a3c66', 200, 1700], tokyo: ['#3a3a5a', 70, 800], amalfi: ['#1a2648', 400, 4000] })[city]);
  living(T); projector(T); christmas(T); extras(T); fairyPoints();
  glowMats = []; envMats = []; home.traverse(o => { const m = o.material; if (m?.isMeshStandardMaterial && !envMats.includes(m)) { m.userData.env = m.envMapIntensity; envMats.push(m); } if (m?.emissiveIntensity > 0 && !m.userData.own && !glowMats.includes(m)) { m.userData.base = m.emissiveIntensity; glowMats.push(m); } });
  storyApplied = {}; lastRoomK = -1;
  applyTime('night', true);
  renderer.shadowMap.needsUpdate = true;
}

let fairy = null, fairyMat = null, flames = [], proj = null, outside = null;
const blobTex = canvasTex(128, 128, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(.55, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
function blob(x, z, w, d, o = .45) { // soft contact shadow under furniture (reads like ambient occlusion)
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: o, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, .012, z); m.renderOrder = 1; home.add(m); return m;
}
function living(T) {
  const H = T.H, wood = std(T.wood, { roughness: .42 }), fabric = std('#fff', { map: canvasTex(256, 256, PAINT.fabric(T.sofa)), roughness: .95 });
  // sideboard under the middle window, turntable, lamp
  const sbH = T.lowFurniture ? .5 : .74, sbW = T.lowFurniture ? 3 : 2.2, sbZ = Z0 + .38;
  box(wood, sbW, sbH - .1, .5, 0, .1 + (sbH - .1) / 2, sbZ);
  box(std(shade(T.wood, -.05), { roughness: .3 }), sbW + .02, .03, .52, 0, sbH, sbZ);
  for (let i = 1; i < 4; i++) box(std(shade(T.wood, -.1)), .01, sbH - .2, .01, -sbW / 2 + i * sbW / 4, .1 + (sbH - .1) / 2, sbZ + .251);
  if (!T.lowFurniture) for (const s of [-1, 1]) for (const t of [-1, 1]) box(std('#1d1a18', { metalness: .5, roughness: .4 }), .03, .1, .03, s * (sbW / 2 - .1), .05, sbZ + t * .2);
  blob(0, sbZ + .05, sbW + .5, 1.0, .5);
  const tt = new THREE.Group(); tt.position.set(-.25, sbH, sbZ); home.add(tt);
  box(std('#2b2522', { roughness: .4 }), .46, .09, .36, 0, .045, 0, tt); box(std('#d8d4cc', { metalness: .6, roughness: .3 }), .46, .01, .36, 0, .095, 0, tt);
  const platter = new THREE.Group(); platter.position.set(-.04, .105, 0); tt.add(platter);
  add(new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, .012, 48), std('#111', { roughness: .35 })), platter);
  for (let r = .06; r < .15; r += .012) { const g = add(new THREE.Mesh(new THREE.TorusGeometry(r, .0008, 4, 64), std('#2a2a2a', { roughness: .2 })), platter); g.rotation.x = Math.PI / 2; g.position.y = .007; }
  spin.push(platter); slots.label = { parent: platter, size: .1, y: .0075 };
  box(std('#c9c4bb', { metalness: .8, roughness: .25 }), .015, .015, .2, .17, .13, .05, tt).rotation.y = .5;
  slots.sleeve = { pos: new THREE.Vector3(.38, sbH + .16, sbZ - .13), rot: [-.12, 0, 0], size: .31 };
  // a few records leaning at the left end, and two books
  for (let i = 0; i < 2; i++) box(std(['#e9e2d4', '#7b5b45'][i], { roughness: .8 }), .32, .025, .24, -.85, sbH + .013 + i * .026, sbZ);
  // lamp
  if (T.lamp === 'table') { cyl(std('#ece2cf', { roughness: .4 }), .07, .1, .34, .8, sbH + .17, sbZ); const s = cyl(std('#fff4dd', { emissive: '#ffcf8f', emissiveIntensity: .7, roughness: 1, side: THREE.DoubleSide }), .14, .21, .26, .8, sbH + .47, sbZ); s.castShadow = false; lamp(.8, sbH + .5, sbZ + .25, 4); }
  if (T.lamp === 'mushroom') { cyl(std('#7a5530', { roughness: .25 }), .06, .09, .34, .8, sbH + .17, sbZ); const s = add(new THREE.Mesh(new THREE.SphereGeometry(.24, 32, 12, 0, 7, 0, Math.PI / 2), std('#fff1d6', { emissive: '#ffc77a', emissiveIntensity: 1.2 }))); s.position.set(.8, sbH + .34, sbZ); s.castShadow = false; lamp(.8, sbH + .3, sbZ + .3, 4); }
  if (T.lamp === 'paper') { const s = cyl(std('#fff3dc', { emissive: '#ffcf8a', emissiveIntensity: .9, roughness: 1 }), .2, .2, .45, 1.2, sbH + .26, sbZ); s.castShadow = false; lamp(1.2, sbH + .3, sbZ + .3, 4); }
  if (false && T.pendant === 'lantern') { /* the chandelier hangs in every city now */ const s = add(new THREE.Mesh(new THREE.SphereGeometry(.45, 32, 20), std('#fff1d6', { emissive: '#ffc77a', emissiveIntensity: 1.1, roughness: 1 }))); s.position.set(0, H - .7, -1.2); s.castShadow = false; cyl(std('#333'), .005, .005, .25, 0, H - .12, -1.2); lamp(0, H - .9, -1.2, 6, '#ffc98a', 8); }
  if (T.plant === 'bonsai') { cyl(std('#3b3d40', { roughness: .4 }), .22, .18, .14, .6, sbH + .07, sbZ); for (let i = 0; i < 6; i++) { const b = add(new THREE.Mesh(new THREE.SphereGeometry(.16, 10, 8), std('#3f5a2c'))); b.position.set(.6 + Math.sin(i * 2.1) * .2, sbH + .35 + (i % 3) * .1, sbZ + Math.cos(i * 2.1) * .1); b.scale.set(1.3, .5, 1); } }
  // sofa (its back to the camera, as in the photos), coffee tables, rug
  const sz = .95, sw = T.lowFurniture ? 2.4 : 2.8, low = T.lowFurniture ? .7 : 1;
  box(fabric, sw, .42 * low, .95, 0, .21 * low + .06, sz); box(fabric, sw, .34 * low, .22, 0, .42 * low + .17 * low, sz + .38);
  for (const s of [-1, 1]) box(fabric, .2, .3 * low + .15, .95, s * (sw / 2 - .1), (.3 * low + .15) / 2 + .2 * low, sz);
  for (let i = 0; i < 3; i++) box(fabric, sw / 3 - .06, .12, .7, -sw / 3 + i * sw / 3, .48 * low + .06, sz - .06);
  T.cushions.forEach((col, i) => { const c = box(std(col, { roughness: 1 }), .42, .38, .13, (i ? 1 : -1) * (sw / 2 - .45), .55 * low + .2, sz + .2); c.rotation.z = (i ? -1 : 1) * .18; c.rotation.x = -.2; });
  for (const [i, col] of [[0, T.cushions[1]], [1, T.cushions[0]]]) { const c = box(std(col, { roughness: 1 }), .38, .34, .12, (i ? .45 : -.5), .55 * low + .17, sz + .16); c.rotation.z = i ? -.1 : .12; c.rotation.x = -.25; }
  const throwM = std('#fff', { map: canvasTex(128, 128, PAINT.fabric(shade(T.rug, -.12))), roughness: 1 }); box(throwM, .5, .03, .75, sw / 2 - .35, .48 * low + .14, sz - .05).rotation.z = .05;
  if (!T.lowFurniture) for (const s of [-1, 1]) for (const t of [-1, 1]) box(std('#2a221c'), .05, .06, .05, s * (sw / 2 - .1), .03, sz + t * .4);
  blob(0, sz, sw + .4, 1.4, .55);
  const rugM = std('#fff', { map: canvasTex(256, 256, PAINT.fabric(T.rug)), roughness: 1 }); const rug = box(rugM, 3.4, .015, 2.5, 0, .008, .05); rug.castShadow = false;
  const tz = -.2;
  if (T.lowFurniture) { box(std('#3a2a1c', { roughness: .4 }), 1.1, .3, .65, 0, .15, tz); blob(0, tz, 1.5, 1.0, .5); }
  else { for (const [x, r] of [[-.35, .45], [.38, .38]]) { cyl(std('#151515', { roughness: .15, metalness: .3 }), r, r, .03, x, .42, tz + (x > 0 ? .2 : 0), 48); cyl(std('#151515', { metalness: .6 }), .03, .03, .41, x, .2, tz + (x > 0 ? .2 : 0)); blob(x, tz + (x > 0 ? .2 : 0), r * 2.6, r * 2.6, .45); } }
  const topY = T.lowFurniture ? .3 : .435;
  // books and flowers on the table, as in the photos
  box(std('#d8cdb9'), .3, .04, .22, -.45, topY + .02, tz + .05); box(std('#3f5664'), .26, .03, .2, -.45, topY + .055, tz + .05);
  cyl(std('#f4f0e6', { transparent: true, opacity: .55, roughness: .05 }), .06, .05, .24, .45, topY + .12, tz + .22);
  for (let i = 0; i < 9; i++) { const f = add(new THREE.Mesh(new THREE.SphereGeometry(.055, 10, 8), std(i % 3 ? '#f7f2ea' : '#efe3d3', { roughness: .9 }))); f.position.set(.45 + Math.sin(i * 2.4) * .09, topY + .3 + (i % 3) * .03, tz + .22 + Math.cos(i * 2.4) * .09); }
  // side table with a lamp at the left of the sofa, floor lamp at the right
  cyl(wood, .22, .22, .03, -2.0, .55, .45); cyl(std('#2a221c'), .03, .03, .54, -2.0, .27, .45); blob(-2.0, .45, .7, .7, .4);
  box(std('#8a3f3a'), .16, .03, .12, -1.88, .58, .55);
  cyl(std('#2a2a2a', { metalness: .6, roughness: .4 }), .015, .015, 1.5, 2.6, .75, 1.7); cyl(std('#2a2a2a'), .16, .18, .02, 2.6, .01, 1.7);
  { const s = cyl(std('#fff4dd', { emissive: '#ffcf8f', emissiveIntensity: .6, roughness: 1, side: THREE.DoubleSide }), .16, .22, .3, 2.6, 1.55, 1.7); s.castShadow = false; lamp(2.6, 1.35, 1.7, 3, '#ffc98a', 4.5); }
  // the canvas on the left wall
  const artZ = -.5, ax = X0 + .12;
  box(std(T.metal === '#7a4d2c' ? '#6e4526' : '#a8865a', { roughness: .5, metalness: .2 }), .05, 1.24, 1.74, ax, 1.75, artZ);
  slots.art = { pos: new THREE.Vector3(ax + .03, 1.75, artZ), rot: [0, Math.PI / 2, 0], w: 1.62, h: 1.12 };
  { const blank = add(new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.12), std('#eee8dd', { roughness: 1 }))); blank.position.set(ax + .027, 1.75, artZ); blank.rotation.y = Math.PI / 2; }
  // the bookshelf on the right wall
  const shM = std(T.shelfWood, { roughness: .55 }), bx = X1 - .3, shZ = -.6, shH = Math.min(2.5, H - .4), shW = 2.2;
  box(shM, .4, shH, .04, bx, shH / 2, shZ - shW / 2); box(shM, .4, shH, .04, bx, shH / 2, shZ + shW / 2); box(std(T.shelf, { roughness: .8 }), .03, shH, shW, X1 - .12, shH / 2, shZ);
  box(shM, .42, .5, shW, bx, .25, shZ); // closed cabinet base, as in the photos
  const levels = 5; for (let i = 0; i <= levels; i++) { box(shM, .4, .035, shW, bx, i * shH / levels + .02, shZ); if (T.shelfLight && i > 0) { const l = box(std('#ffd9a0', { emissive: '#ffb860', emissiveIntensity: 1.3 }), .02, .01, shW - .1, bx - .12, i * shH / levels - .01, shZ); l.castShadow = false; } }
  if (T.shelfLight) lamp(bx - .3, shH * .6, shZ, 2.5, '#ffbe73', 3);
  blob(bx, shZ, .9, shW + .3, .4);
  const spineCols = ['#7d5a44', '#3f5664', '#a8875a', '#5a6b4b', '#8a3f3a', '#d8cbb3'];
  for (let i = 1; i < levels; i++) { if (i === 2) continue; let zz = shZ - shW / 2 + .1 + rnd() * .3; const y = i * shH / levels + .04;
    while (zz < shZ + shW / 2 - .3) { const n = 3 + (rnd() * 6 | 0); for (let k = 0; k < n; k++) { const h = .22 + rnd() * .1; box(std(pick(spineCols), { roughness: .8 }), .2, h, .035, bx, y + h / 2, zz); zz += .04; } zz += .25 + rnd() * .4;
      if (rnd() < .6) { cyl(std(pick(['#d9cfc0', '#8a7a68', '#556070']), { roughness: .5 }), .06, .07, .16, bx, y + .08, zz); zz += .2; } } }
  const bookY = 2 * shH / levels + .04;
  slots.book = { pos: new THREE.Vector3(bx + .07, bookY, shZ - .35), rot: [0, -Math.PI / 2 + .25, 0], w: .24, h: .36, spinesAt: new THREE.Vector3(bx, bookY, shZ - .05), shelfTop: shH, x: bx, z: shZ, w2: shW };
  // plants
  if (T.plant === true) plantPot(-1.15, Z0 + .4, .9);
  plantPot(X1 - .45, 1.9, 1.15);
}
function plantPot(x, z, s = 1) {
  cyl(std('#d4c7b3', { roughness: .6 }), .18 * s, .14 * s, .34 * s, x, .17 * s, z);
  for (let i = 0; i < 14; i++) { const a = i * 2.4, l = add(new THREE.Mesh(new THREE.SphereGeometry(.13 * s, 8, 6), std(i % 2 ? '#4f6b3d' : '#6b8a4f', { roughness: .8 }))); l.position.set(x + Math.sin(a) * .2 * s, (.45 + (i % 5) * .11) * s, z + Math.cos(a) * .2 * s); l.scale.set(1, .5, 1.6); l.rotation.y = a; }
  blob(x, z, .7 * s, .7 * s, .4);
}

/* ---------- movie night: a ceiling projector and the front wall as its screen ---------- */
function projector(T) {
  const H = T.H, sh = Math.min(1.8, H - 1.1), sw = sh * 16 / 9, sy = .95 + sh / 2, sz = Z1 - .11;
  const lens = new THREE.Vector3(0, H - .32, .5);
  const body = new THREE.Group(); body.position.set(0, H - .3, .62); home.add(body);
  box(std('#f2f0ec', { roughness: .4 }), .34, .11, .3, 0, 0, 0, body); cyl(std('#1a1a1a', { roughness: .2 }), .045, .045, .04, 0, -.01, -.13, 24, body).rotation.x = Math.PI / 2;
  cyl(std('#2a2a2a'), .01, .01, .26, 0, .18, 0, 8, body);
  // the beam: a pyramid from the lens to the four screen corners, faint until the film arrives
  const c = [[-sw / 2, sy - sh / 2], [sw / 2, sy - sh / 2], [sw / 2, sy + sh / 2], [-sw / 2, sy + sh / 2]].map(([a, b]) => new THREE.Vector3(a, b, sz));
  const P = [], tA = [];
  for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; P.push(lens.x, lens.y, lens.z + .15, a.x, a.y, a.z, b.x, b.y, b.z); tA.push(0, 1, 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('t', new THREE.Float32BufferAttribute(tA, 1));
  const beamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { on: { value: 0 }, time: { value: 0 } },
    vertexShader: 'attribute float t; varying float vT; varying vec3 vP; void main(){ vT = t; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float on, time; varying float vT; varying vec3 vP; void main(){ float dust = .8 + .2 * sin(vP.x * 23.0 + time * .7) * sin(vP.y * 17.0 - time * .5); gl_FragColor = vec4(vec3(1.0, .95, .85) * dust, on * .13 * (1.0 - vT * .55)); }' });
  const beam = new THREE.Mesh(g, beamMat); beam.renderOrder = 3; home.add(beam);
  const glow = new THREE.SpotLight('#fff3e0', 0, 9, .55, .6, 1.4); glow.position.copy(lens); glow.target.position.set(0, sy, sz); home.add(glow, glow.target);
  slots.film = { pos: new THREE.Vector3(0, sy, sz), rot: [0, Math.PI, 0], w: sw, h: sh };
  proj = { beamMat, glow, on: 0, want: 0, view: new THREE.Vector3(0, 1.45, -.15) };
}
let clickCtx = null;
function projectorClick() { // a soft click as the projector switches on (silent if the page may not play sound)
  try { clickCtx ??= new AudioContext(); if (clickCtx.state !== 'running') return; const n = clickCtx.createBuffer(1, 2400, 48000), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 180) * .5;
    const s = clickCtx.createBufferSource(), f = clickCtx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400; s.buffer = n; s.connect(f).connect(clickCtx.destination); s.start(); } catch {}
}
const filmTex = img => canvasTex(1280, 720, (x, w, h) => { // the poster, projected: blurred poster fills the frame, the poster itself in the middle
  x.fillStyle = '#0d0b0a'; x.fillRect(0, 0, w, h);
  if (!img) return;
  const ar = (img.width || 2) / (img.height || 3);
  x.filter = 'blur(28px) brightness(.45) saturate(1.2)'; x.drawImage(img, -w * .1, -h * .3, w * 1.2, w * 1.2 / ar); x.filter = 'none';
  const ph = h * .92, pw = ph * ar; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 30; x.drawImage(img, (w - pw) / 2, (h - ph) / 2, pw, ph);
  const v = x.createRadialGradient(w / 2, h / 2, h * .3, w / 2, h / 2, w * .62); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); x.shadowBlur = 0; x.fillStyle = v; x.fillRect(0, 0, w, h);
});

/* ---------- Christmas: the same decorations in every city ---------- */
const XMAS = { red: '#a8202a', gold: '#d9a441', silver: '#d9dde3', green: '#1f4d2e', cream: '#f3ead8' };
function lights(points, col = null, size = .05) { for (const p of points) { fairy.pos.push(p.x, p.y, p.z); const c = new THREE.Color(col || pick(['#ffd28a', '#ffc070', '#ffe2b0', '#ffcf86', '#fff0c8'])); fairy.col.push(c.r, c.g, c.b); fairy.phase.push(rnd()); fairy.size.push(size * (.8 + rnd() * .5)); } }
function garland(curve, n, r = .06) { // a green garland along a curve, with warm lights in it
  const needles = std('#fff', { map: canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#21452c'; x.fillRect(0, 0, w, h); for (let k = 0; k < 900; k++) { x.strokeStyle = pick(['#2f5e3a', '#18361f', '#3b6d45', '#264f30']); x.lineWidth = 2; x.beginPath(); const a = rnd() * w, b = rnd() * h, t = rnd() * 6.28; x.moveTo(a, b); x.lineTo(a + Math.cos(t) * 9, b + Math.sin(t) * 9); x.stroke(); } }), roughness: .95 });
  const m = add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, r, 7, false), needles)); m.castShadow = false;
  for (let i = 0; i <= n; i++) { const p = curve.getPoint(i / n); p.x += (rnd() - .5) * r; p.y += (rnd() - .5) * r; p.z += r * .9; lights([p]); }
  for (let i = 0; i < n / 3; i++) { const p = curve.getPoint(rnd()); const b = add(new THREE.Mesh(new THREE.SphereGeometry(.035, 12, 8), std(pick([XMAS.red, XMAS.gold, XMAS.silver]), { metalness: .7, roughness: .25 }))); b.position.set(p.x, p.y - r * .8, p.z + r * .6); }
  return m;
}
const sag = (a, b, dip, axis = 'x') => { const mid = a.clone().lerp(b, .5); mid.y -= dip; return new THREE.CatmullRomCurve3([a, a.clone().lerp(mid, .5).setY(a.y - dip * .7), mid, mid.clone().lerp(b, .5).setY(b.y - dip * .7), b]); };
function gift(x, z, w, h, d, col, ribbon, rot = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; home.add(g);
  box(std(col, { roughness: .6 }), w, h, d, 0, h / 2, 0, g); const rm = std(ribbon, { metalness: .4, roughness: .35 });
  box(rm, w + .004, h + .004, .03, 0, h / 2, 0, g); box(rm, .03, h + .004, d + .004, 0, h / 2, 0, g);
  for (const s of [-1, 1]) { const loop = add(new THREE.Mesh(new THREE.TorusGeometry(.035, .01, 6, 16), rm), g); loop.position.set(s * .03, h + .03, 0); loop.rotation.y = Math.PI / 2; }
  blob(x, z, w * 1.6, d * 1.6, .35);
}
function christmas(T) {
  const H = T.H;
  // the tree, large, in the back-left corner (clear of the canvas, the window and the bookshelf)
  const tx = -2.95, tzz = -2.3, th = Math.min(2.55, H - .3), tr = .68;
  cyl(std('#5a3a24'), .07, .09, .3, tx, .15, tzz); cyl(std(XMAS.cream, { roughness: 1 }), .95, .95, .02, tx, .01, tzz, 40);
  const needleTex = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#163a22'; x.fillRect(0, 0, w, h); for (let k = 0; k < 4000; k++) { x.strokeStyle = pick(['#2b5e38', '#123320', '#3f7448', '#1d4a2b', '#4b7f4f']); x.lineWidth = 1.6; x.beginPath(); const a = rnd() * w, b = rnd() * h; x.moveTo(a, b); x.lineTo(a + (rnd() - .5) * 6, b + 8 + rnd() * 6); x.stroke(); } });
  needleTex.repeat.set(5, 2);
  const nm = std('#fff', { map: needleTex, roughness: .95 });
  const tiers = 7; for (let i = 0; i < tiers; i++) { const f = i / tiers, r = tr * (1 - f * .82), y0 = .28 + f * (th - .5), hh = (th - .3) / tiers * 1.9; const c = add(new THREE.Mesh(new THREE.ConeGeometry(r, hh, 28, 1, true), nm)); c.position.set(tx, y0 + hh / 2, tzz); c.rotation.y = i; }
  blob(tx, tzz, 2.2, 2.2, .5);
  const coneR = y => Math.max(.05, tr * (1 - (y - .28) / (th - .2)) * 1.02);
  // ornaments
  const NO = 170, orn = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), std('#fff', { metalness: .75, roughness: .22, envMapIntensity: 1.2 }), NO);
  const mtx = new THREE.Object3D(), oc = new THREE.Color();
  for (let i = 0; i < NO; i++) { const y = .45 + rnd() * (th - .75), a = rnd() * Math.PI * 2, r = coneR(y) * .92; mtx.position.set(tx + Math.cos(a) * r, y, tzz + Math.sin(a) * r); mtx.scale.setScalar(.035 + rnd() * .025); mtx.updateMatrix(); orn.setMatrixAt(i, mtx.matrix); orn.setColorAt(i, oc.set(pick([XMAS.red, XMAS.red, XMAS.gold, XMAS.gold, XMAS.silver, '#7a1820']))); }
  orn.castShadow = true; home.add(orn);
  // fairy lights spiralling round the tree
  const tl = []; for (let i = 0; i < 340; i++) { const f = i / 340, y = .35 + f * (th - .55), a = f * Math.PI * 2 * 9 + rnd() * .3, r = coneR(y) * 1.0; tl.push(new THREE.Vector3(tx + Math.cos(a) * r, y + (rnd() - .5) * .05, tzz + Math.sin(a) * r)); }
  lights(tl, null, .075);
  // the star
  const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .06 : .15; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const star = add(new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .03, bevelEnabled: true, bevelSize: .01, bevelThickness: .01, bevelSegments: 1 }), std(XMAS.gold, { emissive: '#ffb84a', emissiveIntensity: 1.4, metalness: .6, roughness: .3 })));
  star.position.set(tx, th + .08, tzz); star.rotation.y = .6; star.material.userData.own = true;
  const sg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffd27a', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); sg.scale.setScalar(.9); star.add(sg); sg.position.z = .02;
  slots.star = { mesh: star, glow: sg, top: star.position.clone() };
  lamp(tx + .3, th * .55, tzz + .7, 3.2, '#ffb466', 4.2); // the tree's warm glow (stronger at night)
  // a gold ribbon spiralling down the tree
  { const rp = []; for (let i = 0; i <= 120; i++) { const f = i / 120, y = th - .35 - f * (th - .75), a = f * Math.PI * 2 * 3.2 + 1; rp.push(new THREE.Vector3(tx + Math.cos(a) * coneR(y) * 1.04, y, tzz + Math.sin(a) * coneR(y) * 1.04)); }
    const rb = add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rp), 240, .018, 6), std(XMAS.gold, { metalness: .7, roughness: .3 }))); rb.scale.set(1, 1, 1); }
  // big red bows on the tree
  for (let i = 0; i < 9; i++) { const y = .7 + (i / 9) * (th - 1.1), a = i * 2.4 + .5, r = coneR(y) * .98; const g = new THREE.Group(); g.position.set(tx + Math.cos(a) * r, y, tzz + Math.sin(a) * r); g.lookAt(tx + Math.cos(a) * 3, y, tzz + Math.sin(a) * 3); home.add(g);
    for (const sx of [-1, 1]) { const l = add(new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8), std(XMAS.red, { roughness: .45 })), g); l.scale.set(1.2, .7, .4); l.position.x = sx * .05; } }
  // gifts under the tree
  [[tx - .45, tzz + .55, .34, .26, .3, XMAS.red, XMAS.gold, .3], [tx + .1, tzz + .75, .26, .2, .26, XMAS.cream, XMAS.red, -.2], [tx + .5, tzz + .45, .4, .3, .3, XMAS.green, XMAS.gold, .5], [tx - .1, tzz + 1.05, .22, .34, .22, XMAS.gold, XMAS.cream, .1],
    [tx + .45, tzz + .98, .3, .16, .38, '#29405a', XMAS.silver, -.4], [tx - .55, tzz + .95, .2, .2, .2, XMAS.silver, XMAS.red, .8], [tx + .2, tzz + 1.3, .36, .14, .28, XMAS.red, XMAS.cream, .2],
    [tx + .8, tzz + .2, .3, .36, .3, XMAS.gold, XMAS.red, .4], [tx + .75, tzz + .8, .24, .18, .24, XMAS.red, XMAS.gold, -.3], [tx + .55, tzz + 1.4, .2, .26, .2, XMAS.green, XMAS.cream, .9], [tx - .3, tzz + 1.4, .28, .2, .34, XMAS.cream, XMAS.gold, -.6], [tx + .95, tzz + 1.15, .22, .12, .3, XMAS.silver, XMAS.green, .2], [tx + .5, tzz + .7, .16, .48, .16, '#7a1820', XMAS.gold, .1]].forEach(a => gift(...a));
  // garlands with lights over every window, and along the top of the bookshelf
  for (const o of slots.windows) { const y = Math.min(o.y1 + .12, H - .12); garland(sag(new THREE.Vector3(o.x0 - .15, y, Z0 + .18), new THREE.Vector3(o.x1 + .15, y, Z0 + .18), Math.min(.22, (o.x1 - o.x0) * .1)), Math.round((o.x1 - o.x0) * 9)); }
  { const b = slots.book, y = b.shelfTop + .06; garland(new THREE.CatmullRomCurve3([new THREE.Vector3(b.x, y, b.z - b.w2 / 2), new THREE.Vector3(b.x - .14, y - .12, b.z - b.w2 / 4), new THREE.Vector3(b.x - .05, y, b.z), new THREE.Vector3(b.x - .14, y - .12, b.z + b.w2 / 4), new THREE.Vector3(b.x, y, b.z + b.w2 / 2)]), 22, .055); }
  // a wreath on the door
  { const wr = add(new THREE.Mesh(new THREE.TorusGeometry(.24, .07, 10, 32), std('#fff', { map: needleTex, roughness: .95 }))); wr.position.set(X1 - .19, 1.65, -2.3); wr.rotation.y = Math.PI / 2;
    const bow = std(XMAS.red, { roughness: .5 }); for (const s of [-1, 1]) box(bow, .04, .07, .12, X1 - .22, 1.42, -2.3 + s * .06).rotation.x = s * .5;
    const wl = []; for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; wl.push(new THREE.Vector3(X1 - .24, 1.65 + Math.sin(a) * .24, -2.3 + Math.cos(a) * .24)); } lights(wl, null, .04);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + .3; const b = add(new THREE.Mesh(new THREE.SphereGeometry(.028, 10, 8), std(i % 2 ? XMAS.gold : XMAS.red, { metalness: .7, roughness: .25 }))); b.position.set(X1 - .26, 1.65 + Math.sin(a) * .25, -2.3 + Math.cos(a) * .25); } }
  // stockings on the front of the sideboard
  const sbH = T.lowFurniture ? .5 : .74, sbZ = Z0 + .38;
  [-.7, 0, .7].forEach((x, i) => { const col = [XMAS.red, XMAS.green, XMAS.red][i], m = std(col, { roughness: .95 }), g = new THREE.Group(); g.position.set(x, sbH - .02, sbZ + .27); home.add(g);
    box(std(XMAS.cream, { roughness: 1 }), .17, .07, .05, 0, -.04, 0, g); box(m, .14, Math.min(.3, sbH - .2), .05, 0, -.07 - Math.min(.3, sbH - .2) / 2, 0, g); box(m, .2, .09, .05, .04, -.07 - Math.min(.3, sbH - .2) - .02, 0, g); });
  // candles on the coffee table and the side table, a bowl of baubles, ornaments on the sideboard
  const topY = T.lowFurniture ? .3 : .435, tz = -.2;
  [[-.62, -.32, .16], [-.52, -.38, .11], [-.18, -.42, .13]].forEach(([x, z, h]) => { const zz = x === -2.0 ? .45 : tz + z + .3, y0 = x === -2.0 ? .58 : topY;
    cyl(std(XMAS.cream, { roughness: .8 }), .035, .035, h, x, y0 + h / 2, zz, 16); const fl = add(new THREE.Mesh(new THREE.ConeGeometry(.012, .04, 8), new THREE.MeshBasicMaterial({ color: '#ffd27a' }))); fl.position.set(x, y0 + h + .025, zz); fl.castShadow = false; flames.push(fl); lights([new THREE.Vector3(x, y0 + h + .03, zz)], '#ffcf7a', .09); });
  lamp(-.45, topY + .35, tz - .1, 2.2, '#ffbf70', 2.6).userData.flicker = true;
  cyl(std('#e8e2d6', { roughness: .3 }), .14, .09, .07, .2, topY + .035, tz - .05, 24);
  for (let i = 0; i < 6; i++) { const b = add(new THREE.Mesh(new THREE.SphereGeometry(.04, 12, 8), std(pick([XMAS.red, XMAS.gold, XMAS.silver]), { metalness: .7, roughness: .25 }))); b.position.set(.2 + Math.sin(i * 2.2) * .06, topY + .08 + (i > 3 ? .04 : 0), tz - .05 + Math.cos(i * 2.2) * .06); }
  for (let i = 0; i < 4; i++) { const b = add(new THREE.Mesh(new THREE.SphereGeometry(.045, 12, 8), std([XMAS.red, XMAS.gold, XMAS.silver, XMAS.red][i], { metalness: .7, roughness: .25 }))); b.position.set(-.95 + i * .1, sbH + .1, sbZ + .12 - (i % 2) * .08); }
  // string lights along the top of both side walls
  for (const xe of [X0 + .14, X1 - .14]) { const pts = []; for (let z = Z0 + .3; z < Z1 - .3; z += .09) { const ph = ((z - Z0) % 1.1) / 1.1; pts.push(new THREE.Vector3(xe, H - .1 - Math.sin(ph * Math.PI) * .14, z)); } lights(pts, null, .04); }
  // wreaths with red bows hung on the window wall
  const wx = slots.windows.length === 3 ? slots.windows.filter(o => !o.main).map(o => (o.x0 + o.x1) / 2) : slots.windows[0].arch ? [-1.7, 1.7] : [-2.15, 2.15];
  for (const x of wx) { const y = H - 1.15, z = Z0 + .14; const wr = add(new THREE.Mesh(new THREE.TorusGeometry(.2, .065, 10, 30), std('#fff', { map: needleTex, roughness: .95 }))); wr.position.set(x, y, z);
    const bow = std(XMAS.red, { roughness: .5 }); for (const s of [-1, 1]) box(bow, .1, .06, .03, x + s * .05, y - .2, z + .05).rotation.z = s * .5;
    box(std(XMAS.red, { roughness: .6 }), .02, H - y - .1, .01, x, (H + y) / 2 + .1, z - .01);
    const wl = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; wl.push(new THREE.Vector3(x + Math.cos(a) * .2, y + Math.sin(a) * .2, z + .06)); } lights(wl, null, .04);
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + .4; const b = add(new THREE.Mesh(new THREE.SphereGeometry(.025, 10, 8), std(i % 2 ? XMAS.gold : XMAS.red, { metalness: .7, roughness: .25 }))); b.position.set(x + Math.cos(a) * .21, y + Math.sin(a) * .21, z + .06); } }
}
function fairyPoints() { // all the fairy lights in one draw call
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(fairy.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(fairy.col, 3));
  g.setAttribute('phase', new THREE.Float32BufferAttribute(fairy.phase, 1)); g.setAttribute('size', new THREE.Float32BufferAttribute(fairy.size, 1));
  fairyMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 }, glow: { value: 1 }, scale: { value: pxScale() } },
    vertexShader: 'attribute float phase; attribute float size; attribute vec3 color; uniform float time, glow, scale; varying vec3 vC; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vC = color; float tw = .62 + .38 * sin(time * (1.3 + phase * 2.2) + phase * 40.0); vA = tw * glow; gl_PointSize = size * scale / -mv.z * (.8 + .4 * glow); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.0; if (d > 1.0) discard; float core = smoothstep(.35, .0, d), halo = pow(1.0 - d, 2.2); gl_FragColor = vec4(vC * (core * 1.6 + halo * .7) + vec3(core * .5), (core + halo * .6) * vA); }' });
  const pts = new THREE.Points(g, fairyMat); pts.renderOrder = 4; pts.frustumCulled = false; home.add(pts);
}
const pxScale = () => renderer.domElement.height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

/* ---------- the Christmas story: chandelier, candles, popcorn, reading lamp, snow, and the beats that switch them ---------- */
const glowTex = canvasTex(128, 128, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,230,180,.55)'); g.addColorStop(1, 'rgba(255,200,120,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
let halos = [], envMats = [], lastRoomK = -1, glowMats = [], storyApplied = {}, roomK = 1, fairyK = 1, candlesOn = true, chand = null, popcorn = null, reading = null, snow = null, starFly = null, sparkle = 0;
function candle(x, y, z, h = .14, r = .035) {
  cyl(std(XMAS.cream, { roughness: .8 }), r, r, h, x, y + h / 2, z, 16);
  const fl = add(new THREE.Mesh(new THREE.ConeGeometry(.012, .04, 8), new THREE.MeshBasicMaterial({ color: '#ffd27a' }))); fl.position.set(x, y + h + .025, z); fl.castShadow = false; flames.push(fl);
  lights([new THREE.Vector3(x, y + h + .03, z)], '#ffcf7a', .09);
}
function halo(p, size, o = .5) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffc983', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: o, fog: false })); sp.position.copy(p); sp.scale.setScalar(size); sp.userData.o = o; sp.renderOrder = 5; home.add(sp); halos.push(sp); return sp; }
function extras(T) {
  const H = T.H, sbH = T.lowFurniture ? .5 : .74, sbZ = Z0 + .38, sbW = T.lowFurniture ? 3 : 2.2, topY = T.lowFurniture ? .3 : .435, tz = -.2;
  const pine = std('#24502f', { roughness: .95 });
  // the chandelier, dressed with greenery, over the coffee table (same in every city)
  { const g = new THREE.Group(), cy = H - .82, cz = -.1; g.position.set(0, cy, cz); home.add(g);
    const brass = std('#c9a052', { metalness: .85, roughness: .28 });
    cyl(brass, .012, .012, H - cy, 0, (H - cy) / 2, 0, 8, g); cyl(brass, .09, .03, .06, 0, H - cy - .03, 0, 16, g);
    const ring = add(new THREE.Mesh(new THREE.TorusGeometry(.42, .018, 8, 48), brass), g); ring.rotation.x = Math.PI / 2;
    const ring2 = add(new THREE.Mesh(new THREE.TorusGeometry(.24, .014, 8, 40), brass), g); ring2.rotation.x = Math.PI / 2; ring2.position.y = .22;
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; const arm = cyl(brass, .008, .008, .5, Math.cos(a) * .2, .12, Math.sin(a) * .2, 6, g); arm.rotation.z = Math.cos(a) * .9; arm.rotation.x = -Math.sin(a) * .9; }
    const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff6e0', emissive: '#ffd08a', emissiveIntensity: 2.4, roughness: .3 }); bulbMat.userData.own = true;
    const pts = [];
    for (const [r, y, n] of [[.42, 0, 10], [.24, .22, 6]]) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + y; const x = Math.cos(a) * r, z = Math.sin(a) * r;
      cyl(std('#f6f1e6', { roughness: .6 }), .014, .014, .08, x, y + .05, z, 8, g); const b = add(new THREE.Mesh(new THREE.SphereGeometry(.026, 10, 8), bulbMat), g); b.position.set(x, y + .115, z); b.castShadow = false; pts.push(new THREE.Vector3(x, cy + y + .115, z + cz)); }
    // greenery wound round the lower ring, with red berries
    const gr = add(new THREE.Mesh(new THREE.TorusGeometry(.42, .06, 8, 40), pine), g); gr.rotation.x = Math.PI / 2; gr.position.y = -.03; gr.scale.z = .8;
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; const b = add(new THREE.Mesh(new THREE.SphereGeometry(.022, 8, 6), std(XMAS.red, { roughness: .4 })), g); b.position.set(Math.cos(a) * (.42 + (i % 2 ? .05 : -.05)), -.02, Math.sin(a) * (.42 + (i % 2 ? .05 : -.05))); }
    lights(pts, '#ffe6b8', .14);
    const light = lamp(0, cy - .05, cz, 10, '#ffd59a', 6.5);
    halo(new THREE.Vector3(0, cy + .1, cz), 1.6, .55);
    chand = { g, bulbMat, light };
  }
  // a picture light over the canvas and a warm light on the shelf, so the taste objects stay readable
  { const brass = std('#c9a052', { metalness: .85, roughness: .28 }); box(brass, .06, .05, .9, X0 + .2, 2.4, -.5); const pl = lamp(X0 + .55, 2.35, -.5, 2.2, '#ffd9a8', 2.2); halo(new THREE.Vector3(X0 + .22, 2.36, -.5), .5, .35); }
  lamp(X1 - 1.0, 1.6, -.6, 3, '#ffc98a', 3.2);
  for (const l of lamps) if (l !== chand.light && l.position.y > .6 && l.position.y < 2.2 && Math.abs(l.position.x) < 3) halo(l.position.clone().add(new THREE.Vector3(0, .05, -.1)), .7, .32);
  // garland with lights along the front edge of the sideboard
  garland(sag(new THREE.Vector3(-sbW / 2, sbH + .02, sbZ + .27), new THREE.Vector3(sbW / 2, sbH + .02, sbZ + .27), .12), Math.round(sbW * 10), .045);
  // more candles: on the bookshelf cabinet, on the floor by the windows, a festive table setting
  const bx = X1 - .3; [[.15, .2], [.3, .13], [.42, .17]].forEach(([dz, h]) => candle(bx - .05, .5, -.6 + 1.1 - dz, h));
  for (const [x, z] of [[2.75, Z0 + .55], [-1.9, Z0 + .5]]) { const lg = std('#2a2622', { metalness: .6, roughness: .4 }); box(lg, .26, .02, .26, x, .01, z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(lg, .015, .42, .015, x + sx * .12, .21, z + sz * .12); box(lg, .26, .02, .26, x, .42, z);
    box(new THREE.MeshStandardMaterial({ color: '#fff', transparent: true, opacity: .18, roughness: .05 }), .24, .4, .24, x, .21, z); candle(x, .02, z, .2, .05); }
  box(std('#8c1d24', { roughness: .9 }), 1.5, .006, .26, -.1, topY + .004, tz - .05).castShadow = false; // a red runner across the table
  for (const x of [-.85, .5]) { cyl(std('#f4f0e8', { roughness: .3 }), .1, .1, .012, x, topY + .012, tz - .05, 24); const gl = std('#f6f6f6', { transparent: true, opacity: .35, roughness: .05 }); cyl(gl, .03, .02, .08, x + .12, topY + .1, tz - .12, 12); cyl(gl, .004, .004, .06, x + .12, topY + .04, tz - .12, 6); }
  // popcorn (movie night)
  { const g = new THREE.Group(); g.position.set(.28, topY, .1); g.visible = false; home.add(g);
    const st = canvasTex(256, 64, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f6f1e8' : '#c8202c'; x.fillRect(i * w / 8, 0, w / 8, h); } });
    add(new THREE.Mesh(new THREE.CylinderGeometry(.1, .075, .2, 24, 1, true), std('#fff', { map: st, roughness: .7, side: THREE.DoubleSide })), g).position.y = .1;
    for (let i = 0; i < 26; i++) { const p = add(new THREE.Mesh(new THREE.SphereGeometry(.024, 7, 5), std(i % 4 ? '#fff4d6' : '#f1d08a', { roughness: 1 })), g); const a = i * 2.4, r = (i % 5) / 5 * .08; p.position.set(Math.cos(a) * r, .2 + (1 - r / .08) * .04 + (i % 3) * .012, Math.sin(a) * r); }
    popcorn = g; }
  // reading: a floor lamp by the sofa, a warm cup, the chosen book on the table (placed with the book)
  slots.readBook = { x: -.12, y: topY, z: .08 };
  { const g = new THREE.Group(); home.add(g); const x = -2.0, z = .45; const metal = std('#2b2622', { metalness: .6, roughness: .4 });
    cyl(metal, .07, .08, .02, x, .575, z, 24, g); cyl(metal, .01, .01, .3, x, .72, z, 8, g);
    const shadeM = new THREE.MeshStandardMaterial({ color: '#f6ead2', emissive: '#ffc778', emissiveIntensity: 0, roughness: 1, side: THREE.DoubleSide }); shadeM.userData.own = true;
    const sh = add(new THREE.Mesh(new THREE.CylinderGeometry(.09, .15, .18, 24, 1, true), shadeM), g); sh.position.set(x, .92, z); sh.castShadow = false;
    const light = new THREE.PointLight('#ffc27a', 0, 4.5, 1.6); light.position.set(x + .15, .85, z + .1); g.add(light);
    const cup = new THREE.Group(); cup.position.set(.1, topY, .14); cup.visible = false; home.add(cup);
    cyl(std('#efe6d8', { roughness: .35 }), .045, .04, .09, 0, .045, 0, 20, cup); cyl(std('#8fae4b', { roughness: .25 }), .04, .04, .002, 0, .086, 0, 20, cup); /* matcha */
    const hd = add(new THREE.Mesh(new THREE.TorusGeometry(.025, .007, 6, 16), std('#efe6d8')), cup); hd.position.set(.055, .05, 0); hd.rotation.y = 0;
    reading = { shadeM, light, cup }; }
  // snow outside the windows (the ending)
  { const n = 1800, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = (rnd() - .5) * 14; pos[i * 3 + 1] = rnd() * (H + 6) - 3; pos[i * 3 + 2] = Z0 - .7 - rnd() * 12; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: '#ffffff', size: .07, map: glowTex, transparent: true, opacity: 0, depthWrite: false, fog: false });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.visible = false; home.add(p); snow = { p, pos, n, m, H }; }
}
const clickSound = () => projectorClick();
function storyStep(t, dt) {
  const st = state?.story || {}, has = Boolean(state?.story);
  // the light switch: dark arrival, burst on, snap off for movie night
  const target = st.lights === false ? 0 : st.movie && !st.ending ? .1 : 1;
  roomK += (target - roomK) * Math.min(1, dt * (target > roomK ? 4.5 : 7));
  if (Math.abs(target - roomK) < .002) roomK = target;
  sun.intensity = (sun.userData.i ?? sun.intensity) * .5;
  hemi.intensity = (hemi.userData.i ?? hemi.intensity) * (.04 + .1 * roomK);
  bounce.intensity = .5 * roomK;
  for (const l of lamps) l.intensity = (l.userData.i ?? l.intensity) * roomK * 1.25 * (l === chand?.light ? 1 + sparkle * .6 : 1) * (l.userData.flicker ? .85 + .15 * Math.sin(t / 70 + l.position.x * 9) * Math.sin(t / 37) : 1);
  for (const h of halos) h.material.opacity = h.userData.o * Math.min(1, roomK * 1.3);
  if (roomK !== lastRoomK) { lastRoomK = roomK; for (const m of glowMats) m.emissiveIntensity = m.userData.base * roomK; for (const m of envMats) m.envMapIntensity = m.userData.env * (.03 + .18 * roomK); }
  if (chand) chand.bulbMat.emissiveIntensity = 2.4 * Math.min(1, roomK * 1.4) + sparkle * 2;
  candlesOn = roomK > .3 || (st.movie && st.lights !== false);
  // the star: hidden until the visitor places it, then it flies up and lands on the top
  const S = slots.star;
  if (S) {
    if (has && !st.star) { S.mesh.visible = false; starFly = null; }
    else if (has && st.star && !storyApplied.star) { storyApplied.star = true; S.mesh.visible = true; starFly = { t0: t, from: new THREE.Vector3(S.top.x + 1.6, .7, S.top.z + 2.6) }; focusOn(S.mesh, 3600); }
    else if (!has || st.star) S.mesh.visible = true;
    if (starFly) { const k = Math.min(1, (t - starFly.t0) / 2200), e = 1 - Math.pow(1 - k, 3);
      S.mesh.position.copy(starFly.from).lerp(S.top, e); S.mesh.position.y += Math.sin(k * Math.PI) * .7; S.mesh.rotation.y = .6 + (1 - e) * 9;
      if (k >= 1) { starFly = null; S.mesh.position.copy(S.top); S.mesh.rotation.y = .6; sparkle = 1.6; clickSound(); } }
    S.glow.material.opacity = .65 + .35 * Math.sin(t / 300) * .5 + sparkle * .3;
  }
  sparkle = Math.max(0, sparkle - dt * .5);
  fairyK = (has && st.lights === false ? 0 : 1) * (.25 + .75 * Math.max(roomK, st.movie ? .6 : 0)) * ((!has || st.star) ? 1.2 : .9) * (1 + sparkle * .9);
  // the record goes on the turntable when the visitor presses Play it
  const lab = slots.label?.mesh; if (lab) lab.visible = !has || Boolean(st.playing);
  if (has && st.playing && !storyApplied.playing && lab) { storyApplied.playing = true; focusOn(slots.label.parent, 3000); }
  if (has && !st.playing) storyApplied.playing = false;
  if (has && !st.star) storyApplied.star = false;
  if (popcorn) popcorn.visible = Boolean(st.popcorn);
  if (reading) { const on = Boolean(st.reading); reading.cup.visible = on; reading.light.intensity += ((on ? 5 : 0) - reading.light.intensity) * Math.min(1, dt * 3); reading.shadeM.emissiveIntensity = reading.light.intensity / 5 * 1.1; }
  if (has && st.lights === true && !storyApplied.lights) { storyApplied.lights = true; sparkle = Math.max(sparkle, 1); clickSound(); }
  if (has && st.lights === false) storyApplied.lights = false;
  if (snow) { const on = Boolean(st.ending); snow.m.opacity += ((on ? .9 : 0) - snow.m.opacity) * Math.min(1, dt * .8); snow.p.visible = snow.m.opacity > .01;
    if (snow.p.visible) { const P = snow.pos; for (let i = 0; i < snow.n; i++) { P[i * 3 + 1] -= dt * (.5 + (i % 7) * .08); P[i * 3] += Math.sin(t / 1300 + i) * dt * .12; if (P[i * 3 + 1] < -3) P[i * 3 + 1] = snow.H + 3; } snow.p.geometry.attributes.position.needsUpdate = true; } }
}

/* ---------- time of day: real light ---------- */
// time of day changes the view outside and, slightly, the brightness inside; the lamps come on at night
const TIMES = {
  morning: { view: [.93, .96, 1.05], exp: .97, lamps: 0 },
  day: { view: [1.04, 1.04, 1.04], exp: 1.04, lamps: 0 },
  afternoon: { view: [1.05, .86, .66], exp: 1.0, lamps: .3 },
  night: { view: [.36, .4, .62], exp: 1.02, lamps: 1 },
  default: { view: [1, 1, 1], exp: 1, lamps: .15 },
};
let lastTime = null, lightFrom = null, lightTo = null, lightT = 1, baseExposure = 1.1;
const snapshot = () => ({ sunI: sun.userData.i ?? sun.intensity, hemiI: hemi.userData.i ?? hemi.intensity, exp: baseExposure, color: sun.color.clone(), view: viewMats[0]?.color.clone() ?? new THREE.Color('#fff'), lamps: lamps[0] ? lamps[0].userData.k ?? 1 : 1, pos: sun.position.clone() });
function applyTime(time, instant) {
  if (!theme) return;
  const P = TIMES[time] || TIMES.default; lastTime = time;
  let view = P.view; // New York's view is a night photo: night is as it is, day lifts it
  if (cityNow === 'ny') view = time === 'night' ? [1, 1, 1] : time === 'default' ? [1.1, 1.1, 1.15] : [1.45, 1.45, 1.55].map((v, i) => v * P.view[i]);
  const dir = new THREE.Vector3(-.3, .6, 1).normalize();
  lightTo = { sunI: 3 * (time === 'night' ? .22 : 1), hemiI: 1.4 * (time === 'night' ? .9 : 1), exp: theme.light.exposure * P.exp, color: new THREE.Color(time === 'night' ? '#a9b8e6' : theme.light.sun), view: new THREE.Color(...view), lamps: P.lamps, pos: new THREE.Vector3(dir.x * 18, dir.y * 18 + 2, -dir.z * 18) };
  hemi.color.set(theme.light.hemi[0]); hemi.groundColor.set(theme.light.hemi[1]);
  lightFrom = instant ? lightTo : snapshot(); lightT = instant ? 1 : 0; stepLight(instant ? 1 : 0);
}
function stepLight(k) {
  if (!lightTo) return; const f = lightFrom, t = lightTo, e = k * k * (3 - 2 * k);
  sun.userData.i = THREE.MathUtils.lerp(f.sunI, t.sunI, e); hemi.userData.i = THREE.MathUtils.lerp(f.hemiI, t.hemiI, e);
  baseExposure = THREE.MathUtils.lerp(f.exp, t.exp, e); sun.color.copy(f.color).lerp(t.color, e);
  sun.position.copy(f.pos).lerp(t.pos, e); sunTarget.position.set(0, 0, 0);
  for (const v of viewMats) v.color.copy(f.view).lerp(t.view, e);
  const lk = THREE.MathUtils.lerp(f.lamps, t.lamps, e); for (const l of lamps) { l.userData.k = lk; l.userData.i = (l.userData.base ??= l.intensity) * (.15 + lk * 1.2); }
  renderer.shadowMap.needsUpdate = true;
}

/* ---------- the visitor's tastes as objects, arriving as holograms ---------- */
const holoVert = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const holoFrag = `
uniform sampler2D map; uniform float p; uniform float time; uniform float light; uniform float round;
varying vec2 vUv;
float h(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float a = 1.0 - p;
  vec2 uv = vUv;
  uv.x += a * (sin(uv.y * 38.0 + time * 9.0) * .03 + (h(vec2(floor(uv.y * 60.0), floor(time * 14.0))) - .5) * .06 * a);
  uv.y += a * sin(uv.x * 22.0 - time * 6.0) * .015;
  if (round > .5 && length(vUv - .5) > .5) discard;
  vec3 tex = texture2D(map, clamp(uv, 0.0, 1.0)).rgb;
  vec3 iri = .5 + .5 * cos(6.2831 * (vec3(0.0, .33, .67) + uv.y * 1.3 + uv.x * .7 - time * .6));
  float scan = .75 + .25 * sin(vUv.y * 340.0 - time * 30.0);
  vec3 col = mix(tex * light, (tex * .6 + iri * .9) * scan * 1.25, a * .92);
  float edge = smoothstep(.0, .06, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
  col += iri * (1.0 - edge) * a * 1.5 + vec3(.6, .85, 1.0) * a * .25;
  float alpha = mix(1.0, (.55 + .45 * h(vec2(floor(time * 20.0), 1.0))) * smoothstep(0.0, .25, p + .05), a);
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}`;
const holoMats = [];
const holoMat = (tex, round = 0) => { const m = new THREE.ShaderMaterial({ vertexShader: holoVert, fragmentShader: holoFrag, transparent: true, uniforms: { map: { value: tex }, p: { value: 0 }, time: { value: 0 }, light: { value: 1 }, round: { value: round } } }); holoMats.push(m); return m; };
const typoTex = (t, w = 512, h = 768, bg = '#2d2620') => canvasTex(w, h, (x, W2, H2) => { x.fillStyle = bg; x.fillRect(0, 0, W2, H2); x.fillStyle = '#f4ead8'; x.font = `${W2 * .11}px "Instrument Serif"`; const words = (t.title || t.q || '').split(' '); let y = H2 * .6; let line = '';
  for (const wd of words) { if ((line + wd).length > 12) { x.fillText(line, W2 * .08, y); y += W2 * .13; line = ''; } line += wd + ' '; } x.fillText(line, W2 * .08, y); if (t.by) { x.font = `${W2 * .05}px Outfit`; x.fillText(t.by.toUpperCase(), W2 * .08, H2 * .92); } });
const loadArt = (t, then) => {
  if (!t?.art || t.art.startsWith('gen:')) { then(t?.art === 'gen:rothko' ? canvasTex(512, 640, (x, w, h) => { x.fillStyle = '#7c1d1e'; x.fillRect(0, 0, w, h); x.filter = 'blur(8px)'; x.fillStyle = '#e07a2e'; x.fillRect(w * .1, h * .07, w * .8, h * .5); x.fillStyle = '#a82820'; x.fillRect(w * .1, h * .62, w * .8, h * .31); }) : typoTex(t || {})); return; }
  new THREE.TextureLoader().load(t.art, tex => { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; then(tex); }, undefined, () => then(typoTex(t)));
};
const tasteMeshes = {}; const shownTaste = {};
let arrivals = [];
function placeTaste(kind, t) {
  const key = t ? JSON.stringify(t) : '';
  if (shownTaste[kind] === key || !home) return; shownTaste[kind] = key;
  for (const m of tasteMeshes[kind] || []) m.parent?.remove(m); tasteMeshes[kind] = [];
  if (kind === 'film' && proj) proj.want = 0;
  if (!t) return;
  loadArt(t, tex => {
    if (shownTaste[kind] !== key) return;
    const made = [], img = tex.image, ar = img ? (img.width || 1) / (img.height || 1) : 1;
    const plane = (w, h, mat, s, parent = home) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.copy(s.pos); m.rotation.set(...s.rot); parent.add(m); made.push(m); return m; };
    if (kind === 'art') { const s = slots.art; tex.repeat.set(1, 1); const fit = s.w / s.h; if (ar > fit) { tex.repeat.x = fit / ar; tex.offset.x = (1 - tex.repeat.x) / 2; } else { tex.repeat.y = ar / fit; tex.offset.y = (1 - tex.repeat.y) / 2; } plane(s.w, s.h, holoMat(tex), s); }
    if (kind === 'film') { const s = slots.film; plane(s.w, s.h, holoMat(filmTex(img)), { pos: s.pos.clone().setZ(Z1 - .15), rot: s.rot }); if (proj) { proj.want = 1; projectorClick(); } }
    if (kind === 'song') {
      const s = slots.sleeve; const sl = new THREE.Mesh(new THREE.BoxGeometry(s.size, s.size, .006), std('#ddd')); sl.position.copy(s.pos); sl.rotation.set(...s.rot); sl.translateZ(-.004); sl.castShadow = true; home.add(sl); made.push(sl);
      plane(s.size, s.size, holoMat(tex), s);
      const L = slots.label; const lab = new THREE.Mesh(new THREE.PlaneGeometry(L.size, L.size), holoMat(tex, 1)); lab.rotation.x = -Math.PI / 2; lab.position.y = L.y + .001; L.parent.add(lab); made.push(lab); slots.label.mesh = lab;
    }
    if (kind === 'book') {
      const s = slots.book; plane(s.w, s.h, holoMat(tex), { pos: s.pos.clone().add(new THREE.Vector3(0, s.h / 2, 0)), rot: s.rot });
      const bk = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, .03), std('#efe8da')); bk.position.copy(s.pos).add(new THREE.Vector3(.016, s.h / 2, -.01)); bk.rotation.set(...s.rot); home.add(bk); made.push(bk);
      // spines coloured from the cover
      let cols = ['#7d5a44', '#3f5664', '#a8875a', '#5a6b4b'];
      try { const c = document.createElement('canvas'); c.width = 4; c.height = 6; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 4, 6); const d = x.getImageData(0, 0, 4, 6).data; cols = [[0, 1], [3, 4], [1, 3], [2, 5]].map(([px, py]) => { const o = (py * 4 + px) * 4; return new THREE.Color(`rgb(${d[o] * .8 | 0},${d[o + 1] * .8 | 0},${d[o + 2] * .8 | 0})`); }); } catch {}
      { const tb = new THREE.Mesh(new THREE.BoxGeometry(.2, .03, .28), [std('#efe8da'), std('#efe8da'), new THREE.MeshStandardMaterial({ map: tex, roughness: .6 }), std('#efe8da'), std('#efe8da'), std('#efe8da')]); const r = slots.readBook; tb.position.set(r.x, r.y + .015, r.z); tb.rotation.y = .35; tb.castShadow = true; home.add(tb); made.push(tb); }
      cols.forEach((col, i) => { const h = s.h * (.82 + (i % 2) * .1); const sp = new THREE.Mesh(new THREE.BoxGeometry(.2, h, .04), std(col, { roughness: .7 })); sp.position.copy(s.spinesAt).add(new THREE.Vector3(0, h / 2, i * .045)); sp.castShadow = true; home.add(sp); made.push(sp); });
    }
    tasteMeshes[kind] = made;
    arrivals.push({ mats: made.map(m => m.material).filter(m => m.uniforms?.p), t0: performance.now(), dur: 1900 });
    focusOn(made[made.length - 1], kind === 'film' ? 6500 : 3800, kind === 'film' ? proj?.view : null);
  });
}
let focus = null; // the camera turns to look at a new arrival, then gives control back
function focusOn(mesh, ms = 3800, from = null) { if (!mesh || !shown) return; const p = new THREE.Vector3(); mesh.getWorldPosition(p); focus = { p, from, until: performance.now() + ms }; }

/* ---------- camera from the shared controls ---------- */
let state = null, shown = false;
const want = { pos: new THREE.Vector3(0, EYE, 3.45), yaw: 0, pitch: -.06 };
function follow(s, t) {
  let yaw = cameraYaw(s, sessionNow()) ?? 0;
  const nav = cameraPosition(s, yaw, HOUSE), pos = toDream(nav.x, nav.z);
  if (window.dreamRoom?.asking || (s.story && !s.position && !s.yaw)) yaw = Math.sin(t / 1000 * .22) * .1; // a question is up: face the window wall, gentle sway only
  if (s.story?.ending) { pos.x = 0; pos.z = 3.9; yaw = Math.sin(t / 1000 * .15) * .05; }
  want.pos.set(pos.x, EYE, pos.z); want.yaw = yaw; want.pitch = (s.pitch || 0) - .06; // a little down, so the sofa shows as in the photos
}

let lastT = performance.now(), idle = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (t - lastT) / 1000); lastT = t;
  if (!shown || !home) return;
  if (manual) manualStep(dt); else if (state) follow(state, t);
  const e = 1 - Math.exp(-dt * 3.2);
  const focusing = focus && t < focus.until;
  camera.position.lerp(focusing && focus.from ? focus.from : want.pos, e * (focusing && focus.from ? .8 : 1));
  let yaw = want.yaw, pitch = want.pitch;
  if (focus && t < focus.until) { const d = focus.p.clone().sub(camera.position); yaw = Math.atan2(-d.x, -d.z); pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)) * .6; }
  const dy = Math.atan2(Math.sin(yaw - camera.rotation.y), Math.cos(yaw - camera.rotation.y));
  camera.rotation.y += dy * e * (focus && t < focus.until ? .7 : 1); camera.rotation.x += (pitch - camera.rotation.x) * e;
  idle += dt;
  if (!state?.story || state.story.playing) for (const p of spin) p.rotation.y -= dt * 3.5;
  if (lightT < 1) { lightT = Math.min(1, lightT + dt / 2.5); stepLight(lightT); }
  arrivals = arrivals.filter(a => { const k = Math.min(1, (t - a.t0) / a.dur); for (const m of a.mats) m.uniforms.p.value = k; return k < 1; });
  storyStep(t, dt);
  const lightK = THREE.MathUtils.clamp(.12 + .78 * roomK, .12, 1);
  for (const m of holoMats) { m.uniforms.time.value = t / 1000; m.uniforms.light.value = lightK; }
  const nightK = lamps[0]?.userData.k ?? .15;
  outside?.tick(t / 1000);
  if (fairyMat) { fairyMat.uniforms.time.value = t / 1000; fairyMat.uniforms.glow.value = (.55 + nightK * .75) * fairyK; }
  for (const f of flames) f.visible = candlesOn, f.scale.set(1, .85 + .25 * Math.sin(t / 90 + f.position.x * 40) * Math.sin(t / 47), 1);
  if (proj) { proj.on += (proj.want - proj.on) * Math.min(1, dt * 2.2); proj.beamMat.uniforms.on.value = proj.on * (1 + nightK * .6); proj.beamMat.uniforms.time.value = t / 1000; proj.glow.intensity = proj.on * 6; }
  renderer.toneMappingExposure = baseExposure * .62 * (1 - (proj?.on ?? 0) * .14); // the room dims a little for movie night
  if (cylindrical) cylinder.render(scene, camera);
  else renderer.render(scene, camera);
}
function resize() {
  const { innerWidth: w, innerHeight: h } = window;
  const aspect = w / Math.max(h, 1);
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1, renderer.capabilities.maxTextureSize / Math.max(w, h)));
  renderer.setSize(w, h, false);
  camera.aspect = aspect;
  camera.fov = aspect > 2.6 ? 35 : 58;
  camera.updateProjectionMatrix();
  cylindrical = hasHDRTargets && useCylindrical(projectionMode, aspect);
  if (cylindrical && shown) {
    cylinder ??= new CylindricalProjection(renderer);
    renderer.getDrawingBufferSize(drawingBuffer);
    cylinder.resize(drawingBuffer.x, drawingBuffer.y, aspect);
  } else cylinder?.releaseTargets();
  if (fairyMat) fairyMat.uniforms.scale.value = pxScale();
}
addEventListener('resize', resize); resize();
requestAnimationFrame(frame);

// test page: keys and mouse drive the camera directly
let manual = false; const keys = {};
addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; const n = { 1: 'morning', 2: 'day', 3: 'afternoon', 4: 'night' }[e.key]; if (manual && n) applyTime(n); });
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
let drag = null; addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; }); addEventListener('pointerup', () => { drag = null; });
addEventListener('pointermove', e => { if (!manual || !drag) return; want.yaw -= (e.clientX - drag[0]) * .004; want.pitch = THREE.MathUtils.clamp(want.pitch - (e.clientY - drag[1]) * .003, -.6, .6); drag = [e.clientX, e.clientY]; });
function manualStep(dt) {
  const f = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0), r = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0), y = want.yaw;
  want.pos.x = THREE.MathUtils.clamp(want.pos.x + (Math.cos(y) * r - Math.sin(y) * f) * dt * 2, X0 + .4, X1 - .4);
  want.pos.z = THREE.MathUtils.clamp(want.pos.z + (-Math.sin(y) * r - Math.cos(y) * f) * dt * 2, Z0 + .4, Z1 - .4);
  if (keys.q) want.yaw += dt * 1.2; if (keys.e) want.yaw -= dt * 1.2;
}

/* ---------- public ---------- */
let tastesNow = {};
subscribe(s => {
  state = s;
  const time = 'night'; // always night: the city lives outside, the room stays warm and bright
  if (theme && time !== lastTime && !manual) applyTime(time);
  tastesNow = s.tastes || {};
  if (home && !manual) for (const k of ['art', 'film', 'song', 'book']) placeTaste(k, tastesNow[k]);
});
function show(city) {
  if (!THEMES[city]) { hide(); return false; }
  if (cityNow !== city) { build(city); for (const k in shownTaste) delete shownTaste[k]; if (!manual) for (const k of ['art', 'film', 'song', 'book']) placeTaste(k, tastesNow[k]); }
  if (!shown) { shown = true; resize(); }
  canvas.classList.add('on'); return true;
}
function hide() { shown = false; cylinder?.releaseTargets(); canvas.classList.remove('on'); }
window.dreamRoom = { show, hide, has: c => Boolean(THEMES[c]), manual: on => { manual = on; }, setTime: applyTime, placeTaste, THREE, scene, camera, renderer, want };
