import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, CylinderGeometry, DoubleSide, Group, ShaderMaterial } from 'three';
import { TIME } from '../render/shading';

const LAMP: [number, number, number] = [135.5, 20.5, -68.5];
const LENGTH = 85;
const NEAR_RADIUS = 1.1;
const FAR_RADIUS = 7;
const TURN = (Math.PI * 2) / 16;

const VERTEX = `
varying float vAlong;
varying vec3 vNormalW;
varying vec3 vRay;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vAlong = position.x / ${LENGTH.toFixed(1)};
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vRay = world.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = `
varying float vAlong;
varying vec3 vNormalW;
varying vec3 vRay;
void main() {
  float facing = abs(dot(normalize(vNormalW), normalize(vRay)));
  float soft = facing * facing;
  float fade = pow(clamp(1.0 - vAlong, 0.0, 1.0), 1.7) * smoothstep(0.0, 0.03, vAlong);
  float close = smoothstep(2.0, 14.0, length(vRay));
  gl_FragColor = vec4(vec3(1.0, 0.76, 0.42) * (0.5 * soft * fade * close), 1.0);
}
`;

export default function LighthouseBeam() {
  const group = useRef<Group>(null);

  const geometry = useMemo(() => {
    const cone = new CylinderGeometry(FAR_RADIUS, NEAR_RADIUS, LENGTH, 32, 12, true);
    cone.rotateZ(-Math.PI / 2);
    cone.translate(LENGTH / 2, 0, 0);
    return cone;
  }, []);
  const material = useMemo(
    () => new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending }),
    []
  );

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material]
  );

  useFrame(() => {
    if (group.current) group.current.rotation.y = TIME.value * TURN;
  });

  return (
    <group ref={group} position={LAMP}>
      <mesh geometry={geometry} material={material} />
      <mesh geometry={geometry} material={material} rotation={[0, Math.PI, 0]} />
    </group>
  );
}
