import * as THREE from './vendor/three.module.js';
import { RGBELoader } from './vendor/addons/loaders/RGBELoader.js';
import { EffectComposer } from './vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/addons/postprocessing/RenderPass.js';
import { GTAOPass } from './vendor/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from './vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/addons/postprocessing/OutputPass.js';

// ============================================================================
// Scene, Camera & Renderer Setup (resizes cleanly to 100vw x 100vh & 4:1 wall)
// ============================================================================
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 4096 / window.innerWidth));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x1f1d28, 0.012);
let composer = null;

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 160);
camera.rotation.order = 'YXZ';

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / h;
  camera.aspect = aspect;
  // Keep vertical FOV comfortable even on ultra-wide 4:1 (8640x2160) walls
  camera.fov = aspect > 2.6 ? 54 : 68;
  camera.updateProjectionMatrix();
  const pixelRatio = Math.min(window.devicePixelRatio, 4096 / w);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(w, h);
  if (composer) {
    composer.setPixelRatio(pixelRatio);
    composer.setSize(w, h);
  }
}
window.addEventListener('resize', onResize);
onResize();

function makeArtTexture(bg, c1, c2, c3) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 384);

  ctx.fillStyle = c1;
  ctx.beginPath();
  ctx.arc(170, 175, 115, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = c2;
  ctx.fillRect(235, 95, 185, 200);

  ctx.strokeStyle = c3;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(60, 310);
  ctx.quadraticCurveTo(256, 180, 452, 275);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBuildingWindowTexture(litColor, darkColor) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = darkColor;
  ctx.fillRect(0, 0, 128, 256);

  for (let y = 10; y < 246; y += 14) {
    for (let x = 8; x < 120; x += 16) {
      if (Math.random() > 0.38) {
        ctx.fillStyle = litColor;
        ctx.globalAlpha = 0.45 + Math.random() * 0.55;
        ctx.fillRect(x, y, 10, 7);
      }
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSkyTexture(topColor, midColor, horizonColor) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topColor);
  grad.addColorStop(0.48, midColor);
  grad.addColorStop(0.75, horizonColor);
  grad.addColorStop(1, '#10131a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function configureTexture(texture, repeatX, repeatY, isColorMap = false) {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (isColorMap) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

async function loadMaterialMaps(id, repeatX, repeatY) {
  const loader = new THREE.TextureLoader();
  const base = `./assets/textures/${id}/${id}`;
  const [map, normalMap, roughnessMap] = await Promise.all([
    loader.loadAsync(`${base}_diff_1k.jpg`),
    loader.loadAsync(`${base}_nor_gl_1k.jpg`),
    loader.loadAsync(`${base}_rough_1k.jpg`),
  ]);
  return {
    map: configureTexture(map, repeatX, repeatY, true),
    normalMap: configureTexture(normalMap, repeatX, repeatY),
    roughnessMap: configureTexture(roughnessMap, repeatX, repeatY),
  };
}

const [floorMaps, furnitureMaps, plasterMaps, linenMaps, boucleMaps, rugMaps, marbleMaps, hdrTexture] = await Promise.all([
  loadMaterialMaps('laminate_floor_02', 16, 8),
  loadMaterialMaps('oak_veneer_01', 1, 1),
  loadMaterialMaps('plastered_wall', 7, 2),
  loadMaterialMaps('rough_linen', 1.4, 1.4),
  loadMaterialMaps('curly_teddy_natural', 1.4, 1.4),
  loadMaterialMaps('poly_wool_herringbone', 3, 3),
  loadMaterialMaps('marble_01', 2, 2),
  new RGBELoader().loadAsync('./assets/textures/lebombo/lebombo_1k.hdr'),
]);

hdrTexture.mapping = THREE.EquirectangularReflectionMapping;
const pmremGenerator = new THREE.PMREMGenerator(renderer);
pmremGenerator.compileEquirectangularShader();
scene.environment = pmremGenerator.fromEquirectangular(hdrTexture).texture;
hdrTexture.dispose();
pmremGenerator.dispose();

// ============================================================================
// Shared Materials (Updated dynamically by Style Prompts)
// ============================================================================
const floorMat = new THREE.MeshStandardMaterial({
  ...floorMaps,
  color: 0xffffff,
  roughness: 0.68,
});

const wallMat = new THREE.MeshStandardMaterial({
  ...plasterMaps,
  color: 0xece6dc,
  roughness: 0.92,
});

const accentWallMat = new THREE.MeshStandardMaterial({
  ...plasterMaps,
  color: 0xd9cbb8,
  roughness: 0.92,
});

const ceilingMat = new THREE.MeshStandardMaterial({
  ...plasterMaps,
  color: 0xf4f1ec,
  roughness: 0.92,
});

const woodFurnitureMat = new THREE.MeshStandardMaterial({
  ...furnitureMaps,
  color: 0x6f4b2f,
  roughness: 0.62,
});

const sofaFabricMat = new THREE.MeshStandardMaterial({
  ...linenMaps,
  color: 0xd8cfc2,
  roughness: 0.94,
});

const accentFabricMat = new THREE.MeshStandardMaterial({
  ...boucleMaps,
  color: 0xb96846,
  roughness: 0.96,
});

const beddingMat = new THREE.MeshStandardMaterial({
  ...linenMaps,
  color: 0xffe6c6,
  roughness: 0.94,
});

const metalMat = new THREE.MeshStandardMaterial({
  color: 0x2a2d34,
  roughness: 0.32,
  metalness: 0.8,
});

const brassMat = new THREE.MeshStandardMaterial({
  color: 0xd4a962,
  roughness: 0.25,
  metalness: 0.88,
});

const stoneMat = new THREE.MeshStandardMaterial({
  ...marbleMaps,
  color: 0xe7e5e0,
  roughness: 0.34,
});

const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0xb8d4e8,
  transparent: true,
  opacity: 0.16,
  roughness: 0.08,
  metalness: 0.1,
});

const livingRugMat = new THREE.MeshStandardMaterial({
  ...rugMaps,
  color: 0xd8cbbc,
  roughness: 0.98,
});

const bedroomRugMat = new THREE.MeshStandardMaterial({
  ...rugMaps,
  color: 0xcfc9be,
  roughness: 0.98,
});

const lampShadeMat = new THREE.MeshStandardMaterial({
  color: 0xfff3de,
  emissive: 0xffc87a,
  emissiveIntensity: 0.85,
  roughness: 0.5,
});

// ============================================================================
// Lighting Setup (Updated dynamically by Lighting Prompts)
// ============================================================================
const hemiLight = new THREE.HemisphereLight(0xffe6c7, 0x3b3545, 0.72);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xffcb91, 1.8);
sunLight.position.set(10, 14, -20);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 65;
sunLight.shadow.camera.left = -18;
sunLight.shadow.camera.right = 18;
sunLight.shadow.camera.top = 12;
sunLight.shadow.camera.bottom = -12;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

