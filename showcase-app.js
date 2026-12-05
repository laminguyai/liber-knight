import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ---------------------------------------------------------------------------
// Liber Knight showcase — rigged upright model + procedural idle breathing.
//
// Model: public/knight-v3-rigged-draco.glb (existing asset; no regen).
// Lighting: matches live Pages showcase (key + cool rim + hemisphere,
// ACES 1.05, soft ground shadow). PBR maps get SRGB / anisotropy prep.
// Breathing: spine pitch + chest bone scale/bob every ~4s; shoulders
// counter-rotate by total chest pitch so hands stay still.
// ---------------------------------------------------------------------------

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
// Live showcase uses a near-black clear + page CSS radial stage; keep alpha.
scene.background = null;

const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minPolarAngle = Math.PI * 0.18;
controls.maxPolarAngle = Math.PI * 0.55;

// Three-point-ish setup matching live /showcase (key + cool rim + hemi).
const key = new THREE.DirectionalLight(0xffffff, 1.55);
key.position.set(2.5, 4, 3);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0005;
scene.add(key);
const fill = new THREE.DirectionalLight(0xc8d8ff, 0.45);
fill.position.set(-2.8, 2.0, 1.5);
scene.add(fill);
const rim = new THREE.DirectionalLight(0x8fb0ff, 1.05);
rim.position.set(-3, 2.5, -3);
scene.add(rim);
scene.add(new THREE.HemisphereLight(0xffffff, 0x20242a, 0.32));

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

// Breathing state — filled in once the rigged model loads.
let breathBones = null;
let breathRoot = null;
let skinnedMeshes = [];
let elapsed = 0;

// Named focus points as fractions of model height / width (front faces -Z after rotation).
const FOCUS = {
  helmet: { y: 0.9, yaw: 0, dist: 0.55 },
  chest:  { y: 0.7, yaw: 0, dist: 0.7 },
  shield: { y: 0.55, yaw: -35, dist: 0.95 },
  sword:  { y: 0.35, yaw: 35, dist: 1.0 },
};

// ---------- materials (PBR maps on the rigged GLB) ----------
function prepareMaterials(root) {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m) continue;
      if (m.map) {
        m.map.colorSpace = THREE.SRGBColorSpace;
        m.map.anisotropy = maxAniso;
        m.map.needsUpdate = true;
      }
      if (m.emissiveMap) {
        // Shaded-style GLBs (black base + emissive bake) — keep recipe correct
        // if a shaded asset is ever swapped in.
        m.color.set(0x000000);
        m.emissive.set(0xffffff);
        m.emissiveIntensity = 0.92;
        m.metalness = 0;
        m.roughness = 1;
        if ('envMapIntensity' in m) m.envMapIntensity = 0;
        m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
        m.emissiveMap.anisotropy = maxAniso;
        m.emissiveMap.needsUpdate = true;
      } else if ('envMapIntensity' in m) {
        m.envMapIntensity = 0.35;
      }
      if (m.normalMap) m.normalMap.needsUpdate = true;
      m.needsUpdate = true;
    }
  });
}

// ---------- breathing ----------
// Bind pose is already upright. Snapshot bind rot/pos/scale each breath
// bone so offsets never accumulate. Live Pages used ~0.02 rad max which
// was invisible in screenshots — bump + add Spine2 scale/bob so the
// figure reads as alive without looking robotic.
const BREATH_SPINE2 = 0.045;
const BREATH_SPINE1 = 0.028;
const BREATH_SPINE = 0.014;
const BREATH_NECK = 0.018;
const BREATH_TOTAL_PITCH = BREATH_SPINE2 + BREATH_SPINE1 + BREATH_SPINE;
const BREATH_CHEST_SCALE_Y = 0.022;
const BREATH_CHEST_SCALE_XZ = 0.012;
const BREATH_CHEST_BOB = 0.008;

function collectBreathBones(model) {
  const get = (name) => model.getObjectByName(name) || null;
  const pick = (obj) =>
    obj
      ? {
          obj,
          baseRot: obj.rotation.clone(),
          basePos: obj.position.clone(),
          baseScale: obj.scale.clone(),
        }
      : null;
  const bones = {
    spine: pick(get('Spine')),
    spine1: pick(get('Spine1')),
    spine2: pick(get('Spine2')),
    neck: pick(get('Neck')),
    leftShoulder: pick(get('LeftShoulder')),
    rightShoulder: pick(get('RightShoulder')),
  };
  const missing = Object.entries(bones).filter(([, b]) => !b).map(([n]) => n);
  if (missing.length) console.warn('Breathing: bones not found:', missing);
  else console.log('Breathing: bones ready', Object.keys(bones));
  return bones;
}

