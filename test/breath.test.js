import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { BREATH_PITCH, shoulderPitch } from '../breath.js';
import { breathProblems } from '../scripts/breath-check.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// showcase.js applyBreathing before 8c7c602: shoulders were left frozen
// because moving them had swung the hands. Freezing them did not help.
const FROZEN_SHOULDERS = `
function applyBreathing() {
  const breath = Math.sin((elapsed * Math.PI * 2) / 4.0);
  const set = (bone, dx = 0, dy = 0, dz = 0) => {
    bone.obj.rotation.set(bone.base.x + dx, bone.base.y + dy, bone.base.z + dz);
  };
  set(b.spine2, -0.020 * breath);
  set(b.spine1, -0.012 * breath);
  set(b.spine, -0.006 * breath);
  set(b.neck, -0.008 * breath, 0.04 * look);
  if (b.hips) {
    b.hips.obj.rotation.set(b.hips.base.x, b.hips.base.y, b.hips.base.z + 0.008 * sway);
    b.hips.obj.position.y = b.hips.basePos.y + 0.006 * breath;
  }
}
`;

const HARDCODED_SHOULDER = `
function applyBreathing() {
  set(b.spine2, -0.020 * breath);
  set(b.spine1, -0.012 * breath);
  set(b.spine, -0.006 * breath);
  set(b.leftShoulder, 0.038 * breath);
  set(b.rightShoulder, 0.038 * breath);
}
`;

test('shoulder pitch cancels the spine chain and is not zero', () => {
  assert.deepEqual(BREATH_PITCH, {
    spine: -0.006,
    spine1: -0.012,
    spine2: -0.020,
    neck: -0.008,
  });
  assert.equal(shoulderPitch(), -(BREATH_PITCH.spine + BREATH_PITCH.spine1 + BREATH_PITCH.spine2));
  assert.notEqual(shoulderPitch(), 0);
});

test('rejects frozen shoulders from before 8c7c602', () => {
  const problems = breathProblems(FROZEN_SHOULDERS);
  assert.ok(problems.some((problem) => problem.includes('shoulderPitch()')));
  assert.ok(problems.some((problem) => problem.includes('leftShoulder')));
});

test('rejects a hardcoded 0.038 shoulder pitch', () => {
  assert.ok(breathProblems(HARDCODED_SHOULDER).some((problem) => problem.includes('0.038')));
});

test('every applyBreathing uses shoulderPitch()', () => {
  const problems = [];
  for (const name of fs.readdirSync(root)) {
    if (!name.endsWith('.js')) continue;
    const source = fs.readFileSync(path.join(root, name), 'utf8');
    for (const problem of breathProblems(source)) problems.push(`${name}: ${problem}`);
  }
  assert.deepEqual(problems, []);
});
