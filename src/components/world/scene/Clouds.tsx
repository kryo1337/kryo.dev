'use client';

import { useEffect, useMemo } from 'react';
import { BoxGeometry, InstancedMesh, Matrix4, ShaderMaterial } from 'three';
import { hash2, valueNoise } from '../map';
import { disposeMeshes } from '../dispose';
import { LOW_END } from '../quality';
import { TIME } from '../render/shading';
import { SKY_GLSL } from './sky';

const CELL = LOW_END ? 16 : 12;
const SPAN = LOW_END ? 960 : 1600;
const HEIGHT = 108;

const CLOUD_VERTEX = `
uniform float uTime;
varying vec3 vCloudNormal;
varying vec3 vFogRay;
void main() {
  vec3 origin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  origin.x += uTime * 0.7;
  vec2 rel = mod(origin.xz - cameraPosition.xz + ${(SPAN / 2).toFixed(1)}, ${SPAN.toFixed(1)}) - ${(SPAN / 2).toFixed(1)};
  vec3 wp = vec3(cameraPosition.x + rel.x, origin.y, cameraPosition.z + rel.y) + position;
  vCloudNormal = normal;
  vFogRay = wp - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const CLOUD_FRAGMENT = `
varying vec3 vCloudNormal;
varying vec3 vFogRay;
${SKY_GLSL}
void main() {
  vec3 n = normalize(vCloudNormal);
  float t = clamp(dot(vFogRay.xz, SKY_SUN_H) / length(vFogRay) * 0.5 + 0.5, 0.0, 1.0);
  t *= t;
  vec3 col = n.y > 0.5 ? mix(vec3(0.16, 0.13, 0.3), vec3(0.75, 0.32, 0.3), t)
    : n.y < -0.5 ? mix(vec3(0.1, 0.08, 0.2), vec3(1.25, 0.34, 0.14), t)
    : mix(vec3(0.13, 0.1, 0.25), vec3(0.95, 0.3, 0.2), t);
  col += vec3(1.0, 0.3, 0.08) * max(dot(n, SKY_SUN), 0.0);
  float edge = smoothstep(${(SPAN * 0.36).toFixed(1)}, ${(SPAN * 0.5).toFixed(1)}, length(vFogRay.xz));
  gl_FragColor = vec4(applyFog(col, vFogRay, edge), 1.0);
}
`;

export default function Clouds() {
  const mesh = useMemo(() => {
    const spots: [number, number][] = [];
    for (let x = -SPAN / 2; x < SPAN / 2; x += CELL) {
      for (let z = -SPAN / 2; z < SPAN / 2; z += CELL) {
        if (valueNoise(x, z, 36) > 0.6) spots.push([x, z]);
      }
    }
    const geometry = new BoxGeometry(CELL, 3, CELL);
    const material = new ShaderMaterial({
      vertexShader: CLOUD_VERTEX,
      fragmentShader: CLOUD_FRAGMENT,
      uniforms: { uTime: TIME },
    });
    const instanced = new InstancedMesh(geometry, material, spots.length);
    const matrix = new Matrix4();
    spots.forEach(([x, z], i) => {
      matrix.setPosition(x, HEIGHT + Math.floor(hash2(x, z) * 3), z);
      instanced.setMatrixAt(i, matrix);
    });
    instanced.instanceMatrix.needsUpdate = true;
    instanced.frustumCulled = false;
    return instanced;
  }, []);

  useEffect(() => () => disposeMeshes([mesh]), [mesh]);

  return <primitive object={mesh} />;
}
