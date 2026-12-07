import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { missingGlbRefs, repoGlbProblems } from '../scripts/glb-refs.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const publicGlbs = [
  'knight-v3.glb',
  'knight-v3-rigged-draco.glb',
  'knight-v3-shaded.glb',
  'liber-knight.glb',
  'person-tpose-rigged.glb',
  'shield.glb',
  'sword.glb',
];

// Homepage MODELS block before fa2afe4, which loaded two GLBs already
// removed in 950381d and 68b9282.
const BEFORE_FA2AFE4 = `
const MODELS = {
  'knight-pose-stand.glb': { label: 'Stand', note: '站立姿勢' },
  'knight-pose-crouch.glb': { label: 'Crouch', note: '蹲姿' },
};
const DEFAULT_MODEL = 'knight-pose-stand.glb';
`;

test('flags the deleted pose GLBs the homepage used to load', () => {
  assert.deepEqual(missingGlbRefs(BEFORE_FA2AFE4, publicGlbs), [
    'knight-pose-stand.glb',
    'knight-pose-crouch.glb',
  ]);
  assert.deepEqual(
    missingGlbRefs('mid-frame of the deleted knight-pose-stand clip', publicGlbs),
    ['knight-pose-stand.glb'],
  );
});

test('every GLB name and pose shortcut in the repo exists', () => {
  assert.deepEqual(repoGlbProblems(root), []);
});
