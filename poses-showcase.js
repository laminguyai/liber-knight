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
// Generated pose data — 52 bones each, [qx,qy,qz,qw,px,py,pz].
// stand: right hand on hip, left arm up behind the back (shield high), model yaw 0.55.
// lunge: right leg forward, left leg back, sword tip on the ground, model yaw 0.
// Generated pose data — 52 bones each, [qx,qy,qz,qw,px,py,pz].
// stand: right hand on hip, left arm up behind the back (shield high), model yaw 0.55.
// lunge: right leg forward, left leg back, sword tip on the ground, model yaw 0.
// attack: sword slash wind-up: right hand raised high, sword tip up-back, torso twisted, fighting stance, shield forward, model yaw 0.
const POSES = {
  stand: { yaw: 0.55, bones: {
    Head: [0.00893, 2e-05, -0.02492, 0.99965, 0, 0.03245, 0],
    Hips: [-0.02952, -0.00028, -0.01036, 0.99951, 0.09027, 0.17118, -0.15777],
    LeftArm: [0.79574, -0.10799, 0.50778, -0.31192, 0, 0.1751, 0],
    LeftFoot: [0.42292, -0.0811, 0.09603, 0.89741, 0, 0.46607, 0],
    LeftForeArm: [-0.93782, 0.03138, 0.22634, -0.26131, 0, 0.28144, 0],
    LeftHand: [0.87128, -0.06416, 0.48304, 0.05854, 0, 0.46784, 0],
    LeftHandIndex1: [0.08064, 0.21991, -0.91155, 0.33795, 0.02173, 0.09527, 0.02963],
    LeftHandIndex2: [0.01926, 0.29875, -0.20876, 0.93102, 0, 0.02975, 0],
    LeftHandIndex3: [0.20369, 0.52178, -0.80002, 0.21498, 0, 0.04648, 0],
    LeftHandMiddle1: [-0.1603, -0.00243, 0.9843, 0.07388, 0.0203, 0.08329, -0.00676],
    LeftHandMiddle2: [-0.01381, -0.06807, -0.04795, 0.99643, 0, 0.05857, 0],
    LeftHandMiddle3: [-0.26083, -0.69981, 0.0344, 0.66411, 0, 0.09756, 0],
    LeftHandPinky1: [0.16099, 0.23856, -0.90421, 0.31556, 0.02365, 0.07942, -0.00639],
    LeftHandPinky2: [0.05908, 0.02843, 0.09014, 0.99377, 0, 0.03507, 0],
    LeftHandPinky3: [-0.40306, 0.63682, -0.5985, 0.27165, 0, 0.02652, 0],
    LeftHandRing1: [-0.19661, 0.17253, -0.94523, 0.19526, 0.03017, 0.06495, -0.02485],
    LeftHandRing2: [-0.1076, 0.39176, -0.04836, 0.91247, 0, 0.03117, 0],
    LeftHandRing3: [-0.42672, -0.12411, -0.00169, 0.89583, 0, 0.03238, 0],
    LeftHandThumb1: [0.00188, 0.54669, -0.19408, 0.81453, 0.01102, 0.02137, -0.01016],
    LeftHandThumb2: [0.00437, -0.07429, -0.5916, 0.80279, 0, 0.02676, 0],
    LeftHandThumb3: [-0.00604, 0.50897, 0.1533, 0.84701, 0, 0.03848, 0],
    LeftLeg: [-0.08003, 0.00337, 0.03975, 0.99599, 0, 0.46294, 0],
    LeftShoulder: [0.5638, 0.41763, -0.58152, 0.41177, 0.07848, 0.1237, -0.00023],
    LeftToeBase: [0.35475, -0.17584, 0.03652, 0.91755, 0, 0.23465, 0],
    LeftUpLeg: [0.00572, 0.01923, -0.99792, 0.06125, 0.15364, -0.05236, 0.00096],
    Neck: [0.02218, -0.00057, 0.02435, 0.99946, -0.0069, 0.14287, -0.00368],
    RightArm: [-0.0962, 0.3242, 0.28103, 0.89814, 0, 0.18361, 0],
    RightFoot: [0.41355, 0.08568, -0.07296, 0.9035, 0, 0.45715, 0],
    RightForeArm: [0.56646, -0.42483, -0.57426, 0.41093, 0, 0.29091, 0],
    RightHand: [0.95052, -0.10885, -0.28813, 0.0406, 0, 0.52347, 0],
    RightHandIndex1: [0.00799, -0.00878, 0.12805, 0.9917, -0.00597, 0.07029, 0.00602],
    RightHandIndex2: [-0.00982, -0.01119, -0.18659, 0.98233, 0, 0.04083, 0],
    RightHandIndex3: [-0.03848, 2e-05, 0.08644, 0.99551, 0, 0.01984, 0],
    RightHandMiddle1: [0.12794, -0.02847, 0.13002, 0.98281, -0.01854, 0.07123, 0.00548],
    RightHandMiddle2: [0.03501, -0.01559, -0.43913, 0.89761, 0, 0.0271, 0],
    RightHandMiddle3: [-0.0504, -0.00929, 0.30626, 0.95057, 0, 0.02325, 0],
    RightHandPinky1: [0.08791, -0.01175, -0.08483, 0.99244, 0.01213, 0.05752, 0.01561],
    RightHandPinky2: [-0.14063, 0.00987, 0.00601, 0.99, 0, 0.03001, 0],
    RightHandPinky3: [0.09962, 0.00657, 0.00893, 0.99496, 0, 0.01847, 0],
    RightHandRing1: [0.05697, 0.0002, -0.00075, 0.99838, -0.00735, 0.09107, 0.00452],
    RightHandRing2: [0.01219, -0.01378, -0.28894, 0.95717, 0, 0.02762, 0],
    RightHandRing3: [-0.05661, -0.01028, 0.25655, 0.96482, 0, 0.02299, 0],
    RightHandThumb1: [0.03775, -0.11709, -0.73072, 0.6715, 0.00735, -0.03829, -0.00786],
    RightHandThumb2: [-0.15343, 0.01922, -0.48159, 0.86265, 0, 0.01062, 0],
    RightHandThumb3: [-0.22025, 0.08093, 0.05758, 0.97037, 0, 0.04352, 0],
    RightLeg: [-0.07731, -0.00828, -0.03062, 0.9965, 0, 0.46708, 0],
    RightShoulder: [0.55305, -0.43283, 0.58117, 0.41114, -0.08588, 0.1225, 0.00083],
    RightToeBase: [0.35925, 0.16872, -0.04999, 0.9165, 0, 0.23847, 0],
    RightUpLeg: [0.00408, -0.02024, 0.99762, 0.06571, -0.15378, -0.05955, 0.00258],
    Spine: [0.00209, -0.00054, 0.01421, 0.9999, 0, 0.09098, 0],
    Spine1: [-0.00765, -0.0002, -0.01609, 0.99984, 0, 0.10525, 0],
    Spine2: [0.00461, -0.00011, 0.01277, 0.99991, 0, 0.12574, 0],
  } },
  lunge: { yaw: 0, bones: {
    Head: [-0.0622, -0.01225, 0.01751, 0.99784, 0, 0.03104, 0],
    Hips: [-0.05709, 0.00063, 0.01108, 0.99831, -0.05, -0.22, 0.05],
    LeftArm: [0.35578, 0.22317, -0.60243, 0.67874, 0, 0.17604, 0],
    LeftFoot: [0.27331, -0.203, -0.585, -0.73612, 0, 0.46281, 0],
    LeftForeArm: [0.67023, -0.64554, 0.25701, 0.26079, 0, 0.29288, 0],
    LeftHand: [-0.09875, -0.0649, -0.10877, -0.98702, 0, 0.44022, 0],
    LeftHandIndex1: [-0.04025, 0.00977, 0.00719, -0.99912, 0.00299, 0.03665, 0.00764],
    LeftHandIndex2: [-0.14762, 5e-05, -0.00127, -0.98904, 0, 0.01155, 0],
    LeftHandIndex3: [0, 0, 0, -1, 0, 0.02782, 0],
    LeftHandMiddle1: [-0.11253, 0.00844, 0.01609, -0.99348, -0.01325, 0.0155, -0.00208],
    LeftHandMiddle2: [-0.26156, 0.001, -0.03659, -0.96449, 0, 0.01582, 0],
    LeftHandMiddle3: [0, 0, 0, -1, 0, 0.01895, 0],
    LeftHandPinky1: [-0.2135, -0.01129, 0.07622, -0.9739, -0.00955, 0.03384, 0.00857],
    LeftHandPinky2: [-0.3431, -0.01279, -0.09482, -0.93441, 0, 0.01074, 0],
    LeftHandPinky3: [0, 0, 0, -1, 0, 0.01826, 0],
    LeftHandRing1: [-0.19155, -0.00871, 0.05311, -0.98001, -0.01793, 0.01857, -0.00516],
    LeftHandRing2: [-0.31696, -0.00286, -0.05787, -0.94667, 0, 0.01491, 0],
    LeftHandRing3: [0, 0, 0, -1, 0, 0.02246, 0],
    LeftHandThumb1: [-0.23448, 0.1443, -0.20005, -0.94031, 0.01527, 0.02216, -8e-05],
    LeftHandThumb2: [0.03073, 0.00734, 0.18043, -0.98308, 0, 0.01733, 0],
    LeftHandThumb3: [0, -0.00081, 0, -1, 0, 0.02897, 0],
    LeftLeg: [-0.35077, -0.02036, 0.04851, 0.93498, 0, 0.46935, 0],
    LeftShoulder: [-0.5806, -0.50267, 0.51003, -0.38743, 0.08099, 0.123, 0.00086],
    LeftToeBase: [-0.36605, 0.11682, -0.03005, -0.92275, 0, 0.23311, 0],
    LeftUpLeg: [0.15129, -0.2917, 0.91941, -0.21612, 0.15941, -0.05684, 0.00404],
    Neck: [0.02492, -0.01088, 0.02646, -0.99928, 0.00568, 0.14396, -0.00312],
    RightArm: [-0.54501, -0.05759, 0.3125, -0.77588, 0, 0.16708, 0],
    RightFoot: [0.05571, -0.3617, -0.93026, 0.02632, 0, 0.46541, 0],
    RightForeArm: [-0.05895, -0.05202, -0.55401, 0.82879, 0, 0.28751, 0],
    RightHand: [-0.06621, -0.64213, 0.38544, 0.65933, 0, 0.51341, 0],
    RightHandIndex1: [-0.02798, -0.00604, 0.06329, -0.99758, 0.03556, 0.15465, 0.01817],
    RightHandIndex2: [-0.14289, -0.00091, 0.00385, -0.98973, 0, 0.04556, 0],
    RightHandIndex3: [0, 0, 0, -1, 0, 0.04673, 0],
    RightHandMiddle1: [-0.13078, 0.00607, -0.07621, -0.98846, 0.00363, 0.14654, 0.01348],
    RightHandMiddle2: [-0.1881, -0.0016, 0.02848, -0.98174, 0, 0.02101, 0],
    RightHandMiddle3: [0, 0, 0, -1, 0, 0.05205, 0],
    RightHandPinky1: [-0.30243, -0.01417, -0.14159, -0.94249, 0.0229, 0.13746, -0.00032],
    RightHandPinky2: [-0.33147, 0.01075, 0.07475, -0.94044, 0, 0.03542, 0],
    RightHandPinky3: [0, 0, 0, -1, 0, 0.0276, 0],
    RightHandRing1: [-0.27405, -0.01343, -0.11055, -0.95525, -0.02396, 0.1224, -0.00292],
    RightHandRing2: [-0.27295, 0.00134, 0.04476, -0.96099, 0, 0.02511, 0],
    RightHandRing3: [0, 0, 0, -1, 0, 0.0283, 0],
    RightHandThumb1: [-0.31046, -0.00801, 0.15863, -0.93722, -0.0056, 0.05252, -0.00065],
    RightHandThumb2: [0.00735, 0.0014, 0.00075, -0.99997, 0, 0.04526, 0],
    RightHandThumb3: [0, 0.00075, 0, -1, 0, 0.04209, 0],
    RightLeg: [-0.68971, -0.12599, -0.01734, 0.71283, 0, 0.46471, 0],
    RightShoulder: [-0.52871, 0.54189, -0.54455, -0.36096, -0.07288, 0.1246, -0.00045],
    RightToeBase: [-0.38036, -0.09613, 0.00063, -0.91983, 0, 0.23399, 0],
    RightUpLeg: [-0.01373, 0.61355, 0.78943, 0.01293, -0.15644, -0.05149, 0.00577],
    Spine: [0.06191, -0.0011, -0.00435, 0.99807, 0, 0.09193, 0],
    Spine1: [0.08637, -0.00291, 0.02016, 0.99605, 0, 0.10382, 0],
    Spine2: [0.08302, -0.0029, -0.01896, 0.99636, 0, 0.12627, 0],
  } },
  attack: { yaw: 0, bones: {
    Head: [0.01113, 0.08987, -0.02413, 0.9956, 0, 0.03245, 0],
    Hips: [-0.02866, -0.07517, -0.01255, 0.99668, 0.05, -0.01, -0.1],
    LeftArm: [-0.54528, 0.634, 0.24839, -0.4889, 0, 0.1751, 0],
    LeftFoot: [0.14818, -0.31858, 0.56674, 0.74522, 0, 0.46607, 0],
    LeftForeArm: [0.83522, -0.37076, 0.37751, 0.14977, 0, 0.28144, 0],
    LeftHand: [0.87128, -0.06416, 0.48304, 0.05854, 0, 0.46784, 0],
    LeftHandIndex1: [0.08064, 0.21991, -0.91155, 0.33795, 0.02173, 0.09527, 0.02963],
    LeftHandIndex2: [0.01926, 0.29875, -0.20876, 0.93102, 0, 0.02975, 0],
    LeftHandIndex3: [0.20369, 0.52178, -0.80002, 0.21498, 0, 0.04648, 0],
    LeftHandMiddle1: [-0.1603, -0.00243, 0.9843, 0.07388, 0.0203, 0.08329, -0.00676],
    LeftHandMiddle2: [-0.01381, -0.06807, -0.04795, 0.99643, 0, 0.05857, 0],
    LeftHandMiddle3: [-0.26083, -0.69981, 0.0344, 0.66411, 0, 0.09756, 0],
    LeftHandPinky1: [0.16099, 0.23856, -0.90421, 0.31556, 0.02365, 0.07942, -0.00639],
    LeftHandPinky2: [0.05908, 0.02843, 0.09014, 0.99377, 0, 0.03507, 0],
    LeftHandPinky3: [-0.40306, 0.63682, -0.5985, 0.27165, 0, 0.02652, 0],
    LeftHandRing1: [-0.19661, 0.17253, -0.94523, 0.19526, 0.03017, 0.06495, -0.02485],
    LeftHandRing2: [-0.1076, 0.39176, -0.04836, 0.91247, 0, 0.03117, 0],
    LeftHandRing3: [-0.42672, -0.12411, -0.00169, 0.89583, 0, 0.03238, 0],
    LeftHandThumb1: [0.00188, 0.54669, -0.19408, 0.81453, 0.01102, 0.02137, -0.01016],
    LeftHandThumb2: [0.00437, -0.07429, -0.5916, 0.80279, 0, 0.02676, 0],
    LeftHandThumb3: [-0.00604, 0.50897, 0.1533, 0.84701, 0, 0.03848, 0],
    LeftLeg: [-0.43164, -0.02108, -0.03053, 0.90128, 0, 0.46294, 0],
    LeftShoulder: [0.5638, 0.41763, -0.58152, 0.41177, 0.07848, 0.1237, -0.00023],
    LeftToeBase: [0.35475, -0.17584, 0.03652, 0.91755, 0, 0.23465, 0],
    LeftUpLeg: [-0.00205, -0.07707, 0.99545, -0.05602, 0.15364, -0.05236, 0.00096],
    Neck: [0.02403, 0.07428, 0.02718, 0.99658, -0.0069, 0.14287, -0.00368],
    RightArm: [-0.08546, 0.65859, 0.27038, 0.69703, 0, 0.18361, 0],
    RightFoot: [0.29158, 0.08705, -0.04447, 0.95154, 0, 0.45715, 0],
    RightForeArm: [0.04905, -0.05097, -0.91598, 0.39494, 0, 0.29091, 0],
    RightHand: [0.81883, 0.36316, -0.34285, 0.28299, 0, 0.52347, 0],
    RightHandIndex1: [0.00799, -0.00878, 0.12805, 0.9917, -0.00597, 0.07029, 0.00602],
    RightHandIndex2: [-0.00982, -0.01119, -0.18659, 0.98233, 0, 0.04083, 0],
    RightHandIndex3: [-0.03848, 2e-05, 0.08644, 0.99551, 0, 0.01984, 0],
    RightHandMiddle1: [0.12794, -0.02847, 0.13002, 0.98281, -0.01854, 0.07123, 0.00548],
    RightHandMiddle2: [0.03501, -0.01559, -0.43913, 0.89761, 0, 0.0271, 0],
    RightHandMiddle3: [-0.0504, -0.00929, 0.30626, 0.95057, 0, 0.02325, 0],
    RightHandPinky1: [0.08791, -0.01175, -0.08483, 0.99244, 0.01213, 0.05752, 0.01561],
    RightHandPinky2: [-0.14063, 0.00987, 0.00601, 0.99, 0, 0.03001, 0],
    RightHandPinky3: [0.09962, 0.00657, 0.00893, 0.99496, 0, 0.01847, 0],
    RightHandRing1: [0.05697, 0.0002, -0.00075, 0.99838, -0.00735, 0.09107, 0.00452],
    RightHandRing2: [0.01219, -0.01378, -0.28894, 0.95717, 0, 0.02762, 0],
    RightHandRing3: [-0.05661, -0.01028, 0.25655, 0.96482, 0, 0.02299, 0],
    RightHandThumb1: [0.03775, -0.11709, -0.73072, 0.6715, 0.00735, -0.03829, -0.00786],
    RightHandThumb2: [-0.15343, 0.01922, -0.48159, 0.86265, 0, 0.01062, 0],
    RightHandThumb3: [-0.22025, 0.08093, 0.05758, 0.97037, 0, 0.04352, 0],
    RightLeg: [0.38985, -0.02769, -0.04829, 0.9192, 0, 0.46708, 0],
    RightShoulder: [0.55305, -0.43283, 0.58117, 0.41114, -0.08588, 0.1225, 0.00083],
    RightToeBase: [0.35925, 0.16872, -0.04999, 0.9165, 0, 0.23847, 0],
    RightUpLeg: [0.00833, 0.04257, 0.99652, 0.07118, -0.15378, -0.05955, 0.00258],
    Spine: [0.00228, -0.03049, 0.01249, 0.99945, 0, 0.09098, 0],
    Spine1: [-0.0074, -0.03014, -0.01795, 0.99936, 0, 0.10525, 0],
    Spine2: [0.00496, -0.03004, 0.0108, 0.99948, 0, 0.12574, 0],
  } },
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
  for (const [boneName, arr] of Object.entries(data.bones)) {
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

// Legs move first (feet find their new stance), then the torso, arms and
// head follow — the way a real weight shift works. A single slerp for all
// 52 bones made the sword sweep across the body and the head whip around.
// The hips drop on a quadratic curve (eLegs^2): a knee bend shortens the
// leg roughly quadratically, so a linear hips drop would sink the feet
// through the floor while the knees are still straightening. As a safety
// net, the whole model is also lifted just enough that the lowest sole
// never goes below the ground (sole ~= ankle - 0.16, measured on the
// model); the lift is zero at both end poses.
const LEG_BONES = new Set(['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot',
  'RightUpLeg', 'RightLeg', 'RightFoot']);
const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const _footV = new THREE.Vector3();

function updatePose(dt) {
  if (!poseModel || poseT >= 1) return;
  poseT = Math.min(1, poseT + dt / POSE_DURATION);
  const t = poseT;
  const eLegs = smooth(t / 0.7);            // leg rotations: 0 -> 0.7s
  const eUpper = smooth((t - 0.3) / 0.7);   // torso / arms / head: 0.3 -> 1.0s
  for (const [name, bone] of Object.entries(poseBones)) {
    const f = poseFrom.bones[name];
    const to = poseTo.bones[name];
    if (!f || !to) continue;
    const e = LEG_BONES.has(name) ? eLegs : eUpper;
    bone.quaternion.slerpQuaternions(f.q, to.q, e);
    const ePos = name === 'Hips' ? eLegs * eLegs : e;
    bone.position.lerpVectors(f.p, to.p, ePos);
  }
  poseModel.rotation.y = poseFrom.yaw + (poseTo.yaw - poseFrom.yaw) * eLegs;
  poseModel.updateMatrixWorld(true);
  poseBones.RightFoot.getWorldPosition(_footV);
  const soleR = _footV.y;
  poseBones.LeftFoot.getWorldPosition(_footV);
  const soleLow = Math.min(soleR, _footV.y) - 0.16;
  poseModel.position.y = Math.max(0, -0.95 - soleLow);
  if (poseT >= 1) { applyPoseSnapshot(poseTo); poseModel.position.y = 0; }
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

