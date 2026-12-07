export const BREATH_PERIOD = 4;
export const LOOK_PERIOD = 11;

export const BREATH_PITCH = {
  spine: -0.006,
  spine1: -0.012,
  spine2: -0.020,
  neck: -0.008,
};

export const LOOK_YAW = 0.04;

export function shoulderPitch(pitch = BREATH_PITCH) {
  return -(pitch.spine + pitch.spine1 + pitch.spine2);
}