const roomLights = [];
function addRoomLight(x, y, z, color, scale, distance = 11) {
  const light = new THREE.PointLight(color, 2 * scale, distance, 1.5);
  light.position.set(x, y, z);
  scene.add(light);
  roomLights.push({ light, scale });
  return light;
}

// Interior practical lights
addRoomLight(-2.6, 2.05, 1.6, 0xffd093, 1.1);   // Living floor lamp
addRoomLight(0.0, 3.1, 0.2, 0xfff0dd, 0.7);     // Living ceiling soft
addRoomLight(-11.0, 1.15, 3.1, 0xffc785, 0.85); // Bedroom nightstand L
addRoomLight(-7.8, 1.15, 3.1, 0xffc785, 0.85);  // Bedroom nightstand R
addRoomLight(8.6, 2.35, -1.2, 0xffd7a3, 1.2);   // Dining pendant
addRoomLight(9.2, 2.9, 2.4, 0xfff2e0, 0.7);     // Kitchen task light

const downlights = [];
const downlightMat = new THREE.MeshStandardMaterial({
  color: 0xffedcf,
  emissive: 0xffd18a,
  emissiveIntensity: 1.3,
  roughness: 0.4,
});

function addDownlight(x, z) {
  const fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.024, 24), downlightMat);
  fixture.position.set(x, 3.585, z);
  scene.add(fixture);

  const target = new THREE.Object3D();
  target.position.set(x, 0, z);
  scene.add(target);
  const light = new THREE.SpotLight(0xffd39a, 1.5, 7, Math.PI / 5, 0.82, 2);
  light.position.set(x, 3.57, z);
  light.target = target;
  light.castShadow = false;
  scene.add(light);
  downlights.push({ light, scale: 0.75 });
}

for (const x of [-11, -8.5, -6, -3, 0, 3, 6, 8.5, 11]) {
  addDownlight(x, -1.8);
}

const ledStripMat = new THREE.MeshStandardMaterial({
  color: 0xffd8aa,
  emissive: 0xffb35e,
  emissiveIntensity: 1.05,
  roughness: 0.55,
});
function addLedStrip(x, length, y, z) {
  const strip = new THREE.Mesh(new THREE.BoxGeometry(length, 0.025, 0.035), ledStripMat);
  strip.position.set(x, y, z);
  strip.castShadow = false;
  strip.receiveShadow = false;
  scene.add(strip);
}

for (const [x, length] of [[-9, 7.3], [0, 9.3], [9, 7.3]]) {
  addLedStrip(x, length, 3.585, -3.94);
  addRoomLight(x, 3.35, -3.25, 0xffc27b, 0.42, 6);
}
addLedStrip(9.4, 4.1, 1.99, 3.66);
addRoomLight(9.4, 1.8, 3.25, 0xffc27b, 0.24, 3.5);

// ============================================================================
// 360° Sky Dome + Stylized City Skyline Outside the Panoramic Windows
// ============================================================================
const skyGeo = new THREE.SphereGeometry(95, 32, 20);
const skyMat = new THREE.MeshBasicMaterial({
  map: makeSkyTexture('#212a4a', '#7c5368', '#f0a067'),
  side: THREE.BackSide,
  fog: false,
});
const skyDome = new THREE.Mesh(skyGeo, skyMat);
scene.add(skyDome);

// Distant water/ground plane outside
const outsidePlane = new THREE.Mesh(
  new THREE.CircleGeometry(90, 48),
  new THREE.MeshStandardMaterial({ color: 0x1a2232, roughness: 0.35, metalness: 0.45 })
);
outsidePlane.rotation.x = -Math.PI / 2;
outsidePlane.position.y = -4.5;
scene.add(outsidePlane);

// Stylized 3D city skyline surrounding the panoramic North side
const skylineGroup = new THREE.Group();
const buildingWinTex = makeBuildingWindowTexture('#ffd89b', '#1b202e');
const buildingMat = new THREE.MeshStandardMaterial({
  map: buildingWinTex,
  emissive: 0xffc57a,
  emissiveMap: buildingWinTex,
  emissiveIntensity: 0.55,
  roughness: 0.65,
});

const buildingSpecs = [
  [-28, -28, 4.5, 18, 4.5], [-21, -24, 3.8, 26, 4.0], [-14, -30, 5.2, 34, 4.8],
  [-7, -25, 3.6, 22, 3.6],  [-1, -33, 5.6, 40, 5.0],  [6, -24, 4.0, 29, 4.0],
  [13, -29, 4.8, 35, 4.4],  [20, -23, 3.8, 21, 3.8],  [27, -28, 5.0, 27, 4.8],
  [-32, -16, 4.2, 16, 4.2], [32, -16, 4.2, 19, 4.2],  [-17, -42, 6.2, 46, 6.0],
  [2, -45, 7.0, 52, 6.2],   [18, -40, 5.8, 42, 5.5],
];

for (const [bx, bz, bw, bh, bd] of buildingSpecs) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), buildingMat);
  b.position.set(bx, bh / 2 - 4.5, bz);
  skylineGroup.add(b);
}
scene.add(skylineGroup);

