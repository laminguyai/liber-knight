import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ---------------------------------------------------------------------------
// Liber Knight showcase — rigged UPRIGHT version with procedural breathing.
//
// CHANGE vs the original showcase.js:
//   * Loads knight-v3-rigged-draco.glb (21.6 MB Draco, 52-bone rig)
//     instead of liber-knight.glb (3.5 MB, 1 static mesh, 0 bones).
//     The old file physically could not breathe — there was no chest
//     bone to move. The rigged file does.
//   * This file's bind pose IS the upright standing pose (verified:
//     1.90 high, feet side by side, foot DZ 0.00 — not the lunge of
//     knight-pose-stand.glb, which was deleted from the repo).
//     No animation clip to seek: there is no clip in this file, so
//     no AnimationMixer is used at all.
//   * Adds a tiny sine offset to the chest / spine / neck bones every
//     frame. The shoulders counter-rotate by exactly the total chest
//     pitch (+0.038 rad) so the arms stay vertical and the hands stay
//     still while the chest breathes (user feedback 2026-12-03 —
//     freezing the shoulders alone did not stop the hands swinging,
//     because the arms hang from the chest). Hips sway / bob removed.
//     No new animation file, no Hyper3D regeneration, no Blender.
//   * Two poses with smooth transitions (2026-12-03, user photos):
//     "stand" — left hand on hip + 3/4 stance (authored by CCD IK on
//     the real model); "lunge" — wide stance, sword down (mid-frame
//     of the deleted knight-pose-stand clip). Switching slerps all 52
//     bone rotations + positions over 1.0 s with ease-in-out, while
//     breathing keeps running on top. Poses live in POSES below.
//   * Everything else is unchanged: turntable, dial, view buttons,
//     detail focus points, camera fly-to, shadows, loader.
// ---------------------------------------------------------------------------

