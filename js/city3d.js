// City themes for the teammate's 3D home (js/wall.js): when Aura's city is Paris, New York, Tokyo or Amalfi,
// the walkable room takes that city's look from its Gemini photo: palette, wall and floor surfaces, the back wall
// with its real windows, and the real view outside (cut from the photo: assets/dream/views/*.jpg).
// Hooks used: window.dream3d (retarget, rebuilt, tick) set up at the end of wall.js. Remove this file to go back.
import { subscribe } from './sync.js';
import { option } from './prompts.js';
import { roomBounds } from './prompts.js';

const ready = () => new Promise(r => { const t = () => window.dream3d?.scene ? r(window.dream3d) : setTimeout(t, 50); t(); });
const D = await ready();
const { THREE, scene, m, renderer, sun, hemi, fill, houses } = D;

export const cityKey = s => {
  const custom = (s?.custom?.city || '').toLowerCase();
  const pool = custom || (option('city', s?.selections?.city)?.label || '').toLowerCase();
  if (/paris|france/.test(pool)) return 'paris';
  if (/new york|nyc|manhattan|brooklyn/.test(pool) || (!custom && s?.selections?.city === 'new_york')) return 'ny';
  if (/tokyo|japan/.test(pool) || (!custom && s?.selections?.city === 'tokyo')) return 'tokyo';
  if (/amalfi|positano|italy|coast/.test(pool)) return 'amalfi';
  return null;
};

