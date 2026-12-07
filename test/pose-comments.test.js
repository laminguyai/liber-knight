import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { poseCommentProblems } from '../scripts/pose-comments.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// The block 842861a pasted onto the 9398f02 "left hand on hip" note,
// including the duplicated paragraph from that commit.
const STACKED = `
// stand: bind pose + left hand on hip (CCD IK, hand 8 mm from target,
// Generated pose data — 52 bones each, [qx,qy,qz,qw,px,py,pz].
// stand: right hand on hip, left arm up behind the back (shield high), model yaw 0.55.
// Generated pose data — 52 bones each, [qx,qy,qz,qw,px,py,pz].
// stand: right hand on hip, left arm up behind the back (shield high), model yaw 0.55.
`;

test('rejects the stacked pose descriptions from 842861a', () => {
  const problems = poseCommentProblems(STACKED);
  assert.ok(problems.some((problem) => problem.includes('both hands')));
  assert.ok(problems.some((problem) => problem.includes('pasted twice')));
});

test('poses-showcase.js does not stack contradictory pose descriptions', () => {
  const source = fs.readFileSync(path.join(root, 'poses-showcase.js'), 'utf8');
  assert.deepEqual(poseCommentProblems(source), []);
});
