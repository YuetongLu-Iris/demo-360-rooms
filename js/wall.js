import * as THREE from '../vendor/three.module.js';
import { assetURL, manifest } from './assets.js';
import { houses, option, roomBounds, rooms } from './prompts.js';
import { layout, roomCenter } from './layout.js';
import { angleDelta, cameraPosition, DOOR_HALF_WIDTH, followPosition } from './navigation.js';
import { publishCamera, sessionNow, subscribe } from './sync.js';
import { cameraYaw } from './state.js';

const canvas = document.getElementById('wall');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, context: canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }) });
} catch (error) {
  document.getElementById('webgl-error').hidden = false;
  throw error;
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.22;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#e3edeb');
const camera = new THREE.PerspectiveCamera(49, 1, .08, 180);
camera.rotation.order = 'YXZ';
function resize() {
  const { innerWidth: w, innerHeight: h } = window;
  const aspect = w / Math.max(h, 1);
  camera.aspect = aspect;
  camera.fov = aspect > 2.6 ? 38 : 49;
  camera.updateProjectionMatrix();
  const cap = w > 3000 ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap, renderer.capabilities.maxTextureSize / Math.max(w, h)));
  renderer.setSize(w, h, false);
}
window.addEventListener('resize', resize);
resize();

const hemi = new THREE.HemisphereLight('#fff9e7', '#bc9e83', 2);
const sun = new THREE.DirectionalLight('#fff1d5', 2.5);
sun.position.set(-13, 15, -15);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 16, bottom: -16, far: 68 });
sun.shadow.normalBias = .035;
const fill = new THREE.DirectionalLight('#fff2d7', .75);
fill.position.set(0, 5, 8);
scene.add(hemi, sun, fill);

const mat = (color, roughness = .75) => new THREE.MeshStandardMaterial({ color, roughness });
const m = {
  wall: mat('#f8e8d1'), ceiling: mat('#fff9ec'), wood: mat('#c99463'), plank: mat('#d6a87c'),
  rug: mat('#e4b98b'), fabric: mat('#e4b98b'), trim: mat('#a96040'), pale: mat('#fff6e6'),
  stone: mat('#e3d9c7', .32), greenery: mat('#69865e'), leaf: mat('#8fa374'), metal: mat('#735848', .35),
};
const geometries = { box: new THREE.BoxGeometry(), sphere: new THREE.SphereGeometry(1, 14, 10), cylinder: new THREE.CylinderGeometry(.79, 1, 1, 16), cone: new THREE.ConeGeometry(1, 1, 4) };
function shape(parent, geometry, material, w, h, d, x, y, z, ry = 0, shadows = true) {
  const mesh = new THREE.Mesh(geometries[geometry], material);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  parent.add(mesh);
  return mesh;
}
const box = (group, material, w, h, d, x, y, z, shadows = true) => shape(group, 'box', material, w, h, d, x, y, z, 0, shadows);
function plant(group, x, z, scale = 1, y = 0) {
  shape(group, 'cylinder', m.stone, .28 * scale, .46 * scale, .28 * scale, x, y + .23 * scale, z);
  shape(group, 'cylinder', m.wood, .045 * scale, .75 * scale, .045 * scale, x, y + .69 * scale, z);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    shape(group, 'sphere', i % 2 ? m.greenery : m.leaf, .31 * scale, .23 * scale, .22 * scale, x + Math.sin(a) * .32 * scale, y + (1.05 + i * .045) * scale, z + Math.cos(a) * .28 * scale, a);
  }
}
function chair(g, w, d, x, z, height = .48) {
  box(g, m.wood, w * .82, height, d * .78, x, height / 2, z);
  box(g, m.fabric, w, .16, d, x, height, z);
  box(g, m.fabric, w, height, .14, x, height * 1.49, z + d * .43);
}
function furniture(g, f) {
  const { type, x, z, w, d } = f;
  if (type === 'plant') { plant(g, x, z); return; }
  if (type === 'chair') { chair(g, w, d, x, z); return; }
  if (type === 'sofa') {
    box(g, m.wood, w * .93, .24, d * .88, x, .12, z);
    box(g, m.fabric, w, .35, d, x, .36, z);
    box(g, m.fabric, w, .48, .24, x, .72, z + d * .39);
    for (const n of [-1, 1]) {
      box(g, m.fabric, .27, .42, d, x + n * (w / 2 - .14), .61, z);
      const cushion = box(g, n > 0 ? m.pale : m.trim, .42, .42, .16, x + n * w * .28, .72, z + .19);
      cushion.rotation.z = n * .2;
    }
    box(g, m.rug, w + .85, .025, 2.8, x, .018, z - .68);
    return;
  }
  if (type === 'bed') {
    box(g, m.wood, w, .25, d, x, .25, z);
    box(g, m.pale, w * .98, .25, d * .97, x, .48, z);
    box(g, m.fabric, w, .17, d * .72, x, .61, z - d * .13);
    box(g, m.trim, w * 1.07, 1.15, .18, x, .65, z + d * .49);
    for (const n of [-1, 1]) box(g, m.pale, w * .39, .14, .42, x + n * w * .24, .67, z + d * .29);
    box(g, m.rug, w + .92, .025, d + .86, x, .018, z - .03);
    return;
  }
  if (type === 'counter') {
    box(g, m.wood, w, .94, d, x, .47, z);
    box(g, m.stone, w + .08, .09, d + .08, x, .99, z);
    box(g, m.stone, w, .61, .34, x, 1.34, z + d * .35);
    box(g, m.wood, w, .42, .41, x, 2.08, z + d * .26);
    for (let i = -2; i <= 2; i++) box(g, m.metal, .18, .025, .035, x + i * w / 5, .72, z - d * .505);
    return;
  }
  const height = { side: .55, bench: .43, dining: .79, coffee: .39 }[type];
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    box(g, m.wood, .065, height, .065, x + a * w * .4, height / 2, z + b * d * .4);
  }
  box(g, type === 'bench' ? m.fabric : m.stone, w, .1, d, x, height, z);
  if (type === 'dining') for (const n of [-1, 1]) {
    chair(g, .52, .53, x + n * w * .28, z + .88, .42);
    const opposite = new THREE.Group();
    opposite.rotateY(Math.PI);
    opposite.position.set(x + n * w * .28, 0, z - .88);
    chair(opposite, .52, .53, 0, 0, .42);
    g.add(opposite);
  }
  if (type === 'coffee' || type === 'dining') {
    shape(g, 'cylinder', m.trim, .12, .22, .12, x + w * .23, height + .14, z);
    box(g, m.pale, .34, .04, .24, x - w * .23, height + .07, z);
  }
  if (type === 'side') {
    shape(g, 'cylinder', m.metal, .036, .32, .036, x, height + .2, z);
    shape(g, 'cylinder', m.pale, .17, .23, .17, x, height + .41, z);
  }
}

