import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ---------------------------------------------------------------------------
// Liber Knight showcase — rigged version with procedural breathing.
//
// CHANGE vs the original showcase.js:
//   * Loads knight-pose-stand.glb (75 MB, 52-bone rig) instead of
//     liber-knight.glb (3.5 MB, 1 static mesh, 0 bones, 0 animation).
//     The old file physically could not breathe — there was no chest
//     bone to move. The rigged file does.
//   * Applies the pose clip once (human_000091 @ 0.98s, its middle
//     frame — same trick as main.js), pauses it, then adds a tiny
//     sine offset to the chest / spine / shoulder / neck bones every
//     frame. No new animation file, no Hyper3D regeneration, no Blender.
//   * Everything else is unchanged: turntable, dial, view buttons,
//     detail focus points, camera fly-to, shadows, loader.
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

// Breathing state — filled in once the rigged model loads.
let mixer = null;
let breathBones = null;      // { spine, spine1, spine2, neck, leftShoulder, rightShoulder, leftArm, rightArm, hips }
let elapsed = 0;             // seconds since load, drives the breathing sine

// Named focus points as fractions of model height / width (front faces -Z after rotation).
const FOCUS = {
  helmet: { y: 0.9, yaw: 0, dist: 0.55 },
  chest:  { y: 0.7, yaw: 0, dist: 0.7 },
  shield: { y: 0.55, yaw: -35, dist: 0.95 },
  sword:  { y: 0.35, yaw: 35, dist: 1.0 },
};

// ---------- pose + breathing ----------
// The pose GLBs keep the visible stand pose in an animation clip's
// middle frame. Bind pose alone is upright — must apply AnimationMixer
// (same as main.js applyPoseClip), then pause it. Do NOT loop the clip:
// it is the pose itself, not an idle loop, and looping it snaps.
function applyPoseClip(gltf) {
  const clip = gltf.animations?.[0];
  if (!clip) return { clipName: null, time: 0, duration: 0 };

  mixer = new THREE.AnimationMixer(gltf.scene);
  const action = mixer.clipAction(clip);
  action.reset();
  action.play();
  action.paused = true;
  const mid = clip.duration * 0.5; // stand: 1.9667s -> 0.9833s
  action.time = mid;
  mixer.setTime(mid);
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((obj) => {
    if (obj.isSkinnedMesh) obj.skeleton?.update?.();
  });
  return { clipName: clip.name || 'clip', time: mid, duration: clip.duration };
}

// Snapshot each breathing bone's pose rotation, so the per-frame offset
// below is always added on top of the frozen pose — never accumulated.
// The mixer re-applies the frozen pose every mixer.update(), so we must
// run applyBreathing() AFTER mixer.update() in the render loop.
function collectBreathBones(model) {
  const get = (name) => model.getObjectByName(name) || null;
  const pick = (obj) =>
    obj ? { obj, base: obj.rotation.clone(), basePos: obj.position.clone() } : null;
  const bones = {
    spine: pick(get('Spine')),
    spine1: pick(get('Spine1')),
    spine2: pick(get('Spine2')),
    neck: pick(get('Neck')),
    leftShoulder: pick(get('LeftShoulder')),
    rightShoulder: pick(get('RightShoulder')),
    leftArm: pick(get('LeftArm')),
    rightArm: pick(get('RightArm')),
    hips: pick(get('Hips')),
  };
  const missing = Object.entries(bones).filter(([, b]) => !b).map(([n]) => n);
  if (missing.length) console.warn('Breathing: bones not found:', missing);
  return bones;
}

function applyBreathing() {
  if (!breathBones) return;
  const b = breathBones;

  // One breath every 4s (~15/min, calm standing). Sine = smooth in/out,
  // no snap at the top or bottom of the breath.
  const breath = Math.sin((elapsed * Math.PI * 2) / 4.0);
  // Slow weight shift, ~9s cycle, so the figure never looks frozen.
  const sway = Math.sin((elapsed * Math.PI * 2) / 9.0);
  // Very slow head drift, ~11s cycle, ~2 degrees.
  const look = Math.sin((elapsed * Math.PI * 2) / 11.0);

  // All amplitudes are 0.006–0.02 rad (0.3–1.1 degrees). Deliberately
  // tiny: breathing you have to look for reads as alive; breathing you
  // notice immediately reads as a robot.
  const set = (bone, dx = 0, dy = 0, dz = 0) => {
    if (!bone) return;
    bone.obj.rotation.set(bone.base.x + dx, bone.base.y + dy, bone.base.z + dz);
  };
  set(b.spine2, -0.020 * breath);                 // chest rises / falls
  set(b.spine1, -0.012 * breath);
  set(b.spine, -0.006 * breath);
  set(b.neck, -0.008 * breath, 0.04 * look);      // head drifts slowly
  set(b.leftShoulder, 0, 0, 0.018 * breath);      // shoulders lift, mirrored
  set(b.rightShoulder, 0, 0, -0.018 * breath);
  set(b.leftArm, 0, 0, 0.010 * breath);
  set(b.rightArm, 0, 0, -0.010 * breath);
  if (b.hips) {
    b.hips.obj.rotation.set(b.hips.base.x, b.hips.base.y, b.hips.base.z + 0.008 * sway);
    b.hips.obj.position.y = b.hips.basePos.y + 0.006 * breath;
  }
}

// SkinnedMesh bind AABB is misleading after a pose — sample bones too
// (same approach as main.js frameObject). Bones alone under-measure the
// figure (tested: 1.50 high vs 1.75 for the posed mesh), so union with
// setFromObject() as well — the larger box wins, and framing never crops.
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
  // Rigged file (was: liber-knight.glb — static, no bones).
  // NOTE: 75 MB vs 3.5 MB, so first load is slower. Draco-compressing
  // this file later is the fix for that; it does not change the code.
  `${BASE}knight-pose-stand.glb`,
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

    // Freeze the stand pose FIRST, then measure / centre on the posed figure.
    const poseInfo = applyPoseClip(gltf);
    if (poseInfo.clipName) {
      console.log(`Pose: ${poseInfo.clipName} @ ${poseInfo.time.toFixed(2)}s / ${poseInfo.duration.toFixed(2)}s`);
    }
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

  // Order matters: mixer re-applies the frozen pose, THEN breathing
  // offsets are layered on top. Reversing this would erase the breath.
  if (mixer) mixer.update(dt);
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