// ============================================================================
// Helper Builders for Architecture & Simple Furniture
// ============================================================================
function addBox(parent, w, h, d, x, y, z, mat, cast = true, receive = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

function addCylinder(parent, rt, rb, h, x, y, z, mat, seg = 20) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addPlant(parent, x, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);

  const potMat = new THREE.MeshStandardMaterial({ color: 0xc9b9a6, roughness: 0.78 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b6243, roughness: 0.65 });

  addCylinder(g, 0.24, 0.18, 0.42, 0, 0.21, 0, potMat, 16);
  addCylinder(g, 0.22, 0.22, 0.04, 0, 0.41, 0, soilMat, 16);
  addCylinder(g, 0.03, 0.04, 0.75, 0, 0.78, 0, woodFurnitureMat, 10);

  const leafCoords = [
    [0, 1.25, 0, 0.3], [0.22, 1.05, 0.14, 0.24], [-0.22, 1.08, -0.1, 0.24],
    [0.14, 0.92, -0.22, 0.22], [-0.18, 0.95, 0.2, 0.22], [0.04, 1.42, -0.06, 0.22],
  ];
  for (const [lx, ly, lz, lr] of leafCoords) {
    const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(lr, 1), leafMat);
    leaf.position.set(lx, ly, lz);
    leaf.scale.set(1.1, 0.75, 1.1);
    leaf.castShadow = true;
    g.add(leaf);
  }
  parent.add(g);
}

function addFramedArt(parent, x, y, z, w, h, rotY, colors) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  addBox(g, w + 0.08, h + 0.08, 0.04, 0, 0, 0, woodFurnitureMat, false, true);
  const artMat = new THREE.MeshStandardMaterial({
    map: makeArtTexture(...colors),
    roughness: 0.65,
  });
  addBox(g, w, h, 0.05, 0, 0, 0.01, artMat, false, false);
  parent.add(g);
}

// ============================================================================
// Apartment Shell: 3 Connected Rooms (X: -13 to +13, Z: -4 to +4, H: 3.6)
//   Bedroom:  X [-13, -5]
//   Living:   X [ -5,  5]
//   Kitchen:  X [  5, 13]
// ============================================================================
const apartment = new THREE.Group();
scene.add(apartment);

const H = 3.6;

// Floor & Ceiling
addBox(apartment, 26, 0.14, 8, 0, -0.07, 0, floorMat, false, true);
addBox(apartment, 26, 0.16, 8, 0, H + 0.08, 0, ceilingMat, false, true);

// South back wall (solid)
addBox(apartment, 26, H, 0.22, 0, H / 2, 4.11, wallMat, true, true);
// West outer wall (Bedroom)
addBox(apartment, 0.22, H, 8.2, -13.11, H / 2, 0, accentWallMat, true, true);
// East outer wall (Kitchen)
addBox(apartment, 0.22, H, 8.2, 13.11, H / 2, 0, accentWallMat, true, true);

// North panoramic window wall (knee wall + top header + slim mullions + glass)
addBox(apartment, 26, 0.42, 0.18, 0, 0.21, -4.06, wallMat, true, true);
addBox(apartment, 26, 0.34, 0.18, 0, H - 0.17, -4.06, wallMat, true, true);
addBox(apartment, 25.8, H - 0.76, 0.04, 0, 0.42 + (H - 0.76) / 2, -4.06, glassMat, false, false);

for (const mx of [-13, -9, -5, -1.6, 1.6, 5, 9, 13]) {
  addBox(apartment, 0.11, H, 0.16, mx, H / 2, -4.06, metalMat, true, true);
}

// Partition walls with wide architectural doorways (Z from -1.2 to +1.2, H=2.65)
function addPartitionWithDoorway(xPos) {
  // North segment: Z from -4 to -1.2 (length 2.8, center -2.6)
  addBox(apartment, 0.2, H, 2.8, xPos, H / 2, -2.6, wallMat, true, true);
  // South segment: Z from +1.2 to +4 (length 2.8, center +2.6)
  addBox(apartment, 0.2, H, 2.8, xPos, H / 2, 2.6, wallMat, true, true);
  // Top header over doorway: H from 2.65 to 3.6 (height 0.95, center 3.125)
  addBox(apartment, 0.2, H - 2.65, 2.4, xPos, 2.65 + (H - 2.65) / 2, 0, wallMat, true, true);
  // Subtle wood doorframe trim
  addBox(apartment, 0.24, 2.65, 0.06, xPos, 1.325, -1.2, woodFurnitureMat, false, true);
  addBox(apartment, 0.24, 2.65, 0.06, xPos, 1.325, 1.2, woodFurnitureMat, false, true);
  addBox(apartment, 0.24, 0.06, 2.46, xPos, 2.65, 0, woodFurnitureMat, false, true);
}

addPartitionWithDoorway(-5);
addPartitionWithDoorway(5);

// ============================================================================
// ROOM 1: LIVING ROOM (X: -5 to +5)
// ============================================================================
const livingGroup = new THREE.Group();
apartment.add(livingGroup);

// Area rug
addBox(livingGroup, 5.2, 0.02, 3.6, 0.1, 0.01, -0.2, livingRugMat, false, true);

// L-Shaped Modern Sofa facing panoramic window
addBox(livingGroup, 3.2, 0.34, 0.95, -0.3, 0.24, 1.15, sofaFabricMat);       // Main seat
addBox(livingGroup, 3.2, 0.54, 0.22, -0.3, 0.58, 1.54, sofaFabricMat);       // Backrest
addBox(livingGroup, 0.22, 0.44, 0.95, 1.22, 0.46, 1.15, sofaFabricMat);      // Right arm
addBox(livingGroup, 1.0, 0.34, 1.9, -1.4, 0.24, 0.35, sofaFabricMat);        // Chaise
addBox(livingGroup, 0.22, 0.44, 2.1, -1.82, 0.46, 0.45, sofaFabricMat);      // Left arm
// Accent cushions
addBox(livingGroup, 0.44, 0.38, 0.16, -1.15, 0.56, 1.32, accentFabricMat);
addBox(livingGroup, 0.44, 0.38, 0.16, 0.72, 0.56, 1.32, accentFabricMat);
// Sofa legs
for (const [lx, lz] of [[-1.75, 1.5], [1.15, 1.5], [-1.75, -0.45], [1.15, 0.8]]) {
  addCylinder(livingGroup, 0.025, 0.02, 0.1, lx, 0.05, lz, metalMat, 8);
}

