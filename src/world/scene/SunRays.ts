import { createEffectComponent } from '@react-three/postprocessing';
import { GodRaysEffect } from 'postprocessing';
import { type Camera, Frustum, Matrix4, Sphere } from 'three';
import { SUN_DIR, SUN_DISTANCE, SUN_HALF_ANGLE } from './sky';

const view = new Matrix4();
const frustum = new Frustum();
const sun = new Sphere(undefined, Math.tan(SUN_HALF_ANGLE) * SUN_DISTANCE * 1.5);

function sunInView(camera: Camera): boolean {
  sun.center.setFromMatrixPosition(camera.matrixWorld).addScaledVector(SUN_DIR, SUN_DISTANCE);
  return frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsSphere(sun);
}

class SunRaysEffect extends GodRaysEffect {
  private compiled = false;

  override update(...args: Parameters<GodRaysEffect['update']>) {
    const seen = sunInView((this as unknown as { camera: Camera }).camera);
    this.blendMode.opacity.value = Number(seen);
    if (seen || !this.compiled) super.update(...args);
    this.compiled = true;
  }
}

export const SunRays = createEffectComponent(SunRaysEffect);
