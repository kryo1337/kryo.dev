export const INVERSE_ACES_GLSL = `
const mat3 INV_ACES_OUT = mat3(
  vec3(0.64304, 0.05927, 0.00596),
  vec3(0.31119, 0.93144, 0.06393),
  vec3(0.04578, 0.00929, 0.93012)
);
const mat3 INV_ACES_IN = mat3(
  vec3(1.76474, -0.14703, -0.03634),
  vec3(-0.67578, 1.16025, -0.16244),
  vec3(-0.08896, -0.01322, 1.19877)
);
vec3 inverseAces(vec3 c) {
  vec3 y = clamp(INV_ACES_OUT * c, 0.0, 0.873);
  vec3 a = y * 0.983729 - 1.0;
  vec3 b = y * 0.432951 - 0.0245786;
  vec3 k = y * 0.238081 + 0.000090537;
  vec3 x = (-b - sqrt(b * b - 4.0 * a * k)) / (2.0 * a);
  return max(INV_ACES_IN * x, 0.0) * 0.6;
}
`;
