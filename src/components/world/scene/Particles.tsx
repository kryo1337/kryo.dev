'use client';

import { use, useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, NormalBlending, Points, ShaderMaterial } from 'three';
import { BlockId, blockAt, blocksNear, CODES, hash2, LIQUID_KIND, voxelCoords, WORLD } from '../map';
import { FOUNTAIN_FALLS } from '../fountain';
import { TIME } from '../render/shading';
import { loadWorld } from '../load';
import { SKY_GLSL } from './sky';

const MOTES = 260;
const SPRAY = 260;
const VIEWPORT = { value: 900 };

const VERTEX = `
uniform float uTime;
uniform float uViewport;
attribute vec3 aBase;
attribute vec2 aSeed;
attribute float aKind;
varying vec4 vColor;
${SKY_GLSL}

void main() {
  float t = uTime;
  float s = aSeed.x;
  float r = aSeed.y;
  vec3 p = aBase;
  vec4 color = vec4(0.0);
  float size = 0.05;
  float cap = 0.006;
  if (aKind < 0.5) {
    vec3 box = vec3(34.0, 12.0, 34.0);
    vec3 drift = vec3(0.22 + 0.1 * r, 0.04 * sin(t * 0.3 + s * 40.0), 0.11 + 0.08 * s) * t;
    vec3 wiggle = vec3(sin(t * 0.7 + s * 31.0), sin(t * 0.9 + r * 17.0), cos(t * 0.6 + s * 23.0)) * 0.35;
    p = cameraPosition + mod(aBase + drift + wiggle - cameraPosition + box * 0.5, box) - box * 0.5;
    vec3 toP = p - cameraPosition;
    float dist = length(toP);
    float scatter = pow(max(dot(toP / max(dist, 1e-3), SKY_SUN), 0.0), 5.0);
    float fade = smoothstep(3.0, 6.5, dist) * (1.0 - smoothstep(11.0, 17.0, dist));
    color = vec4(vec3(1.0, 0.6, 0.36) * (0.06 + 0.9 * scatter), fade);
    size = 0.022 + 0.016 * r;
  } else if (aKind < 1.5) {
    p += vec3(sin(t * 0.37 + s * 6.0) * 1.1, sin(t * 0.53 + r * 9.0) * 0.45, cos(t * 0.41 + r * 5.0) * 1.1);
    float blink = pow(0.5 + 0.5 * sin(t * (1.1 + r) + s * 40.0), 5.0);
    color = vec4(vec3(1.3, 1.6, 0.45) * (0.5 + 3.0 * blink), 0.3 + 0.7 * blink);
    size = 0.07;
  } else if (aKind < 2.5) {
    float phase = fract(t * (0.9 + 0.5 * r) + s * 7.0);
    float tau = phase * 0.75;
    float a = s * 6.2832;
    vec3 dir = vec3(cos(a), 0.0, sin(a));
    vec3 v = dir * (0.3 + 0.5 * r) + vec3(0.0, 1.1 + 0.9 * s, 0.0);
    p = aBase + dir * (0.35 + 0.3 * r) + v * tau + vec3(0.0, -4.9 * tau * tau, 0.0);
    color = vec4(vec3(0.85, 0.95, 1.05) * 0.9, 0.75 * (1.0 - phase));
    size = 0.035;
  } else if (aKind > 3.5 && aKind < 4.5) {
    float phase = fract(t * (0.09 + 0.08 * r) + s * 11.0);
    p += vec3(sin(t * 0.7 + s * 30.0) * 0.8, 7.0 + r * 4.0, cos(t * 0.6 + r * 20.0) * 0.8) * phase;
    float flicker = 0.65 + 0.35 * sin(t * (6.0 + 5.0 * r) + s * 50.0);
    color = vec4(vec3(2.6, 0.75, 0.16) * flicker * (1.0 - phase), smoothstep(0.0, 0.06, phase));
    size = 0.045 + 0.04 * r;
  } else {
    float fall = 6.0;
    float phase = fract(t * (0.07 + 0.04 * r) + s * 13.0);
    p += vec3(sin(t * 1.3 + s * 20.0) * 0.45 + phase * 1.6, -phase * fall, cos(t * 1.1 + r * 20.0) * 0.45 + phase * 0.8);
    vec3 tint = aKind > 4.5 ? vec3(0.55, 0.22, 0.34) : r < 0.25 ? vec3(0.85, 0.36, 0.08) : vec3(0.22, 0.42, 0.1);
    color = vec4(tint, smoothstep(0.0, 0.08, phase) * (1.0 - smoothstep(0.75, 1.0, phase)));
    size = aKind > 4.5 ? 0.16 : 0.1;
    cap = aKind > 4.5 ? 0.012 : cap;
  }
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vColor = color;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(size * uViewport * projectionMatrix[1][1] * 0.5 / max(-mv.z, 0.1), uViewport * cap);
}
`;