// Coffee Table + Books + Mug
addBox(livingGroup, 1.45, 0.08, 0.82, 0.2, 0.42, -0.45, woodFurnitureMat);
for (const [lx, lz] of [[-0.4, -0.78], [0.8, -0.78], [-0.4, -0.12], [0.8, -0.12]]) {
  addCylinder(livingGroup, 0.025, 0.02, 0.4, lx, 0.2, lz, metalMat, 8);
}
addBox(livingGroup, 0.32, 0.05, 0.24, -0.1, 0.485, -0.42, accentFabricMat);
addBox(livingGroup, 0.28, 0.04, 0.22, -0.08, 0.53, -0.44, stoneMat);
addCylinder(livingGroup, 0.045, 0.04, 0.09, 0.42, 0.505, -0.5, stoneMat, 12);

// Accent Lounge Chair
const chair = new THREE.Group();
chair.position.set(2.35, 0, -0.7);
chair.rotation.y = -0.65;
addBox(chair, 0.82, 0.18, 0.78, 0, 0.36, 0, accentFabricMat);
addBox(chair, 0.82, 0.52, 0.16, 0, 0.66, 0.32, accentFabricMat);
for (const [lx, lz] of [[-0.34, -0.32], [0.34, -0.32], [-0.34, 0.32], [0.34, 0.32]]) {
  addCylinder(chair, 0.022, 0.018, 0.3, lx, 0.15, lz, woodFurnitureMat, 8);
}
livingGroup.add(chair);

// Media Console + Framed Screen on South Wall
addBox(livingGroup, 2.8, 0.52, 0.48, 0.1, 0.3, 3.72, woodFurnitureMat);
addBox(livingGroup, 1.85, 1.05, 0.06, 0.1, 1.52, 3.96, metalMat);
addBox(livingGroup, 1.75, 0.96, 0.07, 0.1, 1.52, 3.95, new THREE.MeshStandardMaterial({
  map: makeArtTexture('#161b26', '#e09153', '#3b577d', '#f5d29c'),
  roughness: 0.35,
}), false, false);

// Brass Floor Lamp
addCylinder(livingGroup, 0.18, 0.2, 0.04, -2.6, 0.02, 1.6, brassMat, 16);
addCylinder(livingGroup, 0.02, 0.02, 1.85, -2.6, 0.95, 1.6, brassMat, 10);
addCylinder(livingGroup, 0.22, 0.28, 0.32, -2.6, 1.92, 1.6, lampShadeMat, 18);

// Plants & Art in Living Room
addPlant(livingGroup, -4.1, -3.1, 1.15);
addPlant(livingGroup, 4.1, -3.1, 0.95);
addFramedArt(livingGroup, -3.2, 1.85, 3.97, 1.15, 0.85, Math.PI, ['#f2ede4', '#c97b54', '#2c4257', '#d9a45b']);

// ============================================================================
// ROOM 2: BEDROOM (X: -13 to -5)
// ============================================================================
const bedroomGroup = new THREE.Group();
apartment.add(bedroomGroup);

// Soft Rug
addBox(bedroomGroup, 4.0, 0.02, 3.5, -9.3, 0.01, 1.4, bedroomRugMat, false, true);

// Platform Bed facing panoramic window
addBox(bedroomGroup, 2.3, 0.26, 2.35, -9.3, 0.16, 2.4, woodFurnitureMat);      // Platform base
addBox(bedroomGroup, 2.1, 0.26, 2.15, -9.3, 0.42, 2.4, beddingMat);            // Mattress
addBox(bedroomGroup, 2.14, 0.14, 1.45, -9.3, 0.52, 2.02, accentFabricMat);     // Throw duvet
addBox(bedroomGroup, 2.42, 1.12, 0.14, -9.3, 0.72, 3.62, woodFurnitureMat);    // Headboard
// Pillows
addBox(bedroomGroup, 0.76, 0.18, 0.44, -9.8, 0.62, 3.25, beddingMat);
addBox(bedroomGroup, 0.76, 0.18, 0.44, -8.8, 0.62, 3.25, beddingMat);

// Two Nightstands + Bedside Lamps
for (const nx of [-10.95, -7.65]) {
  addBox(bedroomGroup, 0.62, 0.52, 0.48, nx, 0.28, 3.4, woodFurnitureMat);
  addCylinder(bedroomGroup, 0.08, 0.1, 0.22, nx, 0.65, 3.4, brassMat, 12);
  addCylinder(bedroomGroup, 0.14, 0.18, 0.22, nx, 0.86, 3.4, lampShadeMat, 16);
}

// Wardrobe & Dresser along West wall
addBox(bedroomGroup, 0.62, 2.35, 1.9, -12.62, 1.175, 0.4, woodFurnitureMat);
addBox(bedroomGroup, 0.04, 1.9, 0.03, -12.29, 1.2, 0.36, brassMat);
addBox(bedroomGroup, 0.04, 1.9, 0.03, -12.29, 1.2, 0.44, brassMat);

// Vanity Console + Round Brass Mirror
addBox(bedroomGroup, 0.5, 0.78, 1.4, -12.66, 0.42, -1.8, woodFurnitureMat);
const mirror = new THREE.Mesh(
  new THREE.CylinderGeometry(0.46, 0.46, 0.04, 28),
  new THREE.MeshStandardMaterial({ color: 0xdce4ee, roughness: 0.18, metalness: 0.12 })
);
mirror.rotation.z = Math.PI / 2;
mirror.position.set(-12.95, 1.55, -1.8);
bedroomGroup.add(mirror);

// Window Reading Armchair + Plant
const bedChair = new THREE.Group();
bedChair.position.set(-6.9, 0, -2.2);
bedChair.rotation.y = 0.6;
addBox(bedChair, 0.78, 0.18, 0.76, 0, 0.36, 0, sofaFabricMat);
addBox(bedChair, 0.78, 0.5, 0.16, 0, 0.65, 0.3, sofaFabricMat);
for (const [lx, lz] of [[-0.32, -0.3], [0.32, -0.3], [-0.32, 0.3], [0.32, 0.3]]) {
  addCylinder(bedChair, 0.02, 0.018, 0.3, lx, 0.15, lz, woodFurnitureMat, 8);
}
bedroomGroup.add(bedChair);
addPlant(bedroomGroup, -12.1, -3.2, 1.1);
addFramedArt(bedroomGroup, -9.3, 2.05, 3.97, 1.5, 0.9, Math.PI, ['#ece7df', '#7d9288', '#d5a87a', '#2b3440']);

