import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ---------------------------------------------------------------------------
// Liber Knight showcase — rigged upright model + procedural idle breathing.
//
// Model: public/knight-v3-rigged-draco.glb (existing asset; no regen).
// Prop: the shield baked into that GLB is wrong — hide its triangles at
// load, then attach standalone public/shield.glb to LeftForeArm (same
// approach as /assembly). Sword stays as baked in the knight file.
// Lighting: live key + cool rim + fill + hemisphere, ACES 1.05.
// Breathing: spine pitch + Spine2 Y-bob only (no Spine2 scale — that
// squeezed the parented shield into the torso).
// Shield: tall vertical outside left flank (Qy90-derived locked locals),
// DoubleSide for outer+inner faces; no Spine2 scale squeeze.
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
let shieldGroupRef = null; // LeftForeArm child; refreshed after skeleton update
let elapsed = 0;

// Named focus points as fractions of model height / width (front faces -Z after rotation).
const FOCUS = {
  helmet: { y: 0.9, yaw: 0, dist: 0.55 },
  chest:  { y: 0.7, yaw: 0, dist: 0.7 },
  shield: { y: 0.55, yaw: -35, dist: 0.95 },
  sword:  { y: 0.35, yaw: 35, dist: 1.0 },
};

// ---------- materials (PBR maps on the rigged GLB) ----------
function prepareMaterials(root, { doubleSide = false } = {}) {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m) continue;
      if (doubleSide) m.side = THREE.DoubleSide;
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
// No Spine2 uniform scale — it scaled LeftForeArm (+shield) into the torso.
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
    // Keep bind scale — do not scale the chest (shield is under this chain).
    s.obj.scale.copy(s.baseScale);
  }

  // Bone.matrixWorld must be current before skeleton.bind matrices update.
  // Shield is a child of LeftForeArm, so this also refreshes its world matrix.
  if (breathRoot) breathRoot.updateMatrixWorld(true);
  for (const mesh of skinnedMeshes) mesh.skeleton?.update?.();
  if (shieldGroupRef) shieldGroupRef.updateMatrixWorld(true);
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

const _v = new THREE.Vector3();
const _fa = new THREE.Vector3();
const _hand = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _closest = new THREE.Vector3();

/**
 * The knight GLB is one skinned mesh; the incorrect shield is geometry
 * weighted mostly to LeftForeArm and sitting far off the forearm axis.
 * Drop those triangles so only the correct standalone shield.glb remains.
 */