/* ---------- surfaces painted on canvases ---------- */
const rnd = (seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(7);
const canvasTex = (w, h, paint, repeat = [1, 1]) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
};
const shade = (hex, k) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); };
const FLOORS = {
  herringbone: (cols, gap = '#00000033') => (x, w, h) => { // planks at 45°, the classic Paris parquet
    x.fillStyle = cols[0]; x.fillRect(0, 0, w, h);
    const L = w / 4, T = L / 4;
    x.save(); x.translate(w / 2, h / 2); x.rotate(Math.PI / 4);
    for (let i = -12; i < 12; i++) for (let j = -12; j < 12; j++) {
      const bx = i * T * 2, by = j * L + i * T * 2;
      for (const [px, py, pw, ph] of [[bx, by, L, T], [bx + L - T, by + T, T, L]]) {
        x.fillStyle = shade(cols[(rnd() * cols.length) | 0], (rnd() - .5) * .06); x.fillRect(px, py, pw, ph);
        x.strokeStyle = gap; x.lineWidth = 1.5; x.strokeRect(px, py, pw, ph);
        x.fillStyle = 'rgba(255,255,255,.04)'; x.fillRect(px, py, pw, ph * .3);
      }
    }
    x.restore();
  },
  planks: cols => (x, w, h) => {
    const n = 8, ph = h / n;
    for (let r = 0; r < n; r++) {
      let px = -rnd() * w * .5;
      while (px < w) { const pw = w * (.35 + rnd() * .4); x.fillStyle = shade(cols[(rnd() * cols.length) | 0], (rnd() - .5) * .07); x.fillRect(px, r * ph, pw, ph); x.fillStyle = '#00000038'; x.fillRect(px, r * ph, 2, ph); px += pw; }
      x.fillStyle = '#00000040'; x.fillRect(0, r * ph, w, 1.5);
      for (let k = 0; k < 40; k++) { x.fillStyle = `rgba(0,0,0,${rnd() * .05})`; x.fillRect(rnd() * w, r * ph + rnd() * ph, rnd() * w * .3, 1); }
    }
  },
  terracotta: cols => (x, w, h) => { // square cotto tiles with a few painted majolica tiles, as in the Amalfi photo
    const n = 6, s = w / n;
    x.fillStyle = '#d9c7ae'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const px = i * s + 3, py = j * s + 3, ps = s - 6;
      if (rnd() < .16) { // painted tile
        x.fillStyle = '#efe6d2'; x.fillRect(px, py, ps, ps);
        x.strokeStyle = '#3f6f8f'; x.lineWidth = s * .05; x.beginPath(); x.arc(px + ps / 2, py + ps / 2, ps * .3, 0, 7); x.stroke();
        x.fillStyle = '#d9a33a'; for (const [a, b] of [[.15, .15], [.85, .15], [.15, .85], [.85, .85]]) { x.beginPath(); x.arc(px + ps * a, py + ps * b, ps * .09, 0, 7); x.fill(); }
      } else { x.fillStyle = shade(cols[(rnd() * cols.length) | 0], (rnd() - .5) * .08); x.fillRect(px, py, ps, ps); }
      for (let k = 0; k < 30; k++) { x.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},${rnd() * .06})`; x.beginPath(); x.arc(px + rnd() * ps, py + rnd() * ps, rnd() * s * .08, 0, 7); x.fill(); }
    }
  },
};
const WALLS = {
  plain: col => (x, w, h) => { x.fillStyle = col; x.fillRect(0, 0, w, h); for (let k = 0; k < 2500; k++) { x.fillStyle = `rgba(0,0,0,${rnd() * .025})`; x.fillRect(rnd() * w, rnd() * h, 2, 2); } },
  concrete: col => (x, w, h) => { // board-formed concrete with tie holes
    x.fillStyle = col; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 9000; k++) { const v = rnd(); x.fillStyle = v < .5 ? `rgba(0,0,0,${rnd() * .07})` : `rgba(255,255,255,${rnd() * .06})`; x.beginPath(); x.arc(rnd() * w, rnd() * h, rnd() * 3, 0, 7); x.fill(); }
    for (let k = 0; k < 60; k++) { x.fillStyle = `rgba(0,0,0,${rnd() * .05})`; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 20 + rnd() * 80, 10 + rnd() * 40, rnd() * 3, 0, 7); x.fill(); }
    x.strokeStyle = 'rgba(0,0,0,.08)'; x.lineWidth = 2; for (let y = h / 4; y < h; y += h / 4) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = 'rgba(40,36,32,.55)'; x.beginPath(); x.arc((i + .5) * w / 4, (j + .5) * h / 4, 5, 0, 7); x.fill(); }
  },
  plaster: col => (x, w, h) => { // rough whitewash, worn patches
    x.fillStyle = col; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 140; k++) { x.fillStyle = `rgba(${rnd() < .6 ? '150,120,90' : '255,255,255'},${rnd() * .09})`; x.beginPath(); x.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 90, 8 + rnd() * 60, rnd() * 3, 0, 7); x.fill(); }
    for (let k = 0; k < 7000; k++) { x.fillStyle = `rgba(0,0,0,${rnd() * .05})`; x.fillRect(rnd() * w, rnd() * h, 2, 2); }
  },
  panels: col => (x, w, h) => { // white Haussmann panelling: one panel per tile
    x.fillStyle = col; x.fillRect(0, 0, w, h);
    const line = (a, b, c, d2) => { x.strokeStyle = 'rgba(120,100,80,.28)'; x.lineWidth = 4; x.strokeRect(a, b, c, d2); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 2; x.strokeRect(a + 4, b + 4, c, d2); };
    line(w * .1, h * .08, w * .8, h * .5); line(w * .1, h * .68, w * .8, h * .22);
    x.fillStyle = 'rgba(120,100,80,.18)'; x.fillRect(0, h * .63, w, 5);
  },
};

/* ---------- the four cities ---------- */
const THEMES = {
  paris: {
    palette: { wall: '#f1ebe2', ceiling: '#f7f3ec', wood: '#5b3b27', plank: '#6a4630', fabric: '#ece4d6', rug: '#e6ddcd', trim: '#d8c9b4', pale: '#f6f0e6', stone: '#ece6dc', sun: '#ffd6a0', hemi: '#fff0dc' },
    floor: FLOORS.herringbone(['#b9844f', '#a97540', '#c69460', '#b07a45']), floorScale: 2.2,
    wall: WALLS.panels('#f1ebe2'), wallScale: [1.5, 3.3], sideWall: WALLS.plain('#f1ebe2'),
    back: { kind: 'openings', frame: '#f5f0e8', openings: [{ x: -.33, w: .17, view: 'paris-side' }, { x: 0, w: .19, view: 'paris-view' }, { x: .33, w: .17, view: 'paris-side' }], others: 'paris-side', top: .15, bottom: .12 },
    exposure: 1.18, sun: 2.6, hemi: 2.1, fogColor: '#efe4d4',
    props: ['sideboard', 'tablelamp', 'balcony'],
  },
  ny: {
    palette: { wall: '#d8c9b4', ceiling: '#e8ded0', wood: '#3a281d', plank: '#2e2018', fabric: '#c98c6f', rug: '#e9e2d6', trim: '#141414', pale: '#efe6d8', stone: '#cfc6b8', sun: '#cfdcff', hemi: '#c9d4ee' },
    floor: FLOORS.herringbone(['#4a3426', '#3d2b1f', '#563d2b', '#45301f'], '#00000055'), floorScale: 2.2,
    wall: WALLS.plain('#d8c9b4'), wallScale: [3, 1], sideWall: WALLS.plain('#d8c9b4'),
    back: { kind: 'glass', view: 'ny-view', others: 'ny-view' },
    exposure: 1.05, sun: 1.1, hemi: 1.5, fogColor: '#33405a',
    props: ['sideboard', 'mushroom'],
  },
  tokyo: {
    palette: { wall: '#b9b2a6', ceiling: '#e9e1d4', wood: '#8a5a33', plank: '#9b6a3e', fabric: '#6b6a4c', rug: '#cdb48d', trim: '#7a4d2c', pale: '#f3e6cf', stone: '#b9b2a6', sun: '#ffcf8a', hemi: '#ffe7c4' },
    floor: FLOORS.planks(['#8f5e35', '#9c6a3d', '#83552f', '#a57345']), floorScale: 2.6,
    wall: WALLS.concrete('#bab3a7'), wallScale: [2.5, 1], sideWall: WALLS.concrete('#bab3a7'),
    back: { kind: 'glass', view: 'tokyo-view', others: 'tokyo-view' },
    exposure: 1.15, sun: 2.8, hemi: 1.9, fogColor: '#e8d2b0',
    props: ['credenza', 'lantern', 'paperlamp'],
  },
  amalfi: {
    palette: { wall: '#efe6d6', ceiling: '#f4ede2', wood: '#d9c8ad', plank: '#c9b391', fabric: '#f5f2ec', rug: '#d8c6a8', trim: '#e7b93a', pale: '#8fcbc6', stone: '#ece4d6', sun: '#fff0cf', hemi: '#fff6e6' },
    floor: FLOORS.terracotta(['#c9774f', '#bf6e46', '#d38459', '#b9673f']), floorScale: 1.8,
    wall: WALLS.plaster('#eee4d3'), wallScale: [3, 1], sideWall: WALLS.plaster('#eee4d3'),
    back: { kind: 'openings', frame: '#8a5f38', openings: [{ x: 0, w: .2, view: 'amalfi-view' }], others: 'amalfi-view', top: .1, bottom: .02 },
    exposure: 1.25, sun: 3, hemi: 2.2, fogColor: '#f2e6d0',
    props: ['console', 'tablelamp'],
  },
};

/* ---------- building it ---------- */
const views = {};
const viewTex = name => views[name] || (views[name] = (() => { const t = new THREE.TextureLoader().load(`./assets/dream/views/${name}.jpg`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })());
const basic = (map) => new THREE.MeshBasicMaterial({ map, toneMapped: false, fog: false });
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .7, ...extra });
let group = null, hidden = [], themed = null, savedSide = null, lamps = [];
const plane = (mat, w, h, x, y, z, ry = 0, rx = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); p.position.set(x, y, z); p.rotation.set(rx, ry, 0); p.receiveShadow = true; group.add(p); return p; };
const block = (mat, w, h, d, x, y, z, cast = true) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, z); b.castShadow = cast; b.receiveShadow = true; group.add(b); return b; };

function clear() {
  if (group) { scene.remove(group); group.traverse(o => { o.geometry?.dispose?.(); }); group = null; }
  for (const o of hidden) o.visible = true; hidden = [];
  if (D.city) D.city.visible = true;
  if (savedSide) { m.wall.map = null; m.wall.needsUpdate = true; savedSide = null; }
  lamps = [];
}

function build(key) {
  clear(); themed = key;
  const T = THEMES[key], home = D.home, design = D.design;
  if (!T || !home || !design) { D.refresh(); return; }
  const id = design.house.id, { width: w, depth: d, height: h } = houses[id], z0 = -d / 2;
  group = new THREE.Group(); group.name = 'city-theme'; scene.add(group);
  // the teammate's glass back wall (frames, rails, base and head pieces) gives way to this city's real back wall
  home.children.forEach(o => { if (Math.abs(o.position.z - z0) < .02) { o.visible = false; hidden.push(o); } });
  if (D.city) D.city.visible = false;
  // side and partition walls: the city's wall surface
  savedSide = true; m.wall.map = canvasTex(512, 256, T.sideWall, [4, 1]); m.wall.needsUpdate = true;
  // floor
  const floor = canvasTex(1024, 1024, T.floor, [w / T.floorScale, d / T.floorScale]);
  plane(std('#ffffff', { map: floor, roughness: .55 }), w, d, 0, .004, 0, 0, -Math.PI / 2);
  // back wall
  const [L, R] = roomBounds(id, 'living'), lw = R - L, lc = (L + R) / 2;
  const wallMat = std('#ffffff', { map: canvasTex(512, 1024, T.wall, [1, 1]), roughness: .9 });
  const wallSeg = (x0, x1, y0, y1) => { if (x1 - x0 < .01 || y1 - y0 < .01) return; const m2 = wallMat.clone(); m2.map = wallMat.map.clone(); m2.map.repeat.set((x1 - x0) / T.wallScale[0], (y1 - y0) / T.wallScale[1]); m2.map.needsUpdate = true; block(m2, x1 - x0, y1 - y0, .2, (x0 + x1) / 2, (y0 + y1) / 2, z0, false); };
  const B = T.back;
  if (B.kind === 'glass') {
    // the photo's own window (mullions and all) is the glass: right at the wall, so its frames sit where frames are
    plane(basic(viewTex(B.view)), lw, h * .9, lc, h * .47, z0 - .01);
    const tex = viewTex(B.others).clone(); tex.wrapS = THREE.MirroredRepeatWrapping; tex.repeat.set(.5, 1); tex.offset.set(.25, 0); tex.needsUpdate = true;
    for (const [a, b] of [[-w / 2, L], [R, w / 2]]) plane(basic(tex), b - a, h * .9, (a + b) / 2, h * .47, z0 - .01);
    block(std(m.trim.color), w, h * .05, .22, 0, h * .025, z0, false); block(std(m.trim.color), w, h * .07, .22, 0, h * .965, z0, false);
  } else {
    // a solid wall with real openings; each opening looks out at the city view, set back so it moves as you walk
    const frameMat = std(B.frame, { roughness: .5 });
    const yb = h * B.bottom, yt = h * (1 - B.top);
    const ops = B.openings.map(o => ({ ...o, x0: lc + (o.x - o.w / 2) * lw, x1: lc + (o.x + o.w / 2) * lw }));
    for (const room of ['bedroom', 'kitchen']) { const [a, b] = roomBounds(id, room); const c = (a + b) / 2, ow = Math.min(1.6, (b - a) * .3); ops.push({ x0: c - ow / 2, x1: c + ow / 2, view: B.others }); }
    ops.sort((a, b) => a.x0 - b.x0);
    let x = -w / 2;
    for (const o of ops) {
      wallSeg(x, o.x0, 0, h); wallSeg(o.x0, o.x1, 0, yb); wallSeg(o.x0, o.x1, yt, h); x = o.x1;
      const ow = o.x1 - o.x0, oh = yt - yb, oc = (o.x0 + o.x1) / 2;
      for (const s of [-1, 1]) block(frameMat, .07, oh, .26, oc + s * ow / 2, yb + oh / 2, z0, false);
      block(frameMat, ow + .14, .07, .26, oc, yt, z0, false); block(frameMat, ow + .14, .05, .3, oc, yb, z0 + .02, false);
      if (key === 'paris') { block(frameMat, .04, oh, .06, oc, yb + oh / 2, z0 - .05, false); block(frameMat, ow, .035, .06, oc, yb + oh * .78, z0 - .05, false); } // French window bars
      const back = 7, k = (3 + back) / 3; // view plane sits 7 m out; sized so a step left or right never shows its edge
      plane(basic(viewTex(o.view)), ow * k * 1.25, oh * k * 1.25, oc, yb + oh * .5, z0 - back);
    }
    wallSeg(x, w / 2, 0, h);
    if (key === 'paris') { // ceiling cornice
      block(std('#f5f0e8'), w, .12, .16, 0, h - .06, z0 + .1, false);
    }
  }
  props(T, key, { w, d, h, z0, L, R, lc, lw });
  D.refresh();
}

function props(T, key, { h, z0, lc, lw }) {
  const walnut = std(T.palette.wood, { roughness: .45 }), shadeMat = std('#fff3dc', { emissive: '#ffcf8a', emissiveIntensity: .9, roughness: .9 });
  const lamp = (x, y, z, s = 1, color = '#ffc98a') => { const l = new THREE.PointLight(color, 4 * s, 4.5, 1.6); l.position.set(x, y, z); group.add(l); lamps.push(l); return l; };
  for (const p of T.props) {
    if (p === 'sideboard') { // a long walnut sideboard under the centre window (the turntable goes here)
      block(walnut, 2.6, .62, .48, lc, .41, z0 + .36); for (const s of [-1, 1]) block(std('#222'), .04, .1, .04, lc + s * 1.2, .05, z0 + .36);
      block(std(shade(T.palette.wood, -.06), { roughness: .4 }), 2.56, .02, .44, lc, .73, z0 + .36);
    }
    if (p === 'credenza') { block(std('#1e1d1b', { roughness: .5 }), lw * .62, .5, .45, lc, .25, z0 + .36); block(std('#2a2826'), lw * .62, .02, .45, lc, .51, z0 + .36); }
    if (p === 'console') { block(std('#e8e0d0', { roughness: .85 }), 2.4, .8, .5, lc + lw * .3, .4, z0 + .4); }
    if (p === 'tablelamp') { const x = key === 'amalfi' ? lc + lw * .2 : lc + 1.0, y = key === 'amalfi' ? .8 : .72; block(std('#e9dcc4'), .16, .3, .16, x, y + .15, z0 + .36); const sh = new THREE.Mesh(new THREE.CylinderGeometry(.13, .2, .22, 24), shadeMat); sh.position.set(x, y + .42, z0 + .36); group.add(sh); lamp(x, y + .42, z0 + .5, .8); }
    if (p === 'mushroom') { const x = lc + 1.0; block(std('#6a4a2c', { roughness: .3 }), .12, .3, .12, x, .87, z0 + .36); const sh = new THREE.Mesh(new THREE.SphereGeometry(.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), shadeMat); sh.position.set(x, 1.02, z0 + .36); group.add(sh); lamp(x, 1, z0 + .55, 1.2); }
    if (p === 'lantern') { const sh = new THREE.Mesh(new THREE.SphereGeometry(.42, 32, 20), std('#fff1d6', { emissive: '#ffc77a', emissiveIntensity: 1.1, roughness: 1 })); sh.position.set(lc, h - .62, z0 + 2.2); group.add(sh); lamp(lc, h - .7, z0 + 2.2, 1.4); }
    if (p === 'paperlamp') { const x = lc + lw * .22; const sh = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, .4, 24), shadeMat); sh.position.set(x, .78, z0 + .4); group.add(sh); lamp(x, .8, z0 + .6, .9); }
    if (p === 'balcony') { const rail = std('#2b2a28', { roughness: .4, metalness: .6 }); for (let i = -14; i <= 14; i++) block(rail, .02, .9, .02, lc + i * .12, .45, z0 - .6, false); block(rail, 3.6, .04, .04, lc, .9, z0 - .6, false); }
  }
}

/* ---------- palette, light and exposure ---------- */
D.retarget = target => {
  const T = THEMES[themed]; if (!T) return;
  for (const [k, v] of Object.entries(T.palette)) target[k]?.set(v);
};
D.rebuilt = () => { if (themed) build(themed); };
let base = null;
const applyLight = () => {
  const T = THEMES[themed];
  if (!base) base = { exposure: renderer.toneMappingExposure, sun: sun.intensity, hemi: hemi.intensity, bg: scene.background?.clone?.() };
  renderer.toneMappingExposure = T ? T.exposure : base.exposure;
  sun.intensity = T ? T.sun : base.sun; hemi.intensity = T ? T.hemi : base.hemi;
  window.dreamLights = { ...window.dreamLights, themed: Boolean(T) };
};
D.theme = () => themed;
D.themes = THEMES;
D.lamps = () => lamps;

subscribe(s => {
  const key = cityKey(s);
  if (key === themed && (group || !key)) return;
  if (!key) { themed = null; clear(); D.refresh(); applyLight(); return; }
  build(key); applyLight();
});
