import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BackSide, Box3, Mesh, ShaderMaterial, Vector3 } from 'three';
import { ROOM_LIGHTS, type RoomLight } from '../map';
import { LOW_END } from '../quality';
import { TIME } from '../render/shading';
import { SUN_DIR, v3 } from './sky';

const STEPS = LOW_END ? 10 : 22;

const VERTEX = `
varying vec3 vWorld;
void main() {
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}
`;

const fragmentOf = ({ window: sunWindow, slot, from, to }: RoomLight) => `
uniform float uTime;
varying vec3 vWorld;
const vec3 LO = ${v3([...from])};
const vec3 HI = ${v3([...to])};
const vec3 SUN = ${v3(SUN_DIR)};

float shaftHash(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}
float shaftNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 near = vec4(shaftHash(i), shaftHash(i + vec3(1, 0, 0)), shaftHash(i + vec3(0, 1, 0)), shaftHash(i + vec3(1, 1, 0)));
  vec4 far = vec4(shaftHash(i + vec3(0, 0, 1)), shaftHash(i + vec3(1, 0, 1)), shaftHash(i + vec3(0, 1, 1)), shaftHash(i + vec3(1, 1, 1)));
  vec4 slab = mix(near, far, f.z);
  vec2 row = mix(slab.xy, slab.zw, f.y);
  return mix(row.x, row.y, f.x);
}

float lit(vec3 p) {
  float run = (${sunWindow.x.toFixed(2)} - p.x) / SUN.x;
  vec2 at = (p + SUN * run).yz - vec2(${sunWindow.y.toFixed(2)}, ${sunWindow.z.toFixed(2)});
  float circle = 1.0 - smoothstep(${(sunWindow.radius - 0.5).toFixed(2)}, ${sunWindow.radius.toFixed(2)}, length(at));
  float slot = ${slot ? '(1.0 - smoothstep(1.2, 1.5, abs(at.y))) * step(0.0, at.x)' : '0.0'};
  float bars = 0.35 + 0.9 * shaftNoise(vec3(at * vec2(0.9, 1.5), 3.0));
  return max(circle, slot) * bars * exp(-run * 0.012);
}

void main() {
  vec3 ray = normalize(vWorld - cameraPosition);
  vec3 a = (LO - cameraPosition) / ray;
  vec3 b = (HI - cameraPosition) / ray;
  vec3 lo = min(a, b);
  vec3 hi = max(a, b);
  float start = max(max(lo.x, max(lo.y, lo.z)), 0.0);
  float end = min(hi.x, min(hi.y, hi.z));
  if (end <= start) discard;
  float size = (end - start) / ${STEPS.toFixed(1)};
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float sum = 0.0;
  for (int i = 0; i < ${STEPS}; i++) {
    vec3 p = cameraPosition + ray * (start + (float(i) + jitter) * size);
    sum += lit(p) * (0.55 + 0.9 * shaftNoise(p * 0.45 + vec3(uTime * 0.05, -uTime * 0.02, uTime * 0.03)));
  }
  float towards = dot(ray, SUN) * 0.5 + 0.5;
  float haze = sum * size * (0.0035 + 0.012 * pow(towards, 6.0));
  gl_FragColor = vec4(vec3(1.0, 0.4, 0.09) * haze, 1.0);
}
`;

const createShaftMaterial = (room: RoomLight) =>
  new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: fragmentOf(room),
    uniforms: { uTime: TIME },
    side: BackSide,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });

function RoomShafts({ room }: { room: RoomLight }) {
  const mesh = useRef<Mesh>(null);
  const material = useMemo(() => createShaftMaterial(room), [room]);
  const box = useMemo(() => new Box3(new Vector3(...room.from), new Vector3(...room.to)), [room]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ camera }) => {
    if (mesh.current) (mesh.current.material as ShaderMaterial).depthTest = !box.containsPoint(camera.position);
  });
  return (
    <mesh ref={mesh} position={box.getCenter(new Vector3())} material={material} renderOrder={5}>
      <boxGeometry args={box.getSize(new Vector3()).toArray()} />
    </mesh>
  );
}

export default function LightShafts() {
  return ROOM_LIGHTS.map((room, i) => <RoomShafts key={i} room={room} />);
}
