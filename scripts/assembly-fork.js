export function rotateBoneWorldCount(sources) {
  return sources.reduce((count, source) => (
    count + [...source.matchAll(/function rotateBoneWorld\b/g)].length
  ), 0);
}
