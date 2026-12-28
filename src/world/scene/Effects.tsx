import { ComponentRef, memo } from 'react';
import {
  EffectComposer,
  Bloom,
  BrightnessContrast,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { useThree } from '@react-three/fiber';
import { type Camera, Mesh, Vector2, WebGLRenderer } from 'three';
import { LOW_END } from '../quality';
import { LightShafts } from './LightShafts';
import { drawOpening } from './opening';
import { SunRays } from './SunRays';

const ADD = 0;
const ACES_FILMIC = 6;
const RAYS = { samples: 48, density: 0.95, decay: 0.92, weight: 0.22, exposure: 0.09, clampMax: 1 };

export type Composer = ComponentRef<typeof EffectComposer>;

const size = new Vector2();

function fitComposer(gl: WebGLRenderer, composer: Composer) {
  const { width, height } = composer.inputBuffer;
  gl.getDrawingBufferSize(size);
  if (size.x === width && size.y === height) return;
  gl.getSize(size);
  composer.setSize(size.x, size.y);
}

export function drawFrame(gl: WebGLRenderer, composer: Composer, camera: Camera, delta: number) {
  fitComposer(gl, composer);
  const { autoClear } = gl;
  gl.autoClear = LOW_END;
  composer.render(delta);
  gl.autoClear = autoClear;
  drawOpening(gl, composer, camera);
}

const Effects = memo(function Effects({ sun, onComposer }: { sun: Mesh; onComposer: (composer: Composer | null) => void }) {
  const camera = useThree((state) => state.camera);
  if (LOW_END) {
    return (
      <EffectComposer ref={onComposer} enabled={false} multisampling={0}>
        <LightShafts />
        <Bloom mipmapBlur luminanceThreshold={2} luminanceSmoothing={0.5} intensity={0.4} radius={0.62} />
        <ToneMapping mode={ACES_FILMIC} />
        <Vignette offset={0.3} darkness={0.45} />
      </EffectComposer>
    );
  }
  return (
    <EffectComposer ref={onComposer} enabled={false} autoClear={false} multisampling={4}>
      <LightShafts />
      <SunRays args={[camera, sun, RAYS]} blendFunction={ADD} />
      <Bloom mipmapBlur luminanceThreshold={2} luminanceSmoothing={0.5} intensity={0.4} radius={0.62} />
      <ToneMapping mode={ACES_FILMIC} />
      <BrightnessContrast contrast={0.04} />
      <Vignette offset={0.3} darkness={0.45} />
    </EffectComposer>
  );
});

export default Effects;
