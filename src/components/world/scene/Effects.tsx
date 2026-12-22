import { memo } from 'react';
import {
  EffectComposer,
  Bloom,
  BrightnessContrast,
  GodRays,
  HueSaturation,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { Mesh } from 'three';
import { LOW_END } from '../quality';

const ADD = 0;
const ACES_FILMIC = 6;

const Effects = memo(function Effects({ sun }: { sun: Mesh }) {
  if (LOW_END) {
    return (
      <EffectComposer multisampling={0}>
        <Bloom mipmapBlur luminanceThreshold={2} luminanceSmoothing={0.5} intensity={0.4} radius={0.62} />
        <ToneMapping mode={ACES_FILMIC} />
        <Vignette offset={0.3} darkness={0.45} />
      </EffectComposer>
    );
  }
  return (
    <EffectComposer multisampling={4} autoClear={false}>
      <GodRays
        sun={sun}
        blendFunction={ADD}
        samples={48}
        density={0.95}
        decay={0.92}
        weight={0.22}
        exposure={0.09}
        clampMax={1}
        blur
      />
      <Bloom mipmapBlur luminanceThreshold={2} luminanceSmoothing={0.5} intensity={0.4} radius={0.62} />
      <ToneMapping mode={ACES_FILMIC} />
      <HueSaturation saturation={0.12} />
      <BrightnessContrast contrast={0.04} />
      <Vignette offset={0.3} darkness={0.45} />
    </EffectComposer>
  );
});

export default Effects;
