import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const BASE = import.meta.env.BASE_URL;
console.log('BASE_URL:', BASE);
const canvas = document.getElementById('scene');
const stage = document.getElementById('stage');
const loaderEl = document.getElementById('loader');
const loaderFill = document.getElementById('loader-fill');
const loaderText = document.getElementById('loader-text');
const angleEl = document.getElementById('angle');
const dial = document.getElementById('dial');
const spinBtn = document.getElementById('spin');

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
// Simple placeholder environment (no RoomEnvironment needed for baked model)
scene.background = new THREE.Color(0x1a1a1a);

const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minPolarAngle = Math.PI * 0.18;
controls.maxPolarAngle = Math.PI * 0.55;

const key = new THREE.DirectionalLight(0xffffff, 1.6);
key.position.set(2.5, 4, 3);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0005;
scene.add(key);
const rim = new THREE.DirectionalLight(0x8fb0ff, 1.2);
rim.position.set(-3, 2.5, -3);
scene.add(rim);
scene.add(new THREE.HemisphereLight(0xffffff, 0x20242a, 0.35));

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(3, 64),
  new THREE.ShadowMaterial({ opacity: 0.4 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Turntable: rotate the model, keep camera/lights fixed → true 360° product spin.
const turntable = new THREE.Group();
scene.add(turntable);

// ---------- state ----------
let modelHeight = 1.9;
let autoSpin = true;
let targetYaw = null;        // degrees, for button/dial snaps
const SPIN_SPEED = 18;       // deg / s
let homeCam = null;
let focusAnim = null;

// Named focus points as fractions of model height / width (front faces -Z after rotation).
const FOCUS = {
  helmet: { y: 0.9, yaw: 0, dist: 0.55 },
  chest:  { y: 0.7, yaw: 0, dist: 0.7 },
  shield: { y: 0.55, yaw: -35, dist: 0.95 },
  sword:  { y: 0.35, yaw: 35, dist: 1.0 },
};

// ---------- load ----------
const draco = new DRACOLoader().setDecoderPath(`${BASE}draco/`);
console.log('Draco path:', `${BASE}draco/`);
const gltfLoader = new GLTFLoader().setDRACOLoader(draco);

gltfLoader.load(
  `${BASE}liber-knight.glb`,
  (gltf) => {
    console.log('Model loaded successfully:', gltf);
    const model = gltf.scene;
    let tris = 0;
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
        if (o.material.map) o.material.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
      }
    });
    document.getElementById('spec-tris').textContent = `${Math.round(tris).toLocaleString()} 三角面`;

    // Centre on turntable, feet on ground.
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -box.min.y, -center.z);
    modelHeight = size.y;
    turntable.add(model);

    const h = modelHeight;
    // Target below centre → model sits higher in frame, clear of the bottom controls.
    controls.target.set(0, h * 0.4, 0);
    camera.position.set(0, h * 0.52, h * 2.9);
    controls.minDistance = h * 0.5;
    controls.maxDistance = h * 4;
    controls.update();
    homeCam = { pos: camera.position.clone(), target: controls.target.clone() };

    const s = key.shadow.camera;
    s.left = s.bottom = -h; s.right = s.top = h; s.near = 0.1; s.far = 15;
    s.updateProjectionMatrix();

    loaderEl.classList.add('done');
    canvas.style.opacity = 1;
  },
  (e) => {
    if (!e.total) return;
    const pct = Math.round((e.loaded / e.total) * 100);
    loaderFill.style.width = `${pct}%`;
    loaderText.textContent = `載入模型 ${pct}%`;
  },
  (err) => {
    console.error('Model load error:', err);
    loaderText.textContent = '模型載入失敗: ' + err.message;
  }
);

canvas.style.opacity = 1;
canvas.style.transition = 'opacity 1s';

// ---------- interaction ----------
function setSpin(on) {
  autoSpin = on;
  spinBtn.classList.toggle('active', on);
  spinBtn.setAttribute('aria-pressed', String(on));
}

const yawDeg = () => ((THREE.MathUtils.radToDeg(turntable.rotation.y) % 360) + 360) % 360;

function snapTo(deg) {
  setSpin(false);
  targetYaw = deg;
}

document.querySelectorAll('[data-view]').forEach((b) =>
  b.addEventListener('click', () => { flyHome(); snapTo(Number(b.dataset.view)); }));

spinBtn.addEventListener('click', () => { targetYaw = null; setSpin(!autoSpin); });

document.getElementById('reset').addEventListener('click', () => {
  flyHome();
  snapTo(0);
});

dial.addEventListener('input', () => {
  setSpin(false);
  targetYaw = null;
  turntable.rotation.y = THREE.MathUtils.degToRad(Number(dial.value));
});

// Dragging the canvas pauses auto-spin.
controls.addEventListener('start', () => { setSpin(false); targetYaw = null; focusAnim = null; });

document.querySelectorAll('[data-focus]').forEach((b) =>
  b.addEventListener('click', () => {
    const f = FOCUS[b.dataset.focus];
    const h = modelHeight;
    snapTo(f.yaw);
    const target = new THREE.Vector3(0, h * f.y, 0);
    const pos = new THREE.Vector3(0, h * f.y + h * 0.05, h * f.dist * 1.6);
    animateCamera(pos, target);
    stage.scrollIntoView({ behavior: 'smooth' });
  }));

function flyHome() { if (homeCam) animateCamera(homeCam.pos, homeCam.target); }

function animateCamera(pos, target) {
  focusAnim = {
    fromPos: camera.position.clone(), toPos: pos.clone(),
    fromTgt: controls.target.clone(), toTgt: target.clone(),
    t: 0,
  };
}

// ---------- loop ----------
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Push model right on wide screens so it doesn't sit under the headline.
  const shift = w > 900 ? -w * 0.12 : 0;
  camera.setViewOffset(w, h, shift, 0, w, h);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

let lastTime = performance.now();
renderer.setAnimationLoop((time) => {
  const now = performance.now();
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  if (autoSpin) {
    turntable.rotation.y += THREE.MathUtils.degToRad(SPIN_SPEED) * dt;
  } else if (targetYaw !== null) {
    const cur = yawDeg();
    let diff = ((targetYaw - cur + 540) % 360) - 180;   // shortest path
    if (Math.abs(diff) < 0.1) { diff = 0; targetYaw = null; }
    turntable.rotation.y += THREE.MathUtils.degToRad(diff) * Math.min(1, dt * 6);
  }

  if (focusAnim) {
    focusAnim.t = Math.min(1, focusAnim.t + dt * 1.4);
    const k = 1 - Math.pow(1 - focusAnim.t, 3);
    camera.position.lerpVectors(focusAnim.fromPos, focusAnim.toPos, k);
    controls.target.lerpVectors(focusAnim.fromTgt, focusAnim.toTgt, k);
    if (focusAnim.t >= 1) focusAnim = null;
  }

  const deg = Math.round(yawDeg()) % 360;
  angleEl.textContent = deg;
  if (document.activeElement !== dial) dial.value = deg;

  controls.update();
  renderer.render(scene, camera);
});
