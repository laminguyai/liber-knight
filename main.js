import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const BASE = import.meta.env.BASE_URL;

const MODELS = {
  'knight-v3-rigged-draco.glb': {
    label: 'Stand',
    note: '站立姿勢',
  },
};

const DEFAULT_MODEL = 'knight-v3-rigged-draco.glb';

const statusEl = document.getElementById('status');
const labelEl = document.getElementById('model-label');
const container = document.getElementById('app');
const buttons = [...document.querySelectorAll('#toolbar button[data-model]')];

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x12141a);

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.01,
  1000
);
camera.position.set(1.8, 1.2, 2.4);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
container.appendChild(renderer.domElement);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.85;

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.target.set(0, 0.8, 0);

scene.add(new THREE.AmbientLight(0xffffff, 0.35));
scene.add(new THREE.HemisphereLight(0xe8eef8, 0x2a2218, 0.4));

const key = new THREE.DirectionalLight(0xffffff, 1.35);
key.position.set(3.2, 5.5, 2.4);
scene.add(key);

const fill = new THREE.DirectionalLight(0xc8d8ff, 0.55);
fill.position.set(-3.5, 2.2, -2.2);
scene.add(fill);

const rim = new THREE.DirectionalLight(0xffe6cc, 0.35);
rim.position.set(-1.2, 3.5, -4);
scene.add(rim);

const grid = new THREE.GridHelper(4, 16, 0x3a3a42, 0x23232a);
scene.add(grid);

const draco = new DRACOLoader().setDecoderPath(`${BASE}draco/`);
const loader = new GLTFLoader().setDRACOLoader(draco);
const clock = new THREE.Clock();
let currentRoot = null;
let mixer = null;
let framedOnce = false;
let loadToken = 0;

function frameObject(object) {
  // SkinnedMesh bind AABB is misleading after pose — sample bones too.
  const box = new THREE.Box3();
  object.updateMatrixWorld(true);
  object.traverse((obj) => {
    if (obj.isBone) {
      box.expandByPoint(new THREE.Vector3().setFromMatrixPosition(obj.matrixWorld));
    } else if (obj.isMesh && !obj.isSkinnedMesh) {
      box.expandByObject(obj);
    }
  });
  if (box.isEmpty()) box.setFromObject(object);

  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const fitDist = maxDim / (2 * Math.tan((Math.PI * camera.fov) / 360));
  const direction = new THREE.Vector3(1, 0.55, 1.2).normalize();
  camera.position.copy(center).addScaledVector(direction, fitDist * 1.45);
  controls.target.copy(center);
  controls.update();
  camera.near = Math.max(fitDist / 100, 0.001);
  camera.far = fitDist * 100;
  camera.updateProjectionMatrix();
}

function prepareMaterials(root) {
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m) continue;
      m.side = THREE.DoubleSide;
      if ('envMapIntensity' in m) m.envMapIntensity = 1.0;
      if (m.emissiveMap) {
        m.color.set(0x000000);
        m.emissive.set(0xffffff);
        m.emissiveIntensity = 0.92;
        m.metalness = 0;
        m.roughness = 1;
        if ('envMapIntensity' in m) m.envMapIntensity = 0;
      } else if (m.map) {
        m.map.colorSpace = THREE.SRGBColorSpace;
        m.map.needsUpdate = true;
      }
      m.needsUpdate = true;
    }
  });
}

/**
 * Pose GLBs keep the visible stand/crouch in an animation clip mid-frame.
 * Bind pose alone is upright for both files — must apply AnimationMixer.
 */
function applyPoseClip(gltf) {
  if (mixer) {
    mixer.stopAllAction();
    mixer.uncacheRoot?.(currentRoot);
    mixer = null;
  }

  const clip = gltf.animations?.[0];
  if (!clip) {
    return { clipName: null, time: 0, duration: 0 };
  }

  mixer = new THREE.AnimationMixer(gltf.scene);
  const action = mixer.clipAction(clip);
  action.reset();
  action.play();
  action.paused = true;
  const mid = clip.duration * 0.5;
  action.time = mid;
  mixer.setTime(mid);
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((obj) => {
    if (obj.isSkinnedMesh) obj.skeleton?.update?.();
  });

  return {
    clipName: clip.name || 'clip',
    time: mid,
    duration: clip.duration,
  };
}

function setActiveButton(modelName) {
  for (const btn of buttons) {
    btn.classList.toggle('active', btn.dataset.model === modelName);
  }
}

function assetUrl(modelName) {
  const base = BASE.endsWith('/') ? BASE : `${BASE}/`;
  return `${base}${modelName}`;
}

function loadModel(modelName, { refit = true } = {}) {
  const meta = MODELS[modelName];
  if (!meta) return;

  const token = ++loadToken;
  statusEl.classList.remove('hidden');
  statusEl.textContent = `載入 Liber Knight · ${meta.label}…`;
  setActiveButton(modelName);
  labelEl.textContent = `${meta.label} — ${meta.note}`;

  loader.load(
    assetUrl(modelName),
    (gltf) => {
      if (token !== loadToken) return;
      if (currentRoot) {
        scene.remove(currentRoot);
        currentRoot.traverse((o) => {
          if (o.geometry) o.geometry.dispose?.();
          if (o.material) {
            const list = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of list) m.dispose?.();
          }
        });
        currentRoot = null;
      }

      currentRoot = gltf.scene;
      prepareMaterials(currentRoot);
      const poseInfo = applyPoseClip(gltf);
      scene.add(currentRoot);

      if (poseInfo.clipName) {
        labelEl.textContent = `${meta.label} — ${meta.note} · ${poseInfo.clipName} @ ${(poseInfo.time).toFixed(2)}s`;
      }

      if (refit || !framedOnce) {
        frameObject(currentRoot);
        framedOnce = true;
      }
      statusEl.classList.add('hidden');
      statusEl.textContent = '';
    },
    (xhr) => {
      if (token !== loadToken) return;
      if (xhr.total) {
        const pct = Math.round((xhr.loaded / xhr.total) * 100);
        statusEl.textContent = `載入 Liber Knight · ${meta.label}… ${pct}%`;
      }
    },
    (err) => {
      if (token !== loadToken) return;
      console.error(err);
      statusEl.classList.remove('hidden');
      statusEl.textContent = `載入失敗：${err?.message || err}`;
    }
  );
}

for (const btn of buttons) {
  btn.addEventListener('click', () => {
    loadModel(btn.dataset.model, { refit: true });
  });
}

const initial = new URLSearchParams(location.search).get('pose');
const poseMap = {
  stand: 'knight-v3-rigged-draco.glb',
};
// ?pose=crouch no longer has a file (knight-pose-crouch.glb was deleted
// from the repo by the user) — it now falls through to DEFAULT_MODEL.
loadModel(poseMap[initial] || (MODELS[initial] ? initial : DEFAULT_MODEL));

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  if (mixer) mixer.update(dt);
  controls.update();
  renderer.render(scene, camera);
}
animate();