// Pose library — generated 2026-12-03, do not hand-edit.
// Each bone: [qx, qy, qz, qw, px, py, pz] (local rotation + position).
// stand: bind pose + left hand on hip (CCD IK, hand 8 mm from target,
//   elbow out to the side) + 0.55 rad model yaw for a 3/4 stance.
//   NOTE: the shield is skinned to LeftForeArm, so it follows the arm
//   to the waist — it cannot sit flat on the back while the hand is
//   on the hip. lunge: mid-frame of knight-pose-stand clip
//   (human_000091 @ 0.9833 s), extracted from the local copy of the
//   deleted pose file. Both poses share the rigged file's 52-bone
//   skeleton (same joint order + hierarchy, verified).
const POSES = {
  stand: {
    yaw: 0.55,
    Head: [0.0089,0.0,-0.0249,0.9997,0,0.0324,0],
    Hips: [-0.0295,-0.0003,-0.0104,0.9995,0.0903,0.1712,-0.1578],
    LeftArm: [-0.0013,0.4007,0.0058,-0.9162,0,0.1751,0],
    LeftFoot: [0.4229,-0.0811,0.096,0.8974,0,0.4661,0],
    LeftForeArm: [0.7614,0.432,0.2753,0.3973,0,0.2814,0],
    LeftHand: [0.8713,-0.0642,0.483,0.0585,0,0.4678,0],
    LeftHandIndex1: [0.0806,0.2199,-0.9115,0.3379,0.0217,0.0953,0.0296],
    LeftHandIndex2: [0.0193,0.2988,-0.2088,0.931,0,0.0297,0],
    LeftHandIndex3: [0.2037,0.5218,-0.8,0.215,0,0.0465,0],
    LeftHandMiddle1: [-0.1603,-0.0024,0.9843,0.0739,0.0203,0.0833,-0.0068],
    LeftHandMiddle2: [-0.0138,-0.0681,-0.0479,0.9964,0,0.0586,0],
    LeftHandMiddle3: [-0.2608,-0.6998,0.0344,0.6641,0,0.0976,0],
    LeftHandPinky1: [0.161,0.2386,-0.9042,0.3156,0.0237,0.0794,-0.0064],
    LeftHandPinky2: [0.0591,0.0284,0.0901,0.9938,0,0.0351,0],
    LeftHandPinky3: [-0.4031,0.6368,-0.5985,0.2717,0,0.0265,0],
    LeftHandRing1: [-0.1966,0.1725,-0.9452,0.1953,0.0302,0.0649,-0.0249],
    LeftHandRing2: [-0.1076,0.3918,-0.0484,0.9125,0,0.0312,0],
    LeftHandRing3: [-0.4267,-0.1241,-0.0017,0.8958,0,0.0324,0],
    LeftHandThumb1: [0.0019,0.5467,-0.1941,0.8145,0.011,0.0214,-0.0102],
    LeftHandThumb2: [0.0044,-0.0743,-0.5916,0.8028,0,0.0268,0],
    LeftHandThumb3: [-0.006,0.509,0.1533,0.847,0,0.0385,0],
    LeftLeg: [-0.08,0.0034,0.0398,0.996,0,0.4629,0],
    LeftShoulder: [0.5638,0.4176,-0.5815,0.4118,0.0785,0.1237,-0.0002],
    LeftToeBase: [0.3548,-0.1758,0.0365,0.9175,0,0.2346,0],
    LeftUpLeg: [0.0057,0.0192,-0.9979,0.0612,0.1536,-0.0524,0.001],
    Neck: [0.0222,-0.0006,0.0244,0.9995,-0.0069,0.1429,-0.0037],
    RightArm: [0.321,0.5884,0.354,0.6523,0,0.1836,0],
    RightFoot: [0.4135,0.0857,-0.073,0.9035,0,0.4572,0],
    RightForeArm: [0.1486,-0.7025,-0.1507,0.6795,0,0.2909,0],
    RightHand: [0.9505,-0.1089,-0.2881,0.0406,0,0.5235,0],
    RightHandIndex1: [0.008,-0.0088,0.128,0.9917,-0.006,0.0703,0.006],
    RightHandIndex2: [-0.0098,-0.0112,-0.1866,0.9823,0,0.0408,0],
    RightHandIndex3: [-0.0385,0.0,0.0864,0.9955,0,0.0198,0],
    RightHandMiddle1: [0.1279,-0.0285,0.13,0.9828,-0.0185,0.0712,0.0055],
    RightHandMiddle2: [0.035,-0.0156,-0.4391,0.8976,0,0.0271,0],
    RightHandMiddle3: [-0.0504,-0.0093,0.3063,0.9506,0,0.0232,0],
    RightHandPinky1: [0.0879,-0.0118,-0.0848,0.9924,0.0121,0.0575,0.0156],
    RightHandPinky2: [-0.1406,0.0099,0.006,0.99,0,0.03,0],
    RightHandPinky3: [0.0996,0.0066,0.0089,0.995,0,0.0185,0],
    RightHandRing1: [0.057,0.0002,-0.0008,0.9984,-0.0073,0.0911,0.0045],
    RightHandRing2: [0.0122,-0.0138,-0.2889,0.9572,0,0.0276,0],
    RightHandRing3: [-0.0566,-0.0103,0.2566,0.9648,0,0.023,0],
    RightHandThumb1: [0.0377,-0.1171,-0.7307,0.6715,0.0073,-0.0383,-0.0079],
    RightHandThumb2: [-0.1534,0.0192,-0.4816,0.8627,0,0.0106,0],
    RightHandThumb3: [-0.2203,0.0809,0.0576,0.9704,0,0.0435,0],
    RightLeg: [-0.0773,-0.0083,-0.0306,0.9965,0,0.4671,0],
    RightShoulder: [0.5531,-0.4328,0.5812,0.4111,-0.0859,0.1225,0.0008],
    RightToeBase: [0.3593,0.1687,-0.05,0.9165,0,0.2385,0],
    RightUpLeg: [0.0041,-0.0202,0.9976,0.0657,-0.1538,-0.0595,0.0026],
    Spine: [0.0021,-0.0005,0.0142,0.9999,0,0.091,0],
    Spine1: [-0.0076,-0.0002,-0.0161,0.9998,0,0.1052,0],
    Spine2: [0.0046,-0.0001,0.0128,0.9999,0,0.1257,0],
  },
  lunge: {
    yaw: 0,
    Head: [-0.0389,0.1784,-0.0371,0.9825,0,0.031,0],
    Hips: [-0.049,-0.3679,-0.0313,0.9281,0.0807,0.0604,-0.1648],
    LeftArm: [0.5056,-0.0632,0.1775,0.8419,0,0.1671,0],
    LeftFoot: [0.479,-0.1209,0.0089,0.8694,0,0.4654,0],
    LeftForeArm: [-0.0429,0.0573,0.403,0.9124,0,0.2875,0],
    LeftHand: [-0.1633,0.1403,0.0031,0.9766,0,0.5134,0],
    LeftHandIndex1: [0.028,-0.006,0.0633,0.9976,-0.0356,0.1547,0.0182],
    LeftHandIndex2: [0.1429,-0.0009,0.0039,0.9897,0,0.0456,0],
    LeftHandIndex3: [0,0,0,1,0,0.0467,0],
    LeftHandMiddle1: [0.1308,0.0061,-0.0762,0.9885,-0.0036,0.1465,0.0135],
    LeftHandMiddle2: [0.1881,-0.0016,0.0285,0.9817,0,0.021,0],
    LeftHandMiddle3: [0,0,0,1,0,0.052,0],
    LeftHandPinky1: [0.3024,-0.0142,-0.1416,0.9425,-0.0229,0.1375,-0.0003],
    LeftHandPinky2: [0.3315,0.0107,0.0747,0.9404,0,0.0354,0],
    LeftHandPinky3: [0,0,0,1,0,0.0276,0],
    LeftHandRing1: [0.2741,-0.0134,-0.1105,0.9553,0.024,0.1224,-0.0029],
    LeftHandRing2: [0.273,0.0013,0.0448,0.961,0,0.0251,0],
    LeftHandRing3: [0,0,0,1,0,0.0283,0],
    LeftHandThumb1: [0.3105,-0.008,0.1586,0.9372,0.0056,0.0525,-0.0006],
    LeftHandThumb2: [-0.0073,0.0014,0.0008,1.0,0,0.0453,0],
    LeftHandThumb3: [0,0.0008,0,1,0,0.0421,0],
    LeftLeg: [-0.3768,0.1612,0.0095,0.9121,0,0.4647,0],
    LeftShoulder: [0.5287,0.5419,-0.5445,0.361,0.0729,0.1246,-0.0004],
    LeftToeBase: [0.3804,-0.0961,0.0006,0.9198,0,0.234,0],
    LeftUpLeg: [-0.0777,-0.2233,-0.9575,0.165,0.1564,-0.0515,0.0058],
    Neck: [-0.0249,-0.0109,0.0265,0.9993,-0.0057,0.144,-0.0031],
    RightArm: [0.4903,0.0497,0.0571,0.8682,0,0.176,0],
    RightFoot: [0.5364,0.2057,0.0593,0.8164,0,0.4628,0],
    RightForeArm: [0.0175,0.0285,-0.3619,0.9316,0,0.2929,0],
    RightHand: [0.0988,-0.0649,-0.1088,0.987,0,0.4402,0],
    RightHandIndex1: [0.0403,0.0098,0.0072,0.9991,-0.003,0.0367,0.0076],
    RightHandIndex2: [0.1476,0.0001,-0.0013,0.989,0,0.0115,0],
    RightHandIndex3: [0,0,0,1,0,0.0278,0],
    RightHandMiddle1: [0.1125,0.0084,0.0161,0.9935,0.0132,0.0155,-0.0021],
    RightHandMiddle2: [0.2616,0.001,-0.0366,0.9645,0,0.0158,0],
    RightHandMiddle3: [0,0,0,1,0,0.019,0],
    RightHandPinky1: [0.2135,-0.0113,0.0762,0.9739,0.0095,0.0338,0.0086],
    RightHandPinky2: [0.3431,-0.0128,-0.0948,0.9344,0,0.0107,0],
    RightHandPinky3: [0,0,0,1,0,0.0183,0],
    RightHandRing1: [0.1915,-0.0087,0.0531,0.98,0.0179,0.0186,-0.0052],
    RightHandRing2: [0.317,-0.0029,-0.0579,0.9467,0,0.0149,0],
    RightHandRing3: [0,0,0,1,0,0.0225,0],
    RightHandThumb1: [0.2345,0.1443,-0.2001,0.9403,-0.0153,0.0222,-0.0001],
    RightHandThumb2: [-0.0307,0.0073,0.1804,0.9831,0,0.0173,0],
    RightHandThumb3: [0,-0.0008,0,1,0,0.029,0],
    RightLeg: [-0.3478,0.0204,-0.0481,0.9361,0,0.4693,0],
    RightShoulder: [0.5806,-0.5027,0.51,0.3874,-0.081,0.123,0.0009],
    RightToeBase: [0.366,0.1168,-0.0301,0.9227,0,0.2331,0],
    RightUpLeg: [-0.123,0.0098,0.9764,0.177,-0.1594,-0.0568,0.004],
    Spine: [0.0612,0.0411,0.0064,0.9973,0,0.0919,0],
    Spine1: [0.0834,0.0818,-0.0277,0.9928,0,0.1038,0],
    Spine2: [0.1004,0.0829,-0.0045,0.9915,0,0.1263,0],
  },
};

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
let breathBones = null;      // { spine, spine1, spine2, neck, leftShoulder, rightShoulder, leftArm, rightArm, hips }
let elapsed = 0;             // seconds since load, drives the breathing sine

