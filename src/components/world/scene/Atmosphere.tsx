import { useFrame } from '@react-three/fiber';
import { Mesh } from 'three';
import { MapVersions } from '../map';
import { LOW_END } from '../quality';
import { TIME } from '../render/shading';
import SkyDome from './SkyDome';
import SunLight from './SunLight';
import Clouds from './Clouds';
import Particles from './Particles';
import LighthouseBeam from './LighthouseBeam';

const GLOWSTONE_LIGHTS: [number, number, number][] = [
  [0.5, 6.4, 0.5],
  [-20.5, 7.6, 0.5],
  [-25.2, 6.4, 0.5],
  [-20.5, 6.2, 8.5],
  [-20.5, 6.2, -7.5],
  [0.5, 6.2, 19.5],
  [-5.5, 6.4, 19.5],
  [7.5, 6.4, 19.5],
  [17.5, 3.6, -7.5],
];

export default function Atmosphere({ versions, onSun }: { versions: MapVersions; onSun: (m: Mesh | null) => void }) {
  useFrame((_, delta) => {
    TIME.value += Math.min(delta, 0.1);
  });

  return (
    <>
      <SkyDome onSun={onSun} />
      <fog attach="fog" args={['#8c6278', 120, 880]} />
      <hemisphereLight args={['#8a90b4', '#6a5a4c', 2.2]} />
      <ambientLight color="#8a8ea8" intensity={0.42} />
      <SunLight versions={versions} />
      {GLOWSTONE_LIGHTS.map((p, i) => (
        <pointLight key={i} position={p} color="#ffb366" intensity={5} distance={11} decay={1.8} />
      ))}
      <Clouds />
      {!LOW_END && <Particles />}
      {!LOW_END && <LighthouseBeam />}
    </>
  );
}