// ============================================================================
// ROOM 3: KITCHEN & DINING STUDIO (X: +5 to +13)
// ============================================================================
const kitchenGroup = new THREE.Group();
apartment.add(kitchenGroup);

// Dining Table + 4 Chairs near panoramic window
addBox(kitchenGroup, 2.5, 0.08, 1.08, 8.6, 0.76, -1.35, woodFurnitureMat);
for (const [lx, lz] of [[7.5, -1.8], [9.7, -1.8], [7.5, -0.9], [9.7, -0.9]]) {
  addCylinder(kitchenGroup, 0.03, 0.025, 0.74, lx, 0.37, lz, metalMat, 10);
}
// Ceramic vase centerpiece
addCylinder(kitchenGroup, 0.08, 0.11, 0.28, 8.6, 0.94, -1.35, stoneMat, 16);

// 4 Dining Chairs
const diningChairSpecs = [
  [8.0, -2.08, 0], [9.2, -2.08, 0],
  [8.0, -0.62, Math.PI], [9.2, -0.62, Math.PI],
];
for (const [cx, cz, ry] of diningChairSpecs) {
  const dc = new THREE.Group();
  dc.position.set(cx, 0, cz);
  dc.rotation.y = ry;
  addBox(dc, 0.46, 0.06, 0.46, 0, 0.46, 0, sofaFabricMat);
  addBox(dc, 0.46, 0.44, 0.06, 0, 0.71, -0.2, woodFurnitureMat);
  for (const [lx, lz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) {
    addCylinder(dc, 0.018, 0.015, 0.45, lx, 0.225, lz, metalMat, 8);
  }
  kitchenGroup.add(dc);
}

// Hanging Pendant Lamp over Dining Table
addCylinder(kitchenGroup, 0.012, 0.012, 1.1, 8.6, 3.05, -1.35, metalMat, 8);
const pendant = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), lampShadeMat);
pendant.position.set(8.6, 2.42, -1.35);
kitchenGroup.add(pendant);

// Kitchen Counter & Upper Shelves along South Wall
addBox(kitchenGroup, 5.4, 0.88, 0.74, 9.4, 0.44, 3.6, woodFurnitureMat);
addBox(kitchenGroup, 5.46, 0.06, 0.78, 9.4, 0.91, 3.6, stoneMat);
// Sink & Faucet
addBox(kitchenGroup, 0.72, 0.04, 0.48, 8.4, 0.935, 3.58, metalMat);
addCylinder(kitchenGroup, 0.018, 0.018, 0.34, 8.4, 1.1, 3.85, brassMat, 10);
// Cooktop
addBox(kitchenGroup, 0.78, 0.03, 0.52, 10.3, 0.94, 3.58, metalMat);
// Upper Shelf + Bowls
addBox(kitchenGroup, 4.4, 0.06, 0.32, 9.4, 2.05, 3.82, woodFurnitureMat);
addCylinder(kitchenGroup, 0.14, 0.09, 0.12, 8.0, 2.14, 3.8, stoneMat, 14);
addCylinder(kitchenGroup, 0.11, 0.08, 0.16, 9.2, 2.16, 3.8, accentFabricMat, 14);
addCylinder(kitchenGroup, 0.13, 0.09, 0.14, 10.6, 2.15, 3.8, stoneMat, 14);

// Kitchen Island + 3 Bar Stools
addBox(kitchenGroup, 2.9, 0.88, 0.86, 9.4, 0.44, 1.55, woodFurnitureMat);
addBox(kitchenGroup, 2.98, 0.07, 0.94, 9.4, 0.915, 1.55, stoneMat);
for (const sx of [8.5, 9.4, 10.3]) {
  addCylinder(kitchenGroup, 0.18, 0.18, 0.06, sx, 0.66, 0.82, accentFabricMat, 16);
  addCylinder(kitchenGroup, 0.025, 0.03, 0.64, sx, 0.32, 0.82, metalMat, 10);
}

// Plant & Wall Art
addPlant(kitchenGroup, 12.1, -3.1, 1.05);
addFramedArt(kitchenGroup, 12.95, 1.85, -0.6, 1.35, 0.9, -Math.PI / 2, ['#f4efe6', '#3e6259', '#d88c58', '#1f2937']);

// ============================================================================
// Easy Prompts: Rooms, Lighting & Style Presets
// ============================================================================
const ROOM_PRESETS = {
  living:  { label: 'Living Room',      pos: new THREE.Vector3(0.1, 1.65, 2.2),  yaw: 0,     pitch: -0.05 },
  bedroom: { label: 'Bedroom',          pos: new THREE.Vector3(-8.8, 1.65, -0.4), yaw: 0.35,  pitch: -0.08 },
  kitchen: { label: 'Kitchen & Dining', pos: new THREE.Vector3(7.4, 1.65, 0.4),  yaw: -0.55, pitch: -0.06 },
};

const LIGHT_PRESETS = {
  golden: {
    name: 'Golden Hour',
    sky: ['#212a4a', '#7c5368', '#f0a067'],
    fog: 0x51444b,
    hemiSky: 0xffe6c7, hemiGround: 0x5e534b, hemiInt: 0.72,
    sunColor: 0xffcb91, sunInt: 1.65, sunPos: [10, 12, -20],
    lampInt: 2.0, winEmissive: 0.55, exposure: 0.98,
  },
  midnight: {
    name: 'Midnight City',
    sky: ['#070b18', '#121b33', '#233154'],
    fog: 0x354258,
    hemiSky: 0x6b82b8, hemiGround: 0x292b38, hemiInt: 0.42,
    sunColor: 0x8ea8e6, sunInt: 0.5, sunPos: [-12, 16, -22],
    lampInt: 3.1, winEmissive: 1.2, exposure: 0.9,
  },
  morning: {
    name: 'Morning Sun',
    sky: ['#3e7cb8', '#8ec0e4', '#f7e6ce'],
    fog: 0xcbd8e4,
    hemiSky: 0xffffff, hemiGround: 0x7b756b, hemiInt: 0.82,
    sunColor: 0xfff5e4, sunInt: 2.1, sunPos: [16, 18, -16],
    lampInt: 0.85, winEmissive: 0.12, exposure: 1.02,
  },
};

