import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ---------------------------------------------------------------------------
// Liber Knight — main showcase (2026-12-05).
// Rebuilt on the separately generated models: the Higgsfield T-pose
// person (person-tpose-rigged.glb, 52-bone rig), the Hyper3D sword
// (sword.glb) in the right hand and the Hyper3D shield (shield.glb)
// on the left forearm. This replaces the old knight-v3-rigged model,
// whose built-in shield was the wrong one — the standalone shield.glb
// is the correct shield.
//
// Shows the three separately generated models together in the showcase
// standing pose: the Higgsfield T-pose person (person-tpose-rigged.glb,
// 52-bone rig), the Hyper3D sword (sword.glb) in the right hand and the
// Hyper3D shield (shield.glb) on the left forearm.
//
// How it works:
//   * The person loads in its T-pose bind pose. The arms are posed down
//     (LeftArm +70 deg, RightArm -70 deg about the world Y axis, pivoting
//     at the shoulders) — 70 deg, arms relaxed out from the body
//     (user: 85 deg was too tight). No pose library, no transitions:
//     the standing pose is the only pose on this page.
//   * The sword and shield are separate GLBs. Each is placed at its
//     assembled world transform (computed from the posed hand / forearm
//     bone positions, with the swordfix offsets: sword 0.07 out from the
//     thigh, 0.02 forward, tip tilted 12 deg out; shield 0.06 out on the
//     forearm) and then attached to its bone with Object3D.attach, so it
//     follows the bone — including the breathing motion.
//   * Breathing is the showcase breathing (4 s breath, spine / neck,
//     shoulders counter-rotate +0.038 rad so the hands stay still).
//     The base pose quaternions are re-applied every frame before the
//     breathing offsets, so nothing accumulates.
//   * The three GLBs are NOT Draco-compressed, so no DRACOLoader is
//     used here (unlike showcase.js / poses-showcase.js).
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

const turntable = new THREE.Group();
scene.add(turntable);

// ---------- state ----------
let modelHeight = 1.9;
let autoSpin = true;
let targetYaw = null;
const SPIN_SPEED = 18;
let homeCam = null;
let focusAnim = null;
let breathBones = null;      // { spine, spine1, spine2, neck, leftShoulder, rightShoulder }
let breathBase = null;        // base quaternions of the breathing bones (standing pose)
let elapsed = 0;

const FOCUS = {
  helmet: { y: 0.9, yaw: 0, dist: 0.55 },
  chest:  { y: 0.7, yaw: 0, dist: 0.7 },
  shield: { y: 0.55, yaw: -35, dist: 0.95 },
  sword:  { y: 0.35, yaw: 35, dist: 1.0 },
};

// ---------- bone helpers ----------
// Rotate a bone about a WORLD axis, pivoting at the bone's head.
// Object3D.rotateOnWorldAxis is wrong here: it premultiplies the LOCAL
// quaternion by the world rotation, which only works when the parent has
// no rotation. The shoulder bones are rotated, so convert properly:
// newWorld = qWorld * oldWorld, newLocal = parentWorld^-1 * newWorld.
const _pq = new THREE.Quaternion();
const _bq = new THREE.Quaternion();
const _wq = new THREE.Quaternion();
function rotateBoneWorld(bone, axis, angle) {
  bone.parent.getWorldQuaternion(_pq);
  _wq.setFromAxisAngle(axis, angle);
  bone.getWorldQuaternion(_bq);
  _wq.multiply(_bq);                    // new world quaternion
  _pq.invert();
  bone.quaternion.copy(_pq.multiply(_wq));
}

// ---------- breathing ----------
// Same breathing as the showcase (commit 8c7c602): 4 s breath, tiny
// amplitudes, shoulders counter-rotate +0.038 rad so the hands stay
// still. The base pose is re-applied every frame before the offsets,
// so nothing accumulates. The weapons are attached to the hand /
// forearm bones, so they ride the (small) breathing motion with the arm.
function collectBreathBones(model) {
  const get = (name) => model.getObjectByName(name) || null;
  const bones = {
    spine: get('Spine'),
    spine1: get('Spine1'),
    spine2: get('Spine2'),
    neck: get('Neck'),
    leftShoulder: get('LeftShoulder'),
    rightShoulder: get('RightShoulder'),
  };
  const missing = Object.entries(bones).filter(([, b]) => !b).map(([n]) => n);
  if (missing.length) console.warn('Breathing: bones not found:', missing);
  return bones;
}

function applyBreathing() {
  if (!breathBones || !breathBase) return;
  // Reset to the standing-pose base, then add the offsets.
  for (const [name, bone] of Object.entries(breathBones)) {
    if (bone && breathBase[name]) bone.quaternion.copy(breathBase[name]);
  }
  const b = breathBones;
  const breath = Math.sin((elapsed * Math.PI * 2) / 4.0);
  const look = Math.sin((elapsed * Math.PI * 2) / 11.0);
  const add = (bone, dx = 0, dy = 0, dz = 0) => {
    if (!bone) return;
    bone.rotation.x += dx; bone.rotation.y += dy; bone.rotation.z += dz;
  };
  add(b.spine2, -0.020 * breath);
  add(b.spine1, -0.012 * breath);
  add(b.spine, -0.006 * breath);
  add(b.neck, -0.008 * breath, 0.04 * look);
  add(b.leftShoulder, 0.038 * breath);
  add(b.rightShoulder, 0.038 * breath);
}

// ---------- framing ----------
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
const gltfLoader = new GLTFLoader();
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

