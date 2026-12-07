import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { rotateBoneWorldCount } from '../scripts/assembly-fork.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('a second rotateBoneWorld is a copied assembly page', () => {
  const once = 'function rotateBoneWorld(bone, axis, angle) {\n}\n';
  assert.equal(rotateBoneWorldCount([once]), 1);
  assert.equal(rotateBoneWorldCount([once, once]), 2);
});

test('showcase v2 imports assembly-showcase.js', () => {
  const entry = fs.readFileSync(path.join(root, 'showcase-v2-entry.js'), 'utf8');
  assert.match(
    entry,
    /import '\.\/assembly-showcase\.js'/,
    'showcase-v2-entry.js must import ./assembly-showcase.js. Do not copy the page.',
  );
  assert.equal(
    fs.existsSync(path.join(root, 'showcase-v2-showcase.js')),
    false,
    'delete showcase-v2-showcase.js. It was a copy of assembly-showcase.js.',
  );
});

test('rotateBoneWorld is defined once', () => {
  const sources = fs.readdirSync(root)
    .filter((name) => name.endsWith('.js'))
    .map((name) => fs.readFileSync(path.join(root, name), 'utf8'));
  assert.equal(
    rotateBoneWorldCount(sources),
    1,
    'rotateBoneWorld must live only in assembly-showcase.js. Import that module instead of copying the page.',
  );
});