function makeHome(id) {
  const g = new THREE.Group();
  const { width: w, depth: d, height: h, patio } = houses[id];
  const grand = id === 'mansion';
  const loft = id === 'townhouse_loft';
  const family = id === 'single_family';
  const ceiling = box(g, m.ceiling, w, .16, d, 0, h + .08, 0);
  ceiling.castShadow = false;
  const planks = 27;
  for (let i = 0; i < planks; i++) {
    for (let j = 0; j < 4; j++) {
      const offset = (i % 3) * d / 16;
      const a = Math.max(-d / 2, j * d / 3 - offset - d / 2);
      const b = Math.min(d / 2, (j + 1) * d / 3 - offset - d / 2);
      if (b > a + .012) box(g, (i + 2 * j) % 4 === 0 ? m.plank : m.wood, w / planks - .012, .11, b - a - .012, (i + .5) * w / planks - w / 2, -.055, (a + b) / 2);
    }
  }
  box(g, m.wall, w, h, .19, 0, h / 2, d / 2 + .08);
  for (const n of [-1, 1]) box(g, m.wall, .19, h, d, n * (w / 2 + .08), h / 2, 0);
  const base = family ? .65 : .26;
  box(g, m.wall, w, base, .21, 0, base / 2, -d / 2);
  box(g, m.wall, w, .35, .21, 0, h - .175, -d / 2);
  const frames = grand ? 10 : loft ? 14 : family ? 12 : 6;
  for (let i = 0; i <= frames; i++) {
    const x = (i / frames - .5) * w;
    shape(g, grand ? 'cylinder' : 'box', loft ? m.metal : m.trim, grand ? .22 : .10, h, grand ? .22 : .16, x, h / 2, -d / 2);
  }
  if (family || loft || grand) box(g, loft ? m.metal : m.trim, w, loft ? .12 : .08, .12, 0, h * (grand ? .77 : .58), -d / 2);
  for (const x of [roomBounds(id, 'living')[0], roomBounds(id, 'living')[1]]) {
    for (const n of [-1, 1]) box(g, m.wall, .2, h, d / 2 - DOOR_HALF_WIDTH, x, h / 2, n * (d / 4 + DOOR_HALF_WIDTH / 2));
    box(g, m.wall, .21, h - 2.55, 2.2, x, (h + 2.55) / 2, 0);
  }
  box(g, m.stone, w, .14, patio, 0, -.04, -d / 2 - patio / 2);
  box(g, m.trim, w, .06, .09, 0, id === 'condo' ? .95 : .53, -d / 2 - patio);
  for (let i = 0; i < 7; i++) {
    const x = (i / 6 - .5) * (w - .4);
    box(g, m.trim, .06, id === 'condo' ? .95 : .53, .06, x, id === 'condo' ? .47 : .26, -d / 2 - patio);
    if (family || (grand && i % 2 === 0)) plant(g, x + .45, -d / 2 - patio * .64, family ? 1.05 : 1.3);
  }
  if (loft || grand || family) {
    for (let i = -2; i <= 2; i++) box(g, loft ? m.metal : m.wood, w, grand ? .18 : .24, .22, 0, h - .12, i * d / 5.7);
  }
  if (grand) for (const x of [-3.2, 3.2]) {
    shape(g, 'cylinder', m.stone, .22, h, .22, x, h / 2, -d * .35);
    box(g, m.stone, .56, .18, .56, x, .09, -d * .35);
  }
  for (const room of Object.keys(rooms)) {
    const x = roomCenter(id, room);
    const r = grand ? .52 : .32;
    shape(g, 'cylinder', m.metal, .02, .6, .02, x, h - .3, -d * .14);
    shape(g, 'cylinder', m.pale, r, .22, r, x, h - .65, -d * .14);
    box(g, m.wood, 1.4, 1.02, .075, x + 1.1, 1.77, d / 2 - .04);
    box(g, m.pale, 1.32, .94, .078, x + 1.1, 1.77, d / 2 - .075);
    shape(g, 'sphere', m.trim, .34, .26, .026, x + .96, 1.82, d / 2 - .13);
    shape(g, 'sphere', m.rug, .35, .16, .032, x + 1.28, 1.63, d / 2 - .14);
  }
  layout(id).forEach(f => furniture(g, f));
  return g;
}

