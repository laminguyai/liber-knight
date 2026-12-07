const BARE_SHOULDER = /(?<![\d.])0\.038(?![\d.])/;

export function breathProblems(source) {
  if (!source.includes('function applyBreathing')) return [];
  const problems = [];
  if (BARE_SHOULDER.test(source)) {
    problems.push(
      'hardcoded shoulder pitch 0.038. Use shoulderPitch() from breath.js so it stays equal to -(spine + spine1 + spine2).',
    );
  }
  const start = source.indexOf('function applyBreathing');
  const next = source.indexOf('\nfunction ', start + 1);
  const body = next === -1 ? source.slice(start) : source.slice(start, next);
  if (!body.includes('shoulderPitch()')) {
    problems.push(
      'applyBreathing must counter-rotate both shoulders with shoulderPitch(). Freezing them leaves the hands swinging (8c7c602).',
    );
  }
  if (!body.includes('leftShoulder') || !body.includes('rightShoulder')) {
    problems.push(
      'applyBreathing must move leftShoulder and rightShoulder. Freezing them leaves the hands swinging (8c7c602).',
    );
  }
  return problems;
}
