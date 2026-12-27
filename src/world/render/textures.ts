import { useLoader } from '@react-three/fiber';
import {
  Color,
  DataArrayTexture,
  DataTexture,
  FloatType,
  ImageBitmapLoader,
  Loader,
  NearestMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
} from 'three';
import { LOW_END } from '../quality';
import { LAYER_SIZE, layerOf, LAYERS, LAYERS_URL } from './layers';
import { SURFACES } from './surfaces';

class LayerLoader extends Loader<DataArrayTexture> {
  load(url: string, onLoad: (texture: DataArrayTexture) => void, onProgress?: (event: ProgressEvent) => void, onError?: (error: unknown) => void) {
    new ImageBitmapLoader(this.manager).load(
      url,
      (bitmap) => {
        const texture = new DataArrayTexture();
        texture.image = { data: bitmap, width: LAYER_SIZE, height: LAYER_SIZE, depth: LAYERS.length } as unknown as DataArrayTexture['image'];
        texture.minFilter = NearestMipmapLinearFilter;
        texture.anisotropy = LOW_END ? 4 : 16;
        texture.wrapS = RepeatWrapping;
        texture.wrapT = RepeatWrapping;
        texture.colorSpace = SRGBColorSpace;
        texture.generateMipmaps = true;
        texture.needsUpdate = true;
        onLoad(texture);
      },
      onProgress,
      onError
    );
  }
}

export const useLayers = (): DataArrayTexture => useLoader(LayerLoader, LAYERS_URL);

const SURFACE_ROWS = 3;

function surfaceParams(): Float32Array {
  const tints = SURFACES.flatMap((s) => [...new Color(s.tint ?? '#ffffff').toArray(), layerOf(s.path)]);
  const grades = SURFACES.flatMap(({ grade: [saturation, hex, gain] }) => {
    const c = new Color(hex);
    return [...c.multiplyScalar(gain / (c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722)).toArray(), saturation];
  });
  const glows = SURFACES.flatMap(({ glow, sway }) => [...(glow ? new Color(glow[0]).multiplyScalar(glow[1]).toArray() : [0, 0, 0]), sway ?? 0]);
  return Float32Array.from([...tints, ...grades, ...glows]);
}

export const SURFACE_TABLE = new DataTexture(surfaceParams(), SURFACES.length, SURFACE_ROWS, RGBAFormat, FloatType);
SURFACE_TABLE.needsUpdate = true;