const horizon = new THREE.Mesh(new THREE.SphereGeometry(110, 32, 20), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, toneMapped: false }));
horizon.scale.x = -1;
scene.add(horizon);

function skyTexture(city) {
  const surface = document.createElement('canvas');
  surface.width = 512;
  surface.height = 256;
  const ctx = surface.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, surface.height);
  sky.addColorStop(0, city.sky[0]);
  sky.addColorStop(.35, city.sky[0]);
  sky.addColorStop(.49, city.sky[1]);
  sky.addColorStop(.55, city.sky[1]);
  sky.addColorStop(1, city.ground);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, surface.width, surface.height);
  const glow = ctx.createRadialGradient(134, 100, 3, 134, 100, 37);
  glow.addColorStop(0, '#fff9da');
  glow.addColorStop(1, '#fff5d000');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, surface.width, surface.height);
  const texture = new THREE.CanvasTexture(surface);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
let skyRevision = 0;
function applySky(city) {
  const revision = ++skyRevision;
  function set(texture) {
    horizon.material.map?.dispose();
    horizon.material.map = texture;
    horizon.material.needsUpdate = true;
  }
  set(skyTexture(option('city', city)));
  manifest.then(({ skyboxes }) => {
    if (revision !== skyRevision || !skyboxes?.[city]) return;
    new THREE.TextureLoader().load(assetURL(skyboxes[city]), texture => {
      if (revision !== skyRevision) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      set(texture);
    }, undefined, () => {});
  });
}

