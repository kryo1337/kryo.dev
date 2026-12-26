import { useFrame } from '@react-three/fiber';
import { Mesh } from 'three';
import { MapVersions } from '../map';
import { LOW_END } from '../quality';
import { TIME } from '../render/shading';
import SkyDome from './SkyDome';
import SunLight from './SunLight';
import Clouds from './Clouds';
import LighthouseBeam from './LighthouseBeam';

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
      <Clouds />
      {!LOW_END && <LighthouseBeam />}
    </>
  );
}