const FRAGMENT_GLOW = `
varying vec4 vColor;
void main() {
  if (vColor.a <= 0.003) discard;
  gl_FragColor = vec4(vColor.rgb * vColor.a, 1.0);
}
`;

const FRAGMENT_LEAF = `
varying vec4 vColor;
void main() {
  if (vColor.a < 0.5) discard;
  gl_FragColor = vec4(vColor.rgb, 1.0);
}
`;

interface Particle {
  base: [number, number, number];
  kind: number;
}

function collect(): { glow: Particle[]; leaves: Particle[] } {
  const glow: Particle[] = [];
  const leaves: Particle[] = [];
  for (let i = 0; i < MOTES; i++) {
    glow.push({ base: [hash2(i, 1) * 34, hash2(i, 2) * 12, hash2(i, 3) * 34], kind: 0 });
  }
  for (let i = 0; i < SPRAY; i++) {
    const [x, z] = FOUNTAIN_FALLS[i % FOUNTAIN_FALLS.length];
    glow.push({ base: [x + 0.5, 1.9, z + 0.5], kind: 2 });
  }
  const blocks = (id: BlockId) => blocksNear(id, 40);
  for (const [x, , z] of blocks('water')) {
    if (Math.abs(x) > 4 && hash2(x * 5, z * 7) < 0.35) glow.push({ base: [x + 0.5, 1.3, z + 0.5], kind: 1 });
  }
  const canopy = [...blocks('leaves'), ...blocks('leavesOrange')].filter(
    ([x, y, z]) => y >= 4 && blockAt(x, y - 1, z) === undefined
  );
  for (const [x, y, z] of canopy) {
    const h = hash2(x * 13 + y, z * 17);
    if (h < 0.06) glow.push({ base: [x + 0.5, 1.4 + hash2(x, z) * 1.5, z + 0.5], kind: 1 });
    if (h > 0.9) leaves.push({ base: [x + 0.5, y, z + 0.5], kind: 3 });
  }
  const codes = WORLD.voxels.codes;
  const lava = LIQUID_KIND[CODES.lava];
  for (let i = 0; i < codes.length; i++) {
    if (codes[i] === CODES.leavesPink && !codes[i - 1]) {
      const [x, y, z] = voxelCoords(i);
      if (hash2(x * 13 + y, z * 17) > 0.75) leaves.push({ base: [x + 0.5, y, z + 0.5], kind: 5 });
    }
    if (LIQUID_KIND[codes[i]] !== lava || codes[i + 1]) continue;
    const [x, y, z] = voxelCoords(i);
    if (hash2(x * 7 + y, z * 3) < 0.35) glow.push({ base: [x + 0.5, y + 0.8, z + 0.5], kind: 4 });
  }
  return { glow, leaves };
}

function buildPoints(particles: Particle[], fragmentShader: string, additive: boolean): Points {
  const base = new Float32Array(particles.length * 3);
  const seed = new Float32Array(particles.length * 2);
  const kind = new Float32Array(particles.length);
  particles.forEach((p, i) => {
    base.set(p.base, i * 3);
    seed[i * 2] = hash2(i * 3 + 1, p.kind * 7 + 2);
    seed[i * 2 + 1] = hash2(i * 5 + 3, p.kind * 11 + 5);
    kind[i] = p.kind;
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(base, 3));
  geometry.setAttribute('aBase', new BufferAttribute(base, 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seed, 2));
  geometry.setAttribute('aKind', new BufferAttribute(kind, 1));
  const material = new ShaderMaterial({
    uniforms: { uTime: TIME, uViewport: VIEWPORT },
    vertexShader: VERTEX,
    fragmentShader,
    transparent: additive,
    depthWrite: !additive,
    blending: additive ? AdditiveBlending : NormalBlending,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

export default function Particles() {
  use(loadWorld());
  const points = useMemo(() => {
    const { glow, leaves } = collect();
    return [buildPoints(glow, FRAGMENT_GLOW, true), buildPoints(leaves, FRAGMENT_LEAF, false)];
  }, []);

  useEffect(
    () => () => {
      for (const p of points) {
        p.geometry.dispose();
        (p.material as ShaderMaterial).dispose();
      }
    },
    [points]
  );

  useFrame(({ gl }) => {
    VIEWPORT.value = gl.domElement.height;
  });

  return (
    <group>
      {points.map((p, i) => (
        <primitive key={i} object={p} />
      ))}
    </group>
  );
}
