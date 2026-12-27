import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { Group, Mesh, ShaderMaterial, SRGBColorSpace, TextureLoader } from 'three';
import type { Project } from '@/projects';
import type { MachineSpot } from '../map';
import { beamGeometry, createBeamMaterial, createPanelMaterial, infoTexture, PANEL, PANEL_HEIGHT } from './hologram';
import { usePixelFont } from './pixelFont';
import { screenImage } from './screens';

const TABLE_TOP = 0.96;
const TURN_SPEED = 5;
const GLOW_SPEED = 7;

class ScreenLoader extends TextureLoader {
  load(...args: Parameters<TextureLoader['load']>) {
    const map = super.load(...args);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  }
}

export const preloadScreen = (project: Project) => useLoader.preload(ScreenLoader, screenImage(project.image));

export default function HologramTable({ machine, project, highlighted }: { machine: MachineSpot; project: Project; highlighted: boolean }) {
  const shot = useLoader(ScreenLoader, screenImage(project.image));
  const family = usePixelFont();
  const group = useRef<Group>(null);
  const panel = useRef<Mesh>(null);
  const beam = useRef<Mesh>(null);

  const parts = useMemo(() => {
    if (!family) return null;
    const { width, height } = shot.image as { width: number; height: number };
    const info = infoTexture(project, family);
    return { info, panel: createPanelMaterial(shot, info, width / height), beam: createBeamMaterial(), cone: beamGeometry() };
  }, [shot, project, family]);

  useEffect(() => () => Object.values(parts ?? {}).forEach((part) => part.dispose()), [parts]);

  useFrame(({ camera }, delta) => {
    const turning = group.current;
    if (!turning || !panel.current || !beam.current) return;
    const wanted = Math.atan2(camera.position.x - turning.position.x, camera.position.z - turning.position.z);
    const away = Math.atan2(Math.sin(wanted - turning.rotation.y), Math.cos(wanted - turning.rotation.y));
    turning.rotation.y += away * (1 - Math.exp(-delta * TURN_SPEED));
    for (const { material } of [panel.current, beam.current]) {
      const glow = (material as ShaderMaterial).uniforms.uNear;
      glow.value += (Number(highlighted) - glow.value) * (1 - Math.exp(-delta * GLOW_SPEED));
    }
  });

  return (
    <group ref={group} position={[machine.x + 0.5, machine.y + TABLE_TOP, machine.z + 0.5]} rotation={[0, machine.rotationY, 0]}>
      {parts && (
        <>
          <mesh ref={beam} geometry={parts.cone} material={parts.beam} renderOrder={6} />
          <mesh ref={panel} position={[0, PANEL.lift + PANEL_HEIGHT / 2, 0]} material={parts.panel} renderOrder={7}>
            <planeGeometry args={[PANEL.width, PANEL_HEIGHT]} />
          </mesh>
        </>
      )}
    </group>
  );
}