function applyBreathing() {
  if (!breathBones) return;
  const b = breathBones;

  // ~15 breaths/min, smooth sine. Slow look drift on a longer cycle.
  const breath = Math.sin((elapsed * Math.PI * 2) / 4.0);
  const look = Math.sin((elapsed * Math.PI * 2) / 11.0);

  const setRot = (bone, dx = 0, dy = 0, dz = 0) => {
    if (!bone) return;
    bone.obj.rotation.set(
      bone.baseRot.x + dx,
      bone.baseRot.y + dy,
      bone.baseRot.z + dz
    );
  };

  setRot(b.spine2, -BREATH_SPINE2 * breath);
  setRot(b.spine1, -BREATH_SPINE1 * breath);
  setRot(b.spine, -BREATH_SPINE * breath);
  setRot(b.neck, -BREATH_NECK * breath, 0.05 * look);
  // Counter-rotate shoulders by total chest pitch so hands stay still.
  setRot(b.leftShoulder, BREATH_TOTAL_PITCH * breath);
  setRot(b.rightShoulder, BREATH_TOTAL_PITCH * breath);

  if (b.spine2) {
    const s = b.spine2;
    s.obj.position.set(
      s.basePos.x,
      s.basePos.y + BREATH_CHEST_BOB * breath,
      s.basePos.z
    );
    s.obj.scale.set(
      s.baseScale.x * (1 + BREATH_CHEST_SCALE_XZ * breath),
      s.baseScale.y * (1 + BREATH_CHEST_SCALE_Y * breath),
      s.baseScale.z * (1 + BREATH_CHEST_SCALE_XZ * breath)
    );
  }

  // Bone.matrixWorld must be current before skeleton.bind matrices update.
  if (breathRoot) breathRoot.updateMatrixWorld(true);
  for (const mesh of skinnedMeshes) mesh.skeleton?.update?.();
}

// SkinnedMesh bind AABB is misleading — sample bones too (same approach
// as main.js frameObject). Bones alone under-measure the figure, so union
// with setFromObject() as well — the larger box wins, and framing never
// crops. Tested on this file: 1.90 high, same as knight-v3.
function poseBox(model) {
  const box = new THREE.Box3();
  model.updateMatrixWorld(true);
  model.traverse((obj) => {
    if (obj.isBone) {
      box.expandByPoint(new THREE.Vector3().setFromMatrixPosition(obj.matrixWorld));
    } else if (obj.isMesh && !obj.isSkinnedMesh) {
      box.expandByObject(obj);
    }
  });
  if (box.isEmpty()) return new THREE.Box3().setFromObject(model);
  box.union(new THREE.Box3().setFromObject(model));
  return box;
}

// ---------- load ----------
const draco = new DRACOLoader().setDecoderPath(`${BASE}draco/`);
console.log('Draco path:', `${BASE}draco/`);
const gltfLoader = new GLTFLoader().setDRACOLoader(draco);

gltfLoader.load(
  // Rigged upright file, Draco-compressed (was: liber-knight.glb —
  // static, no bones). 21.6 MB, so first load is slower than the
  // 3.5 MB static file, but still under the 25 MB web-upload limit.
  `${BASE}knight-v3-rigged-draco.glb`,
  (gltf) => {
    console.log('Model loaded successfully:', gltf);
    const model = gltf.scene;
    let tris = 0;
    skinnedMeshes = [];
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      }
      if (o.isSkinnedMesh) skinnedMeshes.push(o);
    });
    prepareMaterials(model);
    document.getElementById('spec-tris').textContent = `${Math.round(tris).toLocaleString()} 三角面`;

    // Bind pose is already the upright standing pose — no clip to apply.
    // Measure / centre on that figure, then snapshot the breathing bones.
    breathRoot = model;
    breathBones = collectBreathBones(model);

    // Centre on turntable, feet on ground.
    const box = poseBox(model);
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
  elapsed += dt;

  // Breathing offsets are re-applied from the stored bind pose every
  // frame, so they never accumulate. No mixer exists in this file.
  applyBreathing();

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
