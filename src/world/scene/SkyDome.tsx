import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, Mesh, Quaternion, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { GRAIN, TIME } from '../render/shading';
import { SKY_GLSL, SUN_DIR, SUN_DISTANCE, SUN_HALF_ANGLE, v3 } from './sky';

const SUN_SIZE = 2 * Math.tan(SUN_HALF_ANGLE) * SUN_DISTANCE;
const SUN_QUATERNION = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), SUN_DIR.clone().negate());

const PLANET_BEARING = Math.atan2(SUN_DIR.z, SUN_DIR.x) + (44 * Math.PI) / 180;
const PLANET_ELEVATION = (27 * Math.PI) / 180;
const PLANET = new Vector3(
  Math.cos(PLANET_ELEVATION) * Math.cos(PLANET_BEARING),
  Math.sin(PLANET_ELEVATION),
  Math.cos(PLANET_ELEVATION) * Math.sin(PLANET_BEARING)
);
const PLANET_X = new Vector3().crossVectors(PLANET, new Vector3(0, 1, 0)).normalize();
const PLANET_Y = new Vector3().crossVectors(PLANET_X, PLANET);
const PLANET_RADIUS = 0.27;

const DOME_VERTEX = `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}
`;

const NOISE = `
float skyHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float skyNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), f.x), mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float dustBands(vec2 p) {
  return skyNoise(p) * 0.55 + skyNoise(p * 2.3 + 7.1) * 0.3 + skyNoise(p * 5.1 + 3.7) * 0.15;
}
`;

const DOME_FRAGMENT = `
uniform float uTime;
uniform float uGrain;
varying vec3 vDir;
${SKY_GLSL}
${NOISE}
const vec3 PLANET = ${v3(PLANET)};
const vec3 PLANET_X = ${v3(PLANET_X)};
const vec3 PLANET_Y = ${v3(PLANET_Y)};

void main() {
  vec3 d = normalize(vDir);
  vec3 col = skyColor(d);
  float facing = dot(d, PLANET);
  if (facing > 0.0) {
    vec2 p = vec2(dot(d, PLANET_X), dot(d, PLANET_Y)) / facing / ${PLANET_RADIUS.toFixed(3)};
    float r = length(p);
    float disc = 1.0 - smoothstep(0.985, 1.0, r);
    float lit = smoothstep(-0.9, 1.0, dot(p, normalize(vec2(-0.86, -0.5))));
    float bands = 0.85 + 0.3 * dustBands(vec2(p.x * 1.4 + p.y * 0.5, p.y * 7.0 - p.x * 2.0));
    float rim = smoothstep(0.7, 1.0, r) * lit;
    col = mix(col, col * (0.62 + 0.75 * lit) * bands + ${v3([0.2, 0.05, 0.004])} * rim, disc * smoothstep(0.02, 0.3, d.y));
  }
  vec2 around = vec2(dot(d.xz, vec2(-SKY_SUN_H.y, SKY_SUN_H.x)), d.y);
  float streak = dustBands(vec2(around.x * 2.2 + uTime * 0.002, around.y * 15.0 - around.x * 2.4 + dustBands(around * 4.0) * 2.2));
  col *= 1.0 + (streak - 0.5) * 0.3 * smoothstep(0.0, 0.08, d.y) * (1.0 - smoothstep(0.35, 0.8, d.y));
  float n = fract(sin(dot(gl_FragCoord.xy + uGrain, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  gl_FragColor = vec4(col * (1.0 + n * 0.035), 1.0);
}
`;

const SUN_VERTEX = `
varying vec2 vAt;
void main() {
  vAt = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SUN_FRAGMENT = `
varying vec2 vAt;
void main() {
  float soft = fwidth(vAt.x) * 1.2;
  float disc = 1.0 - smoothstep(0.96 - soft, 0.96, length(vAt));
  float bite = smoothstep(0.62 - soft, 0.62, length(vAt - vec2(0.7, 0.52)));
  float edge = smoothstep(0.35, 0.95, length(vAt));
  float alpha = disc * bite;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(6.2, 4.3, 1.5), vec3(4.6, 2.5, 0.5), edge), alpha);
}
`;

const createSunMaterial = () =>
  new ShaderMaterial({ vertexShader: SUN_VERTEX, fragmentShader: SUN_FRAGMENT, transparent: true, depthWrite: false });

export default function SkyDome({ onSun }: { onSun: (m: Mesh | null) => void }) {
  const sunRef = useRef<Mesh>(null);
  const sunMaterial = useMemo(() => createSunMaterial(), []);
  const dome = useMemo(() => {
    const geometry = new SphereGeometry(1, 48, 24);
    const material = new ShaderMaterial({
      vertexShader: DOME_VERTEX,
      fragmentShader: DOME_FRAGMENT,
      uniforms: { uTime: TIME, uGrain: GRAIN },
      side: BackSide,
      depthWrite: false,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1000;
    return mesh;
  }, []);

  useEffect(
    () => () => {
      dome.geometry.dispose();
      (dome.material as ShaderMaterial).dispose();
      sunMaterial.dispose();
    },
    [dome, sunMaterial]
  );

  useEffect(() => {
    onSun(sunRef.current);
    return () => onSun(null);
  }, [onSun]);

  useFrame(({ camera }) => {
    sunRef.current?.position.copy(camera.position).addScaledVector(SUN_DIR, SUN_DISTANCE);
  });

  return (
    <>
      <primitive object={dome} />
      <mesh ref={sunRef} quaternion={SUN_QUATERNION} material={sunMaterial} frustumCulled={false}>
        <planeGeometry args={[SUN_SIZE, SUN_SIZE]} />
      </mesh>
    </>
  );
}