function hideBakedShield(mesh) {
  const skeleton = mesh.skeleton;
  const iFA = skeleton.bones.findIndex((b) => b.name === 'LeftForeArm');
  const iHand = skeleton.bones.findIndex((b) => b.name === 'LeftHand');
  if (iFA < 0) {
    console.warn('hideBakedShield: LeftForeArm not found');
    return { marked: 0, dropped: 0 };
  }

  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  const si = geo.attributes.skinIndex;
  const sw = geo.attributes.skinWeight;
  if (!pos || !si || !sw || !geo.index) {
    console.warn('hideBakedShield: missing skin attributes');
    return { marked: 0, dropped: 0 };
  }

  _fa.setFromMatrixPosition(new THREE.Matrix4().copy(skeleton.boneInverses[iFA]).invert());
  if (iHand >= 0) {
    _hand.setFromMatrixPosition(new THREE.Matrix4().copy(skeleton.boneInverses[iHand]).invert());
  } else {
    _hand.copy(_fa).add(new THREE.Vector3(0, -0.28, 0));
  }
  _axis.copy(_hand).sub(_fa);
  const axisLen = _axis.length() || 1;
  _axis.multiplyScalar(1 / axisLen);

  const weightOf = (vi, boneIndex) => {
    let w = 0;
    if (si.getX(vi) === boneIndex) w += sw.getX(vi);
    if (si.getY(vi) === boneIndex) w += sw.getY(vi);
    if (si.getZ(vi) === boneIndex) w += sw.getZ(vi);
    if (si.getW(vi) === boneIndex) w += sw.getW(vi);
    return w;
  };

  const radial = (vi) => {
    _v.fromBufferAttribute(pos, vi);
    const relX = _v.x - _fa.x;
    const relY = _v.y - _fa.y;
    const relZ = _v.z - _fa.z;
    const t = THREE.MathUtils.clamp(
      relX * _axis.x + relY * _axis.y + relZ * _axis.z,
      -0.15,
      axisLen + 0.2
    );
    _closest.copy(_fa).addScaledVector(_axis, t);
    return _v.distanceTo(_closest);
  };

  // Arm plating hugs the forearm; the baked kite shield sits farther out.
  // Slightly aggressive so no ragged kite fragments remain on the flank.
  const RADIAL_MIN = 0.12;
  const FA_WEIGHT_MIN = 0.32;
  const hide = new Uint8Array(pos.count);
  let marked = 0;
  for (let i = 0; i < pos.count; i++) {
    const wFA = weightOf(i, iFA);
    const wHand = iHand >= 0 ? weightOf(i, iHand) : 0;
    if (wFA < FA_WEIGHT_MIN && !(wFA > 0.18 && wHand > 0.18)) continue;
    if (radial(i) > RADIAL_MIN) {
      hide[i] = 1;
      marked++;
    }
  }

  const src = geo.index;
  const kept = [];
  let dropped = 0;
  for (let t = 0; t < src.count; t += 3) {
    const a = src.getX(t);
    const b = src.getX(t + 1);
    const c = src.getX(t + 2);
    // Drop if any corner is a shield candidate (cleans leftover rags).
    if (hide[a] + hide[b] + hide[c] >= 1) {
      dropped++;
      continue;
    }
    kept.push(a, b, c);
  }
  geo.setIndex(kept);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  console.log(`hideBakedShield: marked ${marked} verts, dropped ${dropped} tris`);
  return { marked, dropped };
}

// Match user-shield-back-target.png: tall vertical OUTSIDE left arm.
// shield.glb +Z = outer face → Qy(90) → +X outward. DoubleSide for inner.
// Always world-bake at bind (elapsed=0) then attach — avoids stale hand-tuned locals.
const SHIELD_SCALE = 0.52;
const SHIELD_WORLD_OFFSET = { x: 0.12, y: 0.05, z: 0.0 };
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function attachStandaloneShield(shieldScene, model) {
  const leftForeArm = model.getObjectByName('LeftForeArm');
  const leftHand = model.getObjectByName('LeftHand');
  if (!leftForeArm || !leftHand) {
    console.warn('attachStandaloneShield: LeftForeArm/LeftHand missing');
    return null;
  }

  elapsed = 0;
  if (breathBones) applyBreathing();
  model.updateMatrixWorld(true);

  if (shieldGroupRef?.parent) shieldGroupRef.parent.remove(shieldGroupRef);

  const faHead = leftForeArm.getWorldPosition(new THREE.Vector3());
  const faTail = leftHand.getWorldPosition(new THREE.Vector3());
  const faMid = faHead.clone().add(faTail).multiplyScalar(0.5);

  const shieldGroup = new THREE.Group();
  shieldGroup.name = 'standalone-shield';
  shieldScene.position.set(0, 0, 0);
  shieldScene.rotation.set(0, 0, 0);
  shieldScene.scale.set(1, 1, 1);
  shieldGroup.add(shieldScene);

  turntable.add(shieldGroup);
  shieldGroup.scale.setScalar(SHIELD_SCALE);
  shieldGroup.position.copy(faMid).add(
    new THREE.Vector3(SHIELD_WORLD_OFFSET.x, SHIELD_WORLD_OFFSET.y, SHIELD_WORLD_OFFSET.z)
  );
  shieldGroup.quaternion.setFromAxisAngle(Y_AXIS, THREE.MathUtils.degToRad(90));
  shieldGroup.updateMatrixWorld(true);
  leftForeArm.attach(shieldGroup);
  // Keep bone-local quaternion from attach — do NOT euler round-trip
  // (that introduced ~12° roll and a front-view lean).

  const q = shieldGroup.quaternion;
  const local = {
    pos: {
      x: +shieldGroup.position.x.toFixed(4),
      y: +shieldGroup.position.y.toFixed(4),
      z: +shieldGroup.position.z.toFixed(4),
    },
    quat: [+q.x.toFixed(5), +q.y.toFixed(5), +q.z.toFixed(5), +q.w.toFixed(5)],
    eulerDeg: {
      x: +THREE.MathUtils.radToDeg(shieldGroup.rotation.x).toFixed(2),
      y: +THREE.MathUtils.radToDeg(shieldGroup.rotation.y).toFixed(2),
      z: +THREE.MathUtils.radToDeg(shieldGroup.rotation.z).toFixed(2),
    },
    scale: SHIELD_SCALE,
  };
  // Re-apply rounded pos + quat only (stable, no euler corruption).
  shieldGroup.position.set(local.pos.x, local.pos.y, local.pos.z);
  shieldGroup.quaternion.set(local.quat[0], local.quat[1], local.quat[2], local.quat[3]);
  shieldGroup.scale.setScalar(local.scale);
  shieldGroup.updateMatrixWorld(true);

  shieldGroupRef = shieldGroup;
  let sideLog = 'n/a';
  shieldScene.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m) sideLog = m.side === THREE.DoubleSide ? 'DoubleSide' : String(m.side);
  });
  console.log('Shield parented to LeftForeArm (Qy90 outward @ bind)');
  console.log('Shield material side', sideLog);
  console.log('Shield LOCAL final', JSON.stringify(local));
  return shieldGroup;
}

