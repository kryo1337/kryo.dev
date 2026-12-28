import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three';
import { hash2 } from '../map';
import { LOOSE, TIME } from '../render/shading';
import { MOTE_BOX, moteBases } from './particles';
import { SKY_GLSL, v3 } from './sky';
import { drawnRatio } from './upscaling';

const VIEWPORT = { value: 900 };

const VERTEX = `
uniform float uTime;
uniform float uViewport;
uniform float uLoose;
attribute vec2 seed;
varying vec4 vColor;
${SKY_GLSL}

void main() {
  float t = uTime;
  vec3 box = ${v3(MOTE_BOX)};
  vec3 drift = vec3(-0.5 - 0.3 * seed.y, 0.04 * sin(t * 0.3 + seed.x * 40.0), 0.13 + 0.1 * seed.x) * t;
  vec3 wiggle = vec3(sin(t * 0.7 + seed.x * 31.0), sin(t * 0.9 + seed.y * 17.0), cos(t * 0.6 + seed.x * 23.0)) * 0.35;
  vec3 p = cameraPosition + mod(position + drift + wiggle - cameraPosition + box * 0.5, box) - box * 0.5;
  vec3 ray = p - cameraPosition;
  float dist = length(ray);
  float scatter = pow(max(dot(ray / max(dist, 1e-3), SKY_SUN), 0.0), 5.0);
  float fade = smoothstep(2.0, 5.0, dist) * (1.0 - smoothstep(11.0, 17.0, dist));
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = 0.02 + 0.016 * seed.y;
  float across = min(size * uViewport * projectionMatrix[1][1] * 0.5 / max(-mv.z, 0.1), uViewport * 0.006);
  gl_PointSize = max(across, 1.0);
  vColor = vec4(vec3(1.0, 0.5, 0.2) * (0.08 + 1.1 * scatter) * mix(1.0, min(1.0, across * across), uLoose), fade);
}
`;

const FRAGMENT = `
varying vec4 vColor;
void main() {
  if (vColor.a <= 0.003) discard;
  gl_FragColor = vec4(vColor.rgb * vColor.a, 1.0);
}
`;

export const createMoteMaterial = () =>
  new ShaderMaterial({
    uniforms: { uTime: TIME, uViewport: VIEWPORT, uLoose: LOOSE },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });

export default function Particles() {
  const points = useMemo(() => {
    const bases = moteBases();
    const seeds = Float32Array.from({ length: (bases.length / 3) * 2 }, (_, i) => hash2(i * 3 + 1, (i % 2) * 7 + 2));
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(bases, 3));
    geometry.setAttribute('seed', new BufferAttribute(seeds, 2));
    const motes = new Points(geometry, createMoteMaterial());
    motes.frustumCulled = false;
    return motes;
  }, []);

  useEffect(
    () => () => {
      points.geometry.dispose();
      (points.material as ShaderMaterial).dispose();
    },
    [points]
  );

  useFrame(({ gl }) => {
    VIEWPORT.value = gl.domElement.height / drawnRatio();
  });

  return <primitive object={points} />;
}