const STYLE_PRESETS = {
  oak: {
    name: 'Warm Oak',
    wood: ['#dfb47e', '#c99b68', '#8d6947'],
    wall: 0xece6dc, accentWall: 0xd9cbb8,
    furniture: 0xb18a62, sofa: 0xffe9c8, accent: 0xb96846,
  },
  zen: {
    name: 'Minimalist Zen',
    wood: ['#e8d5b8', '#d7c3a5', '#aa9577'],
    wall: 0xf2f0eb, accentWall: 0xe3dfd7,
    furniture: 0xc5aa87, sofa: 0xfff4df, accent: 0x5c7566,
  },
  velvet: {
    name: 'Velvet Lounge',
    wood: ['#76543f', '#654632', '#3d2a1e'],
    wall: 0xd9d3cc, accentWall: 0x454c5c,
    furniture: 0x59402e, sofa: 0x3b4d5e, accent: 0xc27b4b,
  },
};

let currentLightKey = 'golden';
let currentStyleKey = 'oak';

function applyLightPreset(key) {
  const p = LIGHT_PRESETS[key];
  if (!p) return;
  currentLightKey = key;

  if (skyMat.map) skyMat.map.dispose();
  skyMat.map = makeSkyTexture(...p.sky);
  skyMat.needsUpdate = true;

  scene.fog.color.setHex(p.fog);
  hemiLight.color.setHex(p.hemiSky);
  hemiLight.groundColor.setHex(p.hemiGround);
  hemiLight.intensity = p.hemiInt;

  sunLight.color.setHex(p.sunColor);
  sunLight.intensity = p.sunInt;
  sunLight.position.set(...p.sunPos);

  buildingMat.emissiveIntensity = p.winEmissive;
  lampShadeMat.emissiveIntensity = p.lampInt * 0.58;
  downlightMat.emissiveIntensity = p.lampInt * 0.65;
  ledStripMat.emissiveIntensity = p.lampInt * 0.82;
  roomLights.forEach(({ light, scale }) => {
    light.intensity = p.lampInt * scale;
  });
  downlights.forEach(({ light, scale }) => {
    light.intensity = p.lampInt * scale;
  });
  renderer.toneMappingExposure = p.exposure;
  updatePromptSummary();
}

function applyStylePreset(key) {
  const p = STYLE_PRESETS[key];
  if (!p) return;
  currentStyleKey = key;

  floorMat.color.set(p.wood[0]);
  wallMat.color.setHex(p.wall);
  accentWallMat.color.setHex(p.accentWall);
  woodFurnitureMat.color.setHex(p.furniture);
  sofaFabricMat.color.setHex(p.sofa);
  accentFabricMat.color.setHex(p.accent);
  updatePromptSummary();
}

// ============================================================================
// Player State, Smooth Room Teleport & Collision
// ============================================================================
const player = {
  pos: ROOM_PRESETS.living.pos.clone(),
  yaw: ROOM_PRESETS.living.yaw,
  pitch: ROOM_PRESETS.living.pitch,
  targetYaw: ROOM_PRESETS.living.yaw,
  targetPitch: ROOM_PRESETS.living.pitch,
  fixedAngle: false,
  speed: 3.8,
  teleportGoal: null,
};

camera.position.copy(player.pos);

function teleportToRoom(key) {
  const preset = ROOM_PRESETS[key];
  if (!preset) return;
  player.teleportGoal = preset.pos.clone();
  if (!player.fixedAngle) {
    player.targetYaw = preset.yaw;
    player.targetPitch = preset.pitch;
  }
}

function getRoomKeyForX(x) {
  if (x < -5) return 'bedroom';
  if (x > 5) return 'kitchen';
  return 'living';
}

function movePlayerWithCollision(dx, dz) {
  const radius = 0.45;
  const minX = -13 + radius;
  const maxX = 13 - radius;
  const minZ = -4 + radius;
  const maxZ = 4 - radius;

  const tryX = THREE.MathUtils.clamp(player.pos.x + dx, minX, maxX);
  const tryZ = THREE.MathUtils.clamp(player.pos.z + dz, minZ, maxZ);

  // Partition walls at X = -5 and X = +5 (doorway open at Z in [-1.02, 1.02])
  const inDoorZ = Math.abs(tryZ) < 1.02;
  let nextX = tryX;
  if (!inDoorZ) {
    for (const wallX of [-5, 5]) {
      if (player.pos.x < wallX && nextX > wallX - radius) nextX = wallX - radius;
      if (player.pos.x > wallX && nextX < wallX + radius) nextX = wallX + radius;
    }
  }

  let nextZ = tryZ;
  const nearPartition = Math.abs(nextX + 5) < radius || Math.abs(nextX - 5) < radius;
  if (nearPartition && Math.abs(nextZ) >= 1.02) {
    nextZ = Math.sign(nextZ) * 1.02;
  }

  player.pos.x = nextX;
  player.pos.z = nextZ;
}

// ============================================================================
// PUBG Two-Finger Controls (Independent Pointer IDs for Simultaneous Touch)
// ============================================================================
const joyBase = document.getElementById('joystick-base');
const joyKnob = document.getElementById('joystick-knob');
const lookPad = document.getElementById('look-pad');
const lookDot = document.getElementById('look-dot');
const fixedAngleBtn = document.getElementById('fixed-angle-btn');
const turnLeftBtn = document.getElementById('turn-left-btn');
const turnRightBtn = document.getElementById('turn-right-btn');
const angleModePill = document.getElementById('angle-mode-pill');

const joyState = { pointerId: null, x: 0, y: 0, maxR: 46 };
const lookState = { pointerId: null, lastX: 0, lastY: 0, isCanvas: false };

function updateJoystickFromEvent(e) {
  const rect = joyBase.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > joyState.maxR) {
    dx = (dx / dist) * joyState.maxR;
    dy = (dy / dist) * joyState.maxR;
  }
  joyState.x = dx / joyState.maxR;
  joyState.y = dy / joyState.maxR;
  joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
}

joyBase.addEventListener('pointerdown', (e) => {
  if (joyState.pointerId !== null) return;
  e.preventDefault();
  joyState.pointerId = e.pointerId;
  joyBase.setPointerCapture(e.pointerId);
  joyBase.classList.add('active');
  player.teleportGoal = null;
  updateJoystickFromEvent(e);
});