async function loadAll() {
  const onProgress = (label) => (e) => {
    if (!e.total) return;
    const pct = Math.min(100, Math.round((e.loaded / e.total) * 100));
    loaderFill.style.width = `${pct}%`;
    loaderText.textContent = `載入 ${label} ${pct}%`;
  };
  const [person, sword, shield] = await Promise.all([
    gltfLoader.loadAsync(`${BASE}person-tpose-rigged.glb`, onProgress('人仔')),
    gltfLoader.loadAsync(`${BASE}sword.glb`, onProgress('劍')),
    gltfLoader.loadAsync(`${BASE}shield.glb`, onProgress('盾')),
  ]);
  return { person, sword, shield };
}

loadAll().then(({ person, sword, shield }) => {
  const model = person.scene;
  let tris = 0;
  const countTris = (root) => {
    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
        if (o.material.map) o.material.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
      }
    });
  };
  countTris(model);

  // --- Pose the arms down into the showcase standing pose. ---
  // T-pose: arms point +-X. In Three.js (Y-up, person faces +Z) the
  // forward axis is Z, so rotating about Z swings the arms down into
  // -Y. (In Blender the same move is about Y, because there Y is the
  // forward axis and Z is up — do not copy the Blender axis here.)
  // 70 deg leaves them relaxed out from the body (user: 85 deg too tight),
  // standing render (render_standing.py). Verified in Node: the posed
  // hand / forearm positions match the Blender render exactly.
  model.updateMatrixWorld(true);
  const leftArm = model.getObjectByName('LeftArm');
  const rightArm = model.getObjectByName('RightArm');
  rotateBoneWorld(leftArm, Z_AXIS, THREE.MathUtils.degToRad(-70));
  model.updateMatrixWorld(true);
  rotateBoneWorld(rightArm, Z_AXIS, THREE.MathUtils.degToRad(70));
  model.updateMatrixWorld(true);

  // --- Centre on turntable, feet on ground (before attaching weapons,
  // so the framing box is the person alone). ---
  const box = poseBox(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  model.position.set(-center.x, -box.min.y, -center.z);
  modelHeight = size.y;
  turntable.add(model);
  turntable.updateMatrixWorld(true);

  // --- Breathing base (captured after posing). ---
  breathBones = collectBreathBones(model);
  breathBase = {};
  for (const [name, bone] of Object.entries(breathBones)) {
    if (bone) breathBase[name] = bone.quaternion.clone();
  }

  // --- Sword: grip in the right hand, blade down, swordfix offsets. ---
  // Sword geometry (unscaled): long axis Y, blade tip y -0.95, grip
  // centre y +0.76. Scale 0.352 -> 0.668 m long, grip 0.268 above the
  // sword origin. Orientation: blade flat faces forward (+Z) and the tip
  // tilts 12 deg out from the thigh. Q = Qz(-12) * Qy(90): Qy first
  // turns the flat forward, Qz then leans the tip out in -X.
  const rightHand = model.getObjectByName('RightHand');
  const handPos = rightHand.getWorldPosition(new THREE.Vector3());
  const swordQ = new THREE.Quaternion()
    .setFromAxisAngle(Z_AXIS, THREE.MathUtils.degToRad(-12))
    .multiply(new THREE.Quaternion().setFromAxisAngle(Y_AXIS, THREE.MathUtils.degToRad(90)));
  const gripOffset = new THREE.Vector3(0, 0.268, 0).applyQuaternion(swordQ);
  const targetGrip = handPos.clone().add(new THREE.Vector3(-0.07, 0, 0.02));
  const swordOrigin = targetGrip.clone().sub(gripOffset);
  const swordGroup = new THREE.Group();
  sword.scene.scale.setScalar(0.352);
  swordGroup.add(sword.scene);
  countTris(sword.scene);
  turntable.add(swordGroup);
  swordGroup.position.copy(swordOrigin);
  swordGroup.quaternion.copy(swordQ);
  swordGroup.updateMatrixWorld(true);
  rightHand.attach(swordGroup);

  // --- Shield: on the left forearm, face out. ---
  // Shield geometry is centred on its origin. Rotation 90 deg about Y
  // (Blender's 90 deg about Z, converted: up is Y here) turns the face
  // from forward to outward (+X, the model's left). Position is the
  // forearm midpoint pushed 0.06 out (+X).
  const leftForeArm = model.getObjectByName('LeftForeArm');
  const faHead = leftForeArm.getWorldPosition(new THREE.Vector3());
  const faTail = model.getObjectByName('LeftHand').getWorldPosition(new THREE.Vector3());
  const faMid = faHead.clone().add(faTail).multiplyScalar(0.5);
  const shieldQ = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, THREE.MathUtils.degToRad(90));
  const shieldGroup = new THREE.Group();
  shield.scene.scale.setScalar(0.35);
  shieldGroup.add(shield.scene);
  countTris(shield.scene);
  turntable.add(shieldGroup);
  shieldGroup.position.copy(faMid).add(new THREE.Vector3(0.06, 0, 0));
  shieldGroup.quaternion.copy(shieldQ);
  shieldGroup.updateMatrixWorld(true);
  leftForeArm.attach(shieldGroup);

  document.getElementById('spec-tris').textContent = `${Math.round(tris).toLocaleString()} 三角面`;

  const h = modelHeight;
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
}).catch((err) => {
  console.error('Model load error:', err);
  loaderText.textContent = '模型載入失敗: ' + err.message;
});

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

  // Breathing only (the standing pose is set once at load; the base
  // quaternions are re-applied inside applyBreathing so the offsets
  // never accumulate). No mixer, no pose transitions on this page.
  applyBreathing();

  if (autoSpin) {
    turntable.rotation.y += THREE.MathUtils.degToRad(SPIN_SPEED) * dt;
  } else if (targetYaw !== null) {
    const cur = yawDeg();
    let diff = ((targetYaw - cur + 540) % 360) - 180;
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