function makeCity(id) {
  const g = new THREE.Group();
  const city = option('city', id);
  const outside = (color, roughness) => {
    const material = mat(color, roughness);
    material.userData.city = true;
    return material;
  };
  const ground = outside(city.ground);
  const water = outside(id === 'lisbon' ? '#85b5bd' : '#82adbe', .6);
  const foliage = outside(id === 'tokyo' ? '#d3a7ae' : '#71947a');
  const tones = {
    san_francisco: ['#f3e4cb','#bec6c4','#dbb9a2'],
    tokyo: ['#c7d8dd','#dfd0dc','#dfdfe0'],
    lisbon: ['#f5d4ad','#fae4c5','#f0b69b'],
    new_york: ['#c4cbd1','#d4cbc2','#aabccd'],
  }[id].map(hex => outside(hex));
  const roof = outside('#b96c54');
  const landmark = outside(id === 'tokyo' ? '#d55749' : '#9d493b');
  const light = outside('#f5eee3');
  box(g, id === 'san_francisco' || id === 'lisbon' ? water : ground, 145, .12, 120, 0, -3.6, -53, false);
  const low = id === 'lisbon' || id === 'san_francisco';
  for (let i = 0; i < 22; i++) {
    const x = (i - 10.5) * 3.25;
    const a = ((i * 17 + 5) % 23) / 23;
    const h = (low ? 1.7 : 3) + a * (low ? 5 : 11.5);
    const z = -21 - (i * 11 % 19);
    const width = 1.7 + a * 1.45;
    box(g, tones[i % 3], width, h, 1.65, x, -3.5 + h / 2, z, false);
    if (id === 'lisbon') shape(g, 'cone', roof, width * .75, .76, 1.31, x, h - 3.14, z, Math.PI / 4, false);
    else if (i % 3 === 0) box(g, tones[(i + 1) % 3], width * .72, .73, 1.16, x, h - 3.21, z, false);
    for (let row = 1; row < Math.min(8, Math.floor(h)); row++) {
      box(g, light, width * .71, .11, .025, x, -3.5 + row + .29, z + .834, false);
    }
  }
  if (id === 'san_francisco') {
    for (const [x, z, size] of [[-18,-30,12],[18,-33,13],[-26,-41,17]]) {
      shape(g, 'sphere', ground, size, size / 3, size * .58, x, -4.3, z, 0, false);
    }
    const z = -21;
    box(g, landmark, 19, .25, .48, 0, 1.1, z, false);
    for (const x of [-5.2, 5.2]) {
      for (const offset of [-.62, .62]) box(g, landmark, .26, 7.6, .41, x + offset, 1.2, z, false);
      for (const y of [2.1, 3.8, 4.65]) box(g, landmark, 1.43, .17, .43, x, y, z, false);
    }
    const cable = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 49 }, (_, i) => {
      const x = (i / 48 - .5) * 19;
      const y = Math.abs(x) <= 5.2 ? 1.55 + 3.25 * (x / 5.2) ** 2 : 4.8 - .68 * (Math.abs(x) - 5.2);
      return new THREE.Vector3(x, y, z + .28);
    }));
    const cableMaterial = new THREE.LineBasicMaterial({ color: '#a74f42' });
    cableMaterial.userData.city = true;
    g.add(new THREE.Line(cable, cableMaterial));
  } else if (id === 'tokyo') {
    const x = 1.4;
    const z = -24;
    for (const [y, width, height, material] of [[-1.8,2.6,3.3,landmark], [.7,1.9,2.4,light], [2.5,1.45,2.4,landmark], [4.35,.96,1.85,light], [5.5,.64,1.2,landmark], [6.36,.26,1.05,light], [7.15,.14,1.05,landmark]]) {
      shape(g, 'cylinder', material, width, height, width, x, y, z, 0, false);
    }
    box(g, landmark, 2.7, .42, 2.7, x, 1.05, z, false);
  } else if (id === 'lisbon') {
    box(g, tones[1], 4.15, 5.7, 2.65, .8, -.6, -21, false);
    for (const x of [-1.1,.05,1.55,2.7]) box(g, tones[1], .59, .8, .6, x, 2.56, -19.81, false);
    shape(g, 'cone', roof, 2.16, 1.82, 1.46, .8, 3.56, -21.4, Math.PI / 4, false);
  } else {
    const x = -.8;
    box(g, tones[0], 2.25, 11.9, 2, x, 2.45, -24, false);
    box(g, tones[0], 1.56, 1.35, 1.5, x, 9, -24, false);
    box(g, tones[0], .92, 1.1, .92, x, 10.15, -24, false);
    box(g, light, .13, 1.95, .13, x, 11.5, -24, false);
    for (let i = 0; i < 9; i++) shape(g, 'sphere', foliage, .9, 1.3, .9, (i - 4) * 2.1, -1.73, -12 - (i % 2) * 2, 0, false);
  }
  return g;
}

