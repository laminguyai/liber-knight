import fs from 'node:fs';
import path from 'node:path';

const GLB_NAME = /[\w.-]+\.glb/g;
const POSE_STEM = /knight-pose-[\w-]+/g;

export function referencedGlbs(source) {
  const names = [...source.matchAll(GLB_NAME)].map((match) => match[0]);
  for (const match of source.matchAll(POSE_STEM)) {
    const stem = match[0].replace(/\.glb$/, '');
    names.push(`${stem}.glb`);
  }
  return [...new Set(names)];
}

export function missingGlbRefs(source, existingNames) {
  const existing = new Set(existingNames);
  return referencedGlbs(source).filter((name) => !existing.has(name));
}

export function poseMapKeys(mainSource) {
  const block = mainSource.match(/const poseMap = \{([\s\S]*?)\n\};/);
  if (!block) return [];
  return [...block[1].matchAll(/^\s*(\w+)\s*:/gm)].map((match) => match[1]);
}

export function poseQueryProblems(readme, keys) {
  const queries = [...new Set([...readme.matchAll(/\?pose=(\w+)/g)].map((match) => match[1]))];
  return queries
    .filter((query) => !keys.includes(query))
    .map((query) => (
      `README.md documents ?pose=${query}, but main.js poseMap has no "${query}". Add the mapping or delete the shortcut.`
    ));
}

export function crouchProblems(source, keys, file) {
  if (keys.includes('crouch') || !/crouch/i.test(source)) return [];
  return [
    `${file} mentions crouch, but main.js poseMap has no crouch. Delete the mention or restore the pose.`,
  ];
}

function sourceFiles(root) {
  return fs.readdirSync(root).filter((name) => (
    name.endsWith('.js') || name.endsWith('.html') || name === 'README.md'
  ));
}

export function repoGlbProblems(root) {
  const existing = fs.readdirSync(path.join(root, 'public')).filter((name) => name.endsWith('.glb'));
  const mainSource = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  const keys = poseMapKeys(mainSource);
  const problems = [];

  for (const file of sourceFiles(root)) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    for (const name of missingGlbRefs(source, existing)) {
      problems.push(
        `${file} names ${name}, which is not in public/. Remove the reference or add the file.`,
      );
    }
    problems.push(...crouchProblems(source, keys, file));
  }

  problems.push(...poseQueryProblems(
    fs.readFileSync(path.join(root, 'README.md'), 'utf8'),
    keys,
  ));
  return problems;
}
