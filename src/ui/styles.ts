import { CSSProperties } from 'react';

export function tiledBackground(texture: string, shade: number): CSSProperties {
  return {
    backgroundColor: '#141418',
    backgroundImage: `linear-gradient(rgba(10, 10, 14, ${shade}), rgba(10, 10, 14, ${shade})), url(/textures/${texture}.png)`,
    backgroundSize: 'auto, 256px 256px',
    imageRendering: 'pixelated',
  };
}

export const TOOLTIP =
  'bg-[#0c0c11]/90 border-2 border-[#3b3b4a] shadow-[0_0_0_2px_rgba(0,0,0,0.55)]';

export const PIXEL_SHADOW = '[text-shadow:2px_2px_0_#2a2a2a]';

export const TITLE =
  'font-minecraft text-mauve leading-none [text-shadow:4px_4px_0_#420812]';