function countTris(root) {
  let tris = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  return tris;
}

function prepareMeshShadows(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
  });
}

// ---------- load ----------
const draco = new DRACOLoader().setDecoderPath(`${BASE}draco/`);
console.log('Draco path:', `${BASE}draco/`);
const gltfLoader = new GLTFLoader().setDRACOLoader(draco);

async function loadShowcase() {
  const onProgress = (label) => (e) => {
    if (!e.total) return;
    const pct = Math.round((e.loaded / e.total) * 100);
    loaderFill.style.width = `${pct}%`;
    loaderText.textContent = `載入${label} ${pct}%`;
  };

  const [knightGltf, shieldGltf] = await Promise.all([
    gltfLoader.loadAsync(`${BASE}knight-v3-rigged-draco.glb`, onProgress('騎士')),
    gltfLoader.loadAsync(`${BASE}shield.glb`, onProgress('盾')),
  ]);

  console.log('Model loaded successfully:', knightGltf);
  const model = knightGltf.scene;
  skinnedMeshes = [];
  model.traverse((o) => {
    if (o.isSkinnedMesh) skinnedMeshes.push(o);
  });

  for (const mesh of skinnedMeshes) hideBakedShield(mesh);

  prepareMeshShadows(model);
  prepareMeshShadows(shieldGltf.scene);
  prepareMaterials(model);
  // DoubleSide: user could not see the shield back when orbiting.
  prepareMaterials(shieldGltf.scene, { doubleSide: true });

  breathRoot = model;
  breathBones = collectBreathBones(model);

  // Centre from the knight alone before attaching the standalone shield.
  const box = poseBox(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  model.position.set(-center.x, -box.min.y, -center.z);
  modelHeight = size.y;
  turntable.add(model);
  turntable.updateMatrixWorld(true);

  attachStandaloneShield(shieldGltf.scene, model);

  document.getElementById('spec-tris').textContent =
    `${Math.round(countTris(turntable)).toLocaleString()} 三角面`;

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
}

loadShowcase().catch((err) => {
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
