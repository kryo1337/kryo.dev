import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Mesh, Vector3 } from 'three';
import { layerPositions, MapVersions, TRACKED, WORLD } from '../map';
import { lightNearest } from '../render/lamps';
import { OPENNESS, TIME } from '../render/shading';
import Backdrop from './Backdrop';
import LightShafts from './LightShafts';
import { skyShare } from './openness';
import SkyDome from './SkyDome';
import SunLight from './SunLight';

const ADAPT = 1.8;
const MOVED = 0.5;

function useSurroundings(version: number) {
  const seen = useRef({ at: new Vector3(Infinity, 0, 0), version: -1, share: -1 });
  useFrame(({ camera }, delta) => {
    if (!WORLD.generated) return;
    const last = seen.current;
    const first = last.share < 0;
    if (last.version !== version || last.at.distanceTo(camera.position) > MOVED) {
      const { x, y, z } = last.at.copy(camera.position);
      last.version = version;
      last.share = skyShare(camera.position);
      lightNearest(TRACKED.flatMap((id) => layerPositions(id, version)), x, y, z);
    }
    OPENNESS.value = first ? last.share : OPENNESS.value + (last.share - OPENNESS.value) * (1 - Math.exp(-delta * ADAPT));
  });
}

export default function Atmosphere({ versions, onSun }: { versions: MapVersions; onSun: (m: Mesh | null) => void }) {
  useFrame((_, delta) => {
    TIME.value += Math.min(delta, 0.1);
  });
  useSurroundings(versions.edits);

  return (
    <>
      <SkyDome onSun={onSun} />
      <fog attach="fog" args={['#8c4a1c', 120, 880]} />
      <hemisphereLight args={['#ffb68c', '#8a4426', 0.72]} />
      <SunLight versions={versions} />
      <Backdrop />
      <LightShafts />
    </>
  );
}