joyBase.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyState.pointerId) return;
  e.preventDefault();
  updateJoystickFromEvent(e);
});

function releaseJoystick(e) {
  if (e.pointerId !== joyState.pointerId) return;
  joyState.pointerId = null;
  joyState.x = 0;
  joyState.y = 0;
  joyBase.classList.remove('active');
  joyKnob.style.transform = 'translate(0px, 0px)';
}
joyBase.addEventListener('pointerup', releaseJoystick);
joyBase.addEventListener('pointercancel', releaseJoystick);

// Look / Turn Angle Pad + Direct Canvas Drag (both support simultaneous touch with joystick)
function startLook(e, targetEl, isCanvas) {
  if (lookState.pointerId !== null || e.pointerId === joyState.pointerId) return;
  if (player.fixedAngle) return;
  e.preventDefault();
  lookState.pointerId = e.pointerId;
  lookState.lastX = e.clientX;
  lookState.lastY = e.clientY;
  lookState.isCanvas = isCanvas;
  targetEl.setPointerCapture(e.pointerId);
  if (!isCanvas) lookPad.classList.add('active');
}

function moveLook(e) {
  if (e.pointerId !== lookState.pointerId || player.fixedAngle) return;
  e.preventDefault();
  const dx = e.clientX - lookState.lastX;
  const dy = e.clientY - lookState.lastY;
  lookState.lastX = e.clientX;
  lookState.lastY = e.clientY;

  const sens = lookState.isCanvas ? 0.0042 : 0.0065;
  player.targetYaw -= dx * sens;
  player.targetPitch = THREE.MathUtils.clamp(player.targetPitch - dy * sens, -0.75, 0.75);

  if (!lookState.isCanvas) {
    const dotX = THREE.MathUtils.clamp(dx * 1.4, -18, 18);
    const dotY = THREE.MathUtils.clamp(dy * 1.4, -18, 18);
    lookDot.style.transform = `translate(${dotX}px, ${dotY}px)`;
  }
}

function endLook(e) {
  if (e.pointerId !== lookState.pointerId) return;
  lookState.pointerId = null;
  lookPad.classList.remove('active');
  lookDot.style.transform = 'translate(0px, 0px)';
}

lookPad.addEventListener('pointerdown', (e) => startLook(e, lookPad, false));
lookPad.addEventListener('pointermove', moveLook);
lookPad.addEventListener('pointerup', endLook);
lookPad.addEventListener('pointercancel', endLook);

canvas.addEventListener('pointerdown', (e) => startLook(e, canvas, true));
canvas.addEventListener('pointermove', moveLook);
canvas.addEventListener('pointerup', endLook);
canvas.addEventListener('pointercancel', endLook);

// Fixed Angle Toggle & Quick 45° Turn Buttons
function setFixedAngle(locked) {
  player.fixedAngle = locked;
  fixedAngleBtn.textContent = locked ? 'Fixed: ON' : 'Fixed: OFF';
  fixedAngleBtn.classList.toggle('active', locked);
  lookPad.classList.toggle('locked', locked);
  angleModePill.textContent = locked ? 'Fixed' : 'Free';
  angleModePill.classList.toggle('locked', locked);
}

fixedAngleBtn.addEventListener('click', () => setFixedAngle(!player.fixedAngle));

turnLeftBtn.addEventListener('click', () => {
  player.targetYaw += Math.PI / 4;
});

turnRightBtn.addEventListener('click', () => {
  player.targetYaw -= Math.PI / 4;
});

// Keyboard support (WASD + Arrows + Q/E turn + F fixed lock)
const keys = new Set();
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);
  if (k === 'f') setFixedAngle(!player.fixedAngle);
  if (k === 'q') player.targetYaw += Math.PI / 4;
  if (k === 'e') player.targetYaw -= Math.PI / 4;
  if (k === '1') teleportToRoom('bedroom');
  if (k === '2') teleportToRoom('living');
  if (k === '3') teleportToRoom('kitchen');
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

// ============================================================================
// Easy Prompt Panel UI Wiring
// ============================================================================
const promptPanel = document.getElementById('prompt-panel');
const easyPromptToggle = document.getElementById('easy-prompt-toggle');
const promptChevron = document.getElementById('prompt-chevron');
const promptSummary = document.getElementById('active-prompt-summary');
const currentRoomLabel = document.getElementById('current-room-label');
const headingDegEl = document.getElementById('heading-deg');
const headingDirEl = document.getElementById('heading-dir');
const toggleHudBtn = document.getElementById('toggle-hud-btn');

easyPromptToggle.addEventListener('click', () => {
  const collapsed = promptPanel.classList.toggle('collapsed');
  promptChevron.textContent = collapsed ? '▸' : '▾';
});

toggleHudBtn.addEventListener('click', () => {
  const minimal = document.body.classList.toggle('hud-minimal');
  toggleHudBtn.textContent = minimal ? 'Show HUD' : 'HUD';
});

function updatePromptSummary() {
  promptSummary.textContent = `${STYLE_PRESETS[currentStyleKey].name} · ${LIGHT_PRESETS[currentLightKey].name}`;
}

function setActiveChip(attr, val) {
  document.querySelectorAll(`.chip[data-${attr}]`).forEach((btn) => {
    btn.classList.toggle('active', btn.dataset[attr] === val);
  });
}

document.querySelectorAll('.chip[data-room]').forEach((btn) => {
  btn.addEventListener('click', () => {
    teleportToRoom(btn.dataset.room);
    setActiveChip('room', btn.dataset.room);
  });
});

document.querySelectorAll('.chip[data-light]').forEach((btn) => {
  btn.addEventListener('click', () => {
    applyLightPreset(btn.dataset.light);
    setActiveChip('light', btn.dataset.light);
  });
});

document.querySelectorAll('.chip[data-style]').forEach((btn) => {
  btn.addEventListener('click', () => {
    applyStylePreset(btn.dataset.style);
    setActiveChip('style', btn.dataset.style);
  });
});

// ============================================================================
// Minimap Renderer (Shows 3 rooms, doorways, player position & 360° view cone)
// ============================================================================
const minimap = document.getElementById('minimap');
const mctx = minimap.getContext('2d');

