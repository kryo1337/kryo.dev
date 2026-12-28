import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { AlwaysDepth, Group, LessEqualDepth, MathUtils, Mesh, ShaderMaterial, SRGBColorSpace, TextureLoader } from 'three';
import type { Project } from '@/projects';
import type { MachineSpot } from '../map';
import { beamGeometry, createBeamMaterial, createPanelMaterial, infoTexture, PANEL, PANEL_HEIGHT, TABLE_TOP } from './hologram';
import { usePixelFont } from './pixelFont';
import { type Box, unfoldingOf } from './reading';
import { screenImage } from './screens';

const TURN_SPEED = 5;
const GLOW_SPEED = 7;
const PAD = 0.12;
const FOLDED: Box = { x: 0, y: PANEL.lift + PANEL_HEIGHT / 2, width: PANEL.width, height: PANEL_HEIGHT };
const FOLDED_SHOT: Box = { x: 0, y: PANEL.info / 2, width: PANEL.width - PAD, height: PANEL.shot - PAD };
const FRAME_PX = [3, 6, 40];

const between = (a: Box, b: Box, k: number): Box => ({
  x: MathUtils.lerp(a.x, b.x, k),
  y: MathUtils.lerp(a.y, b.y, k),
  width: MathUtils.lerp(a.width, b.width, k),
  height: MathUtils.lerp(a.height, b.height, k),
});

function fitted({ x, y, width, height }: Box, aspect: number): Box {
  const wide = Math.min(width, height * aspect);
  return { x, y, width: wide, height: wide / aspect };
}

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
    return { info, panel: createPanelMaterial(shot, info), aspect: width / height, beam: createBeamMaterial(), cone: beamGeometry() };
  }, [shot, project, family]);

  useEffect(() => {
    if (!parts) return;
    return () => [parts.info, parts.panel, parts.beam, parts.cone].forEach((part) => part.dispose());
  }, [parts]);

  useFrame(({ camera }, delta) => {
    const turning = group.current;
    if (!turning || !parts || !panel.current || !beam.current) return;
    const unfolding = unfoldingOf(machine);
    const k = unfolding?.progress ?? 0;
    const wanted = unfolding?.yaw ?? Math.atan2(camera.position.x - turning.position.x, camera.position.z - turning.position.z);
    const away = Math.atan2(Math.sin(wanted - turning.rotation.y), Math.cos(wanted - turning.rotation.y));
    turning.rotation.y += away * Math.max(k, 1 - Math.exp(-delta * TURN_SPEED));

    const { uNear, uSize, uShotBox, uFrame, uShown, uFolded, uSlip } = (panel.current.material as ShaderMaterial).uniforms;
    uNear.value += (Number(highlighted) - uNear.value) * (1 - Math.exp(-delta * GLOW_SPEED));
    const wide = MathUtils.smootherstep(k, 0, 0.8);
    const tall = MathUtils.smootherstep(k, 0.2, 1);
    const box = { ...FOLDED };
    let picture = fitted(FOLDED_SHOT, parts.aspect);
    const frame = [MathUtils.lerp(0.014, 0.024, uNear.value), 0.034, MathUtils.lerp(0.18, 0.34, uNear.value)];
    if (unfolding) {
      const open = { ...unfolding.panel, y: FOLDED.y + unfolding.panel.y };
      box.x = MathUtils.lerp(FOLDED.x, open.x, wide);
      box.width = MathUtils.lerp(FOLDED.width, open.width, wide);
      box.y = MathUtils.lerp(FOLDED.y, open.y, tall);
      box.height = MathUtils.lerp(FOLDED.height, open.height, tall);
      picture = between(picture, fitted(unfolding.shot, parts.aspect), wide);
      FRAME_PX.forEach((px, i) => (frame[i] = MathUtils.lerp(frame[i], px * unfolding.unit, wide)));
    }
    panel.current.position.set(box.x, box.y, 0);
    panel.current.scale.set(box.width, box.height, 1);
    (panel.current.material as ShaderMaterial).depthFunc = unfolding ? AlwaysDepth : LessEqualDepth;
    uSize.value.set(box.width, box.height);
    uShotBox.value.set(picture.x, picture.y, picture.width, picture.height);
    uFrame.value.fromArray(frame);
    uShown.value = Number(!unfolding?.covered);
    uFolded.value = 1 - MathUtils.smoothstep(k, 0, 0.3);
    uSlip.value = Math.sin(Math.PI * k) ** 2;

    (beam.current.material as ShaderMaterial).uniforms.uNear.value = uNear.value + uSlip.value;
    beam.current.scale.set(box.width / PANEL.width, (box.y - box.height / 2) / PANEL.lift, 1);
  });

  return (
    <group ref={group} position={[machine.x + 0.5, machine.y + TABLE_TOP, machine.z + 0.5]} rotation={[0, machine.rotationY, 0]}>
      {parts && (
        <>
          <mesh ref={beam} geometry={parts.cone} material={parts.beam} renderOrder={6} />
          <mesh ref={panel} material={parts.panel} renderOrder={7}>
            <planeGeometry args={[1, 1]} />
          </mesh>
        </>
      )}
    </group>
  );
}
