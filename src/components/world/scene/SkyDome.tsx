'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, Color, Mesh, Quaternion, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { TIME } from '../render/shading';
import { SKY_GLSL, SUN_DIR, SUN_DISTANCE, SUN_HALF_ANGLE, v3 } from './sky';

const SUN_SIZE = 2 * Math.tan(SUN_HALF_ANGLE) * SUN_DISTANCE;
const SUN_QUATERNION = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), SUN_DIR.clone().negate());
const SUN_CORE = new Color().setRGB(3.4, 0.36, 0.04);

const MOON_BEARING = Math.atan2(SUN_DIR.z, SUN_DIR.x) + Math.PI + 0.35;
const MOON_ELEVATION = (26 * Math.PI) / 180;
const MOON = new Vector3(
  Math.cos(MOON_ELEVATION) * Math.cos(MOON_BEARING),
  Math.sin(MOON_ELEVATION),
  Math.cos(MOON_ELEVATION) * Math.sin(MOON_BEARING)
);
const MOON_X = new Vector3().crossVectors(new Vector3(0, 1, 0), MOON).normalize();
const MOON_Y = new Vector3().crossVectors(MOON, MOON_X);

const DOME_VERTEX = `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}
`;

const DOME_FRAGMENT = `
uniform float uTime;
varying vec3 vDir;
${SKY_GLSL}
const vec3 MOON = ${v3(MOON)};
const vec3 MOON_X = ${v3(MOON_X)};
const vec3 MOON_Y = ${v3(MOON_Y)};
const float STAR_CELLS = 150.0;

float starHash(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}

void main() {
  vec3 d = normalize(vDir);
  vec3 col = skyColor(d);
  float px = max(length(dFdx(d)), length(dFdy(d)));
  vec3 a = abs(d);
  vec2 uv;
  float face;
  if (a.x > a.y && a.x > a.z) {
    uv = d.yz / a.x;
    face = sign(d.x);
  } else if (a.y > a.z) {
    uv = d.xz / a.y;
    face = 2.0 * sign(d.y);
  } else {
    uv = d.xy / a.z;
    face = 3.0 * sign(d.z);
  }
  vec2 g = atan(uv) * (2.0 / 3.14159265) * STAR_CELLS;
  vec2 gx = dFdx(g);
  vec2 gy = dFdy(g);
  vec2 cell = floor(g);
  vec3 id = vec3(cell, face);
  float h = starHash(id);
  if (h < 0.022) {
    float h1 = starHash(id + 17.3);
    float h2 = starHash(id + 41.7);
    float k = pow(1.0 - h / 0.022, 4.0);
    vec2 o = g - cell - 0.5 - (vec2(h1, h2) - 0.5) * 0.3;
    vec2 sc = gl_FragCoord.xy - vec2(o.x * gy.y - o.y * gy.x, gx.x * o.y - gx.y * o.x) / (gx.x * gy.y - gx.y * gy.x);
    float size = k > 0.5 ? 3.0 : 2.0;
    vec2 q = abs(gl_FragCoord.xy - (size > 2.5 ? floor(sc) + 0.5 : floor(sc + 0.5)));
    float cov = step(max(q.x, q.y), size * 0.5 - 0.1);
    float sky = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float vis = smoothstep(0.03, 0.4, d.y) * (1.0 - smoothstep(0.2, 0.85, dot(d, SKY_SUN))) * (1.0 - smoothstep(0.08, 0.26, sky));
    float b = (0.25 + 1.1 * k) * (0.8 + 0.2 * sin(uTime * (1.2 + 2.5 * h2) + h1 * 60.0));
    vec3 tint = h2 < 0.2 ? vec3(1.0, 0.82, 0.66) : h2 > 0.85 ? vec3(0.72, 0.84, 1.0) : vec3(1.0);
    col += tint * (b * vis * cov);
  }
  float mm = dot(d, MOON);
  if (mm > 0.0) {
    vec2 mp = vec2(dot(d, MOON_X), dot(d, MOON_Y)) / mm / 0.034;
    vec2 mc = clamp((1.0 - abs(mp)) / (px / 0.034) + 0.5, 0.0, 1.0);
    vec2 tile = floor(clamp(mp, -0.999, 0.999) * 4.0 + 4.0);
    float shade = 0.82 + 0.18 * starHash(vec3(tile, 9.0)) - (starHash(vec3(tile, 3.0)) > 0.8 ? 0.22 : 0.0);
    col = mix(col, ${v3([1.15, 1.18, 1.3])} * shade, mc.x * mc.y);
    col += ${v3([0.09, 0.09, 0.16])} * pow(mm, 400.0);
  }
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  gl_FragColor = vec4(col * (1.0 + n * 0.035), 1.0);
}
`;

export default function SkyDome({ onSun }: { onSun: (m: Mesh | null) => void }) {
  const sunRef = useRef<Mesh>(null);
  const dome = useMemo(() => {
    const geometry = new SphereGeometry(1, 48, 24);
    const material = new ShaderMaterial({
      vertexShader: DOME_VERTEX,
      fragmentShader: DOME_FRAGMENT,
      uniforms: { uTime: TIME },
      side: BackSide,
      depthWrite: false,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -1000;
    return mesh;
  }, []);

  useEffect(
    () => () => {
      dome.geometry.dispose();
      (dome.material as ShaderMaterial).dispose();
    },
    [dome]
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
      <mesh ref={sunRef} quaternion={SUN_QUATERNION} frustumCulled={false}>
        <planeGeometry args={[SUN_SIZE, SUN_SIZE]} />
        <meshBasicMaterial color={SUN_CORE} transparent depthWrite={false} fog={false} />
      </mesh>
    </>
  );
}