function drawMinimap() {
  const w = minimap.width;
  const h = minimap.height;
  mctx.clearRect(0, 0, w, h);

  // Background
  mctx.fillStyle = 'rgba(255,255,255,0.06)';
  mctx.fillRect(0, 0, w, h);

  // Map apartment X [-13, 13] -> [4, w-4], Z [-4, 4] -> [4, h-4]
  const toMX = (x) => 4 + ((x + 13) / 26) * (w - 8);
  const toMZ = (z) => 4 + ((z + 4) / 8) * (h - 8);

  // Highlight active room
  const activeKey = getRoomKeyForX(player.pos.x);
  const roomRanges = { bedroom: [-13, -5], living: [-5, 5], kitchen: [5, 13] };
  const [rx1, rx2] = roomRanges[activeKey];
  mctx.fillStyle = 'rgba(245, 185, 113, 0.16)';
  mctx.fillRect(toMX(rx1), 4, toMX(rx2) - toMX(rx1), h - 8);

  // Outer walls
  mctx.strokeStyle = 'rgba(255,255,255,0.45)';
  mctx.lineWidth = 1.5;
  mctx.strokeRect(4, 4, w - 8, h - 8);

  // Partition walls with doorway gap
  for (const wx of [-5, 5]) {
    const mx = toMX(wx);
    mctx.beginPath();
    mctx.moveTo(mx, 4);
    mctx.lineTo(mx, toMZ(-1.2));
    mctx.moveTo(mx, toMZ(1.2));
    mctx.lineTo(mx, h - 4);
    mctx.stroke();
  }

  // Player view cone
  const px = toMX(player.pos.x);
  const pz = toMZ(player.pos.z);
  const forwardAngle = -player.yaw - Math.PI / 2;

  mctx.fillStyle = 'rgba(245, 185, 113, 0.34)';
  mctx.beginPath();
  mctx.moveTo(px, pz);
  mctx.arc(px, pz, 18, forwardAngle - 0.45, forwardAngle + 0.45);
  mctx.closePath();
  mctx.fill();

  // Player dot
  mctx.fillStyle = '#f5b971';
  mctx.beginPath();
  mctx.arc(px, pz, 3.6, 0, Math.PI * 2);
  mctx.fill();
}

// ============================================================================
// Main Animation Loop
// ============================================================================
let lastTime = performance.now();
let lastRoomKey = 'living';

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  // Combine virtual joystick + keyboard movement
  let inputX = joyState.x;
  let inputY = joyState.y;
  if (keys.has('w') || keys.has('arrowup')) inputY -= 1;
  if (keys.has('s') || keys.has('arrowdown')) inputY += 1;
  if (keys.has('a') || keys.has('arrowleft')) inputX -= 1;
  if (keys.has('d') || keys.has('arrowright')) inputX += 1;

  const mag = Math.hypot(inputX, inputY);
  if (mag > 1) {
    inputX /= mag;
    inputY /= mag;
  }

  if (mag > 0.05) {
    player.teleportGoal = null;
    // Forward vector from yaw
    const sinY = Math.sin(player.yaw);
    const cosY = Math.cos(player.yaw);
    const forward = -inputY;
    const strafe = inputX;
    const dx = (-sinY * forward + cosY * strafe) * player.speed * dt;
    const dz = (-cosY * forward - sinY * strafe) * player.speed * dt;
    movePlayerWithCollision(dx, dz);
  } else if (player.teleportGoal) {
    player.pos.lerp(player.teleportGoal, Math.min(1, dt * 6));
    if (player.pos.distanceTo(player.teleportGoal) < 0.04) {
      player.pos.copy(player.teleportGoal);
      player.teleportGoal = null;
    }
  }

  // Smooth camera angle interpolation
  player.yaw += (player.targetYaw - player.yaw) * Math.min(1, dt * 12);
  player.pitch += (player.targetPitch - player.pitch) * Math.min(1, dt * 12);

  camera.position.copy(player.pos);
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;

  // Update room badge & active room chip when walking across doorways
  const roomKey = getRoomKeyForX(player.pos.x);
  if (roomKey !== lastRoomKey) {
    lastRoomKey = roomKey;
    currentRoomLabel.textContent = ROOM_PRESETS[roomKey].label;
    setActiveChip('room', roomKey);
  }

  // Update compass HUD
  const deg = ((Math.round((-player.yaw * 180) / Math.PI) % 360) + 360) % 360;
  headingDegEl.textContent = `${deg}°`;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  headingDirEl.textContent = dirs[Math.round(deg / 45) % 8];

  drawMinimap();
  composer.render();
}

applyLightPreset('golden');
applyStylePreset('oak');
const startupParams = new URLSearchParams(window.location.search);
const startupStyle = startupParams.get('style');
const startupLight = startupParams.get('light');
const startupRoom = startupParams.get('room');
if (startupStyle && STYLE_PRESETS[startupStyle]) {
  applyStylePreset(startupStyle);
  setActiveChip('style', startupStyle);
}
if (startupLight && LIGHT_PRESETS[startupLight]) {
  applyLightPreset(startupLight);
  setActiveChip('light', startupLight);
}
if (startupRoom && ROOM_PRESETS[startupRoom]) {
  teleportToRoom(startupRoom);
  setActiveChip('room', startupRoom);
}

scene.traverse((object) => {
  if (!object.isMesh) return;
  const materials = Array.isArray(object.material) ? object.material : [object.material];
  materials.forEach((material) => {
    if (material && material.envMapIntensity !== undefined) material.envMapIntensity = 0.48;
  });
});

composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const gtaoPass = new GTAOPass(
  scene,
  camera,
  window.innerWidth,
  window.innerHeight,
  undefined,
  { radius: 0.32, distanceExponent: 1.2, thickness: 0.12, distanceFallOff: 1, scale: 0.7, samples: 8 },
  { radius: 4, rings: 2, samples: 8 },
);
gtaoPass.output = GTAOPass.OUTPUT.Default;
gtaoPass.blendIntensity = 0.24;
composer.addPass(gtaoPass);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.14, 0.35, 0.92));
composer.addPass(new OutputPass());
onResize();
requestAnimationFrame(animate);