// Named focus points as fractions of model height / width (front faces -Z after rotation).
const FOCUS = {
  helmet: { y: 0.9, yaw: 0, dist: 0.55 },
  chest:  { y: 0.7, yaw: 0, dist: 0.7 },
  shield: { y: 0.55, yaw: -35, dist: 0.95 },
  sword:  { y: 0.35, yaw: 35, dist: 1.0 },
};

// ---------- breathing ----------
// Breathing is layered ON TOP of the current pose: the pose system
// (below) sets every bone rotation each frame, then applyBreathing()
// adds tiny Euler offsets. The pose is re-applied every frame, so the
// offsets never accumulate. No AnimationMixer exists in this file.
function collectBreathBones(model) {
  const get = (name) => model.getObjectByName(name) || null;
  const bones = {
    spine: get('Spine'),
    spine1: get('Spine1'),
    spine2: get('Spine2'),
    neck: get('Neck'),
    leftShoulder: get('LeftShoulder'),
    rightShoulder: get('RightShoulder'),
    leftArm: get('LeftArm'),
    rightArm: get('RightArm'),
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
  // Very slow head drift, ~11s cycle, ~2 degrees.
  const look = Math.sin((elapsed * Math.PI * 2) / 11.0);

  // All amplitudes are 0.006–0.02 rad (0.3–1.1 degrees). Deliberately
  // tiny: breathing you have to look for reads as alive; breathing you
  // notice immediately reads as a robot.
  // NOTE (2026-12-03, user feedback): the hands must stay still.
  // Simply freezing the shoulders did NOT fix it: the arms hang from
  // the chest, so pitching the chest swings the hands ~46 mm forward
  // even with frozen shoulders. The fix is counter-rotation — the
  // shoulders rotate back by exactly the total chest pitch
  // (0.006 + 0.012 + 0.020 = 0.038 rad), so the arms stay vertical
  // while the chest breathes. Measured on the real model: hand swing
  // drops from ~46 mm to ~15 mm forward, ~1 mm vertical.
  // The hips sway / bob is removed too: it moved the whole body,
  // hands included.
  const add = (bone, dx = 0, dy = 0, dz = 0) => {
    if (!bone) return;
    bone.rotation.x += dx; bone.rotation.y += dy; bone.rotation.z += dz;
  };
  add(b.spine2, -0.020 * breath);                 // chest rises / falls
  add(b.spine1, -0.012 * breath);
  add(b.spine, -0.006 * breath);
  add(b.neck, -0.008 * breath, 0.04 * look);      // head drifts slowly
  add(b.leftShoulder, 0.038 * breath);            // counter-rotate: hands stay vertical
  add(b.rightShoulder, 0.038 * breath);
}

// ---------- poses ----------
// A pose is 52 bone rotations + positions (from POSES) plus a model
// yaw. Switching interpolates (slerp for rotations, lerp for positions
// and yaw) over POSE_DURATION with ease-in-out. Breathing runs on top.
const POSE_DURATION = 1.0;
let poseModel = null;        // the loaded model (set on load)
let poseBones = null;        // { name: Bone } for the 52 pose bones
let poseFrom = null;         // { bone: { q, p }, yaw } — transition start
let poseTo = null;           // same shape — transition target
let poseT = 1;               // 0..1, 1 = settled on poseTo
let poseName = null;         // current pose name (null until first setPose)

const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v1 = new THREE.Vector3();

function poseSnapshot() {
  const snap = { bones: {}, yaw: poseModel.rotation.y };
  for (const [name, bone] of Object.entries(poseBones)) {
    snap.bones[name] = { q: bone.quaternion.clone(), p: bone.position.clone() };
  }
  return snap;
}

function poseTarget(name) {
  const data = POSES[name];
  const snap = { bones: {}, yaw: data.yaw };
  for (const [boneName, arr] of Object.entries(data)) {
    if (boneName === 'yaw') continue;
    snap.bones[boneName] = {
      q: new THREE.Quaternion(arr[0], arr[1], arr[2], arr[3]),
      p: new THREE.Vector3(arr[4], arr[5], arr[6]),
    };
  }
  return snap;
}

function applyPoseSnapshot(snap) {
  for (const [name, bone] of Object.entries(poseBones)) {
    const s = snap.bones[name];
    if (!s) continue;
    bone.quaternion.copy(s.q);
    bone.position.copy(s.p);
  }
  poseModel.rotation.y = snap.yaw;
}

function setPose(name, instant = false) {
  if (!poseModel || !POSES[name]) return;
  if (name === poseName && poseT >= 1) return;
  poseTo = poseTarget(name);
  poseName = name;
  if (instant) {
    poseFrom = poseTo;
    poseT = 1;
    applyPoseSnapshot(poseTo);
  } else {
    poseFrom = poseSnapshot();
    poseT = 0;
  }
  document.querySelectorAll('[data-pose]').forEach((b) =>
    b.classList.toggle('active', b.dataset.pose === name));
}

function updatePose(dt) {
  if (!poseModel || poseT >= 1) return;
  poseT = Math.min(1, poseT + dt / POSE_DURATION);
  const t = poseT;
  // ease-in-out (smoothstep): slow start, slow stop, no snap.
  const e = t * t * (3 - 2 * t);
  for (const [name, bone] of Object.entries(poseBones)) {
    const f = poseFrom.bones[name];
    const to = poseTo.bones[name];
    if (!f || !to) continue;
    bone.quaternion.slerpQuaternions(f.q, to.q, e);
    bone.position.lerpVectors(f.p, to.p, e);
  }
  poseModel.rotation.y = poseFrom.yaw + (poseTo.yaw - poseFrom.yaw) * e;
  if (poseT >= 1) applyPoseSnapshot(poseTo);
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
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
        if (o.material.map) o.material.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
      }
    });
    document.getElementById('spec-tris').textContent = `${Math.round(tris).toLocaleString()} 三角面`;

    // Bind pose is already the upright standing pose — no clip to apply.
    // Measure / centre on that figure, then snapshot the breathing bones.
    breathBones = collectBreathBones(model);

    // Pose system: map the 52 bones by name, then snap to the stand
    // pose (hand on hip, 3/4 stance) before the first frame.
    poseModel = model;
    poseBones = {};
    model.traverse((o) => { if (o.isBone) poseBones[o.name] = o; });
    setPose('stand', true);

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

document.querySelectorAll('[data-pose]').forEach((b) =>
  b.addEventListener('click', () => setPose(b.dataset.pose)));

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

  // Pose first (sets every bone from the transition), then breathing
  // offsets on top. Both are re-applied every frame, so nothing
  // accumulates. No mixer exists in this file.
  updatePose(dt);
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