function removeCity(city) {
  scene.remove(city);
  const materials = new Set();
  city.traverse(mesh => {
    if (mesh.material?.userData.city) materials.add(mesh.material);
    if (mesh.isLine) mesh.geometry.dispose();
  });
  for (const material of materials) material.dispose();
}

const transition = document.getElementById('scene-transition');
const noMotion = matchMedia('(prefers-reduced-motion: reduce)');
const target = Object.fromEntries(['wall','ceiling','wood','plank','rug','fabric','trim','pale','stone','sun','hemi'].map(key => [key, new THREE.Color()]));
let current;
let home;
let city;
let shownHouse;
let shownCity;
let transitionTimer = null;
function setTargets() {
  const [wall, wood, textile, trim, warmth] = option('tone', current.selections.tone).colors;
  target.wall.set(wall);
  target.ceiling.set('#fff9ec').lerp(target.wall, .14);
  target.wood.set(wood);
  target.plank.copy(target.wood).lerp(target.ceiling, .14);
  target.fabric.set(textile);
  target.rug.copy(target.fabric).lerp(target.trim.set(trim), .22);
  target.pale.copy(target.ceiling).lerp(target.fabric, .22);
  target.stone.copy(target.ceiling).lerp(target.wood, .17);
  target.sun.set(option('city', current.selections.city).light).lerp(new THREE.Color(warmth), .52);
  target.hemi.copy(target.sun).lerp(target.ceiling, .65);
}
function applyScene() {
  const selected = current.selections;
  if (shownHouse !== selected.house) {
    if (home) scene.remove(home);
    home = makeHome(selected.house);
    scene.add(home);
    shownHouse = selected.house;
    renderer.shadowMap.needsUpdate = true;
  }
  if (shownCity !== selected.city) {
    if (city) removeCity(city);
    city = makeCity(selected.city);
    scene.add(city);
    shownCity = selected.city;
    applySky(shownCity);
  }
}
function updateScene() {
  if (shownHouse === current.selections.house && shownCity === current.selections.city) return;
  if (!home || noMotion.matches) { applyScene(); return; }
  if (transitionTimer !== null) return;
  transition.classList.add('visible');
  transitionTimer = window.setTimeout(() => {
    applyScene();
    transitionTimer = null;
    transition.classList.remove('visible');
  }, 170);
}

let lastTime = performance.now();
let lastPublish = 0;
let cameraHouse;
let cameraRoom;
function draw(time) {
  requestAnimationFrame(draw);
  if (!current || document.hidden) { lastTime = time; return; }
  const dt = Math.min((time - lastTime) / 1000, .05);
  lastTime = time;
  const fade = 1 - Math.exp(-dt * 3.9);
  for (const [key, value] of Object.entries(target)) {
    if (key === 'sun') sun.color.lerp(value, fade);
    else if (key === 'hemi') hemi.color.lerp(value, fade);
    else m[key].color.lerp(value, fade);
  }
  const turn = cameraYaw(current, sessionNow());
  const position = cameraPosition(current, turn, shownHouse);
  const speed = 1 - Math.exp(-dt * (current.position ? 15 : 4.1));
  if (cameraHouse !== shownHouse || (!current.position && cameraRoom !== current.room)) camera.position.set(position.x, 1.58, position.z);
  else {
    const { x, z } = followPosition(shownHouse, camera.position, position, speed);
    camera.position.set(x, 1.58, z);
  }
  cameraHouse = shownHouse;
  cameraRoom = current.room;
  camera.rotation.y += angleDelta(turn - camera.rotation.y) * speed;
  camera.rotation.x += (current.pitch - .045 - camera.rotation.x) * speed;
  renderer.render(scene, camera);
  if (!current.position && time - lastPublish > 115) {
    lastPublish = time;
    publishCamera({ house: shownHouse, room: current.room, x: camera.position.x, z: camera.position.z, yaw: camera.rotation.y, preview: window.parent !== window });
  }
}
renderer.shadowMap.autoUpdate = false;
subscribe(state => {
  const previous = current;
  current = state;
  if (previous && previous.phase === state.phase && Object.keys(state.selections).every(key => previous.selections[key] === state.selections[key])) return;
  setTargets();
  updateScene();
  const names = Object.entries(state.selections).map(([key, value]) => [key, option(key, value).label]);
  const { house, city, tone } = Object.fromEntries(names);
  document.getElementById('reveal-caption').textContent = `${house} in ${city} · ${tone}`;
  document.getElementById('reveal').classList.toggle('visible', state.phase === 'reveal');
});
requestAnimationFrame(draw);
