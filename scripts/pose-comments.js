export function poseCommentProblems(source) {
  const problems = [];
  const left = (source.match(/left hand on hip/gi) || []).length;
  const right = (source.match(/right hand on hip/gi) || []).length;
  const generated = (source.match(/Generated pose data/g) || []).length;
  if (left > 0 && right > 0) {
    problems.push(
      'Pose comments say both hands are on the hip. Delete them; the POSES data is the pose.',
    );
  }
  if (right > 1 || generated > 1) {
    problems.push(
      'The pose description was pasted twice. Do not stack descriptions on POSES.',
    );
  }
  return problems;
}
