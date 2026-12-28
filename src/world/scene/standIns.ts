import {
  BackSide,
  BufferGeometry,
  DataArrayTexture,
  DoubleSide,
  Group,
  InstancedMesh,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  Object3D,
  Points,
  Texture,
} from 'three';
import { createBeamMaterial, createPanelMaterial } from '../machines/hologram';
import { createPlantMaterial } from './Decorations';
import { createLanternMaterials } from './Lanterns';
import { LOW_END } from '../quality';
import { createBlockMaterials, createCutoutDepthMaterial, createCutoutMaterials, createSolidDepthMaterial } from '../render/materials';
import { createWaterMaterial } from '../render/water';
import { createMoteMaterial } from './Particles';

const GEOMETRY = new BufferGeometry();

const mesh = (material: Material) => new Mesh(GEOMETRY, material);
const instanced = (material: Material) => new InstancedMesh(GEOMETRY, material, 0);

function shadow(object: Mesh, depthMaterial = new MeshDepthMaterial()): Mesh {
  const { map, alphaTest, shadowSide } = object.material as MeshBasicMaterial;
  Object.assign(depthMaterial, { map, alphaTest, side: shadowSide ?? BackSide });
  object.material = depthMaterial;
  return object;
}

export interface StandIns {
  drawn: Object3D;
  shadows: Object3D;
  dispose(): void;
}

export function createStandIns(): StandIns {
  const layers = new DataArrayTexture();
  const [solid, ...blocks] = createBlockMaterials(layers);
  const [cutout, glass] = createCutoutMaterials(layers);
  const lanterns = createLanternMaterials(layers);
  const drawn = new Group().add(
    ...[solid, ...blocks, cutout, glass, createWaterMaterial(layers), createPanelMaterial(new Texture(), new Texture()), createBeamMaterial()].map(mesh),
    ...[createPlantMaterial(layers), lanterns.core, lanterns.frame].map(instanced),
    ...(LOW_END ? [] : [new Points(GEOMETRY, createMoteMaterial())])
  );
  const shadows = new Group().add(
    shadow(mesh(solid), createSolidDepthMaterial()),
    shadow(mesh(new MeshBasicMaterial({ shadowSide: DoubleSide })), createSolidDepthMaterial()),
    shadow(mesh(cutout), createCutoutDepthMaterial()),
    shadow(instanced(lanterns.frame))
  );
  return {
    drawn,
    shadows,
    dispose() {
      for (const object of [...drawn.children, ...shadows.children] as Mesh<BufferGeometry, Material>[]) {
        object.material.dispose();
      }
    },
  };
}
