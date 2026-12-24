'use client';

import { useEffect, useMemo } from 'react';
import { CanvasTexture, Color, NearestFilter, SRGBColorSpace } from 'three';
import { usePixelFont } from './pixelFont';

const SCALE = 24;
const PAD_X = 10;
const PAD_Y = 6;
export const TAG_MATERIAL = { color: new Color(1.8, 1.8, 1.8), transparent: true, depthWrite: false, toneMapped: false };

function makeTexture(text: string, family: string): { texture: CanvasTexture; aspect: number } {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const font = `${SCALE}px ${family}`;
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(text).width) + PAD_X * 2;
  const height = SCALE + PAD_Y * 2;
  canvas.width = width;
  canvas.height = height;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect(0, 0, width, height);
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#3a3a3a';
  ctx.fillText(text, PAD_X + 3, height / 2 + 5);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, PAD_X, height / 2 + 2);
  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.colorSpace = SRGBColorSpace;
  return { texture, aspect: width / height };
}

export default function NameTag({ text, position }: { text: string; position: [number, number, number] }) {
  const family = usePixelFont();
  const tag = useMemo(() => (family ? makeTexture(text, family) : null), [text, family]);

  useEffect(() => () => tag?.texture.dispose(), [tag]);

  if (!tag) return null;
  const h = 0.32;
  return (
    <sprite position={position} scale={[h * tag.aspect, h, 1]}>
      <spriteMaterial map={tag.texture} {...TAG_MATERIAL} />
    </sprite>
  );
}
