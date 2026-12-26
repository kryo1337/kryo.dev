import {
  BackSide,
  BufferGeometry,
  DataArrayTexture,
  Group,
  InstancedMesh,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  Object3D,
  Points,
  Sprite,
  SpriteMaterial,
  Texture,
} from 'three';
import { createControlsMaterial, createScreenMaterial, GLASS_MATERIAL } from '../machines/ArcadeMachine';
import { createPlantMaterial } from './Decorations';
import { createLanternMaterials } from './Lanterns';
import { TAG_MATERIAL } from '../machines/NameTag';
import { LOW_END } from '../quality';
import { createBlockMaterial, createBlockMaterials, createCutoutDepthMaterial, createCutoutMaterials, createSolidDepthMaterial } from '../render/materials';
import { createWaterMaterial } from '../render/water';
import { createParticleMaterials } from './Particles';

const GEOMETRY = new BufferGeometry();

const mesh = (material: Material) => new Mesh(GEOMETRY, material);
const instanced = (material: Material) => new InstancedMesh(GEOMETRY, material, 0);

function shadow(object: Mesh, depthMaterial = new MeshDepthMaterial()): Mesh {
  const { map, alphaTest } = object.material as MeshBasicMaterial;
  Object.assign(depthMaterial, { map, alphaTest, side: BackSide });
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
  const cabinet = createBlockMaterial(layers, 'cutout', true);
  const drawn = new Group().add(
    ...[solid, ...blocks, cutout, glass, createWaterMaterial(layers), GLASS_MATERIAL, createScreenMaterial(new Texture())].map(mesh),
    ...[createPlantMaterial(layers), lanterns.core, lanterns.frame, cabinet, createControlsMaterial()].map(instanced),
    ...(LOW_END ? [] : createParticleMaterials().map((material) => new Points(GEOMETRY, material))),
    new Sprite(new SpriteMaterial({ map: new Texture(), ...TAG_MATERIAL }))
  );
  const shadows = new Group().add(
    shadow(mesh(solid), createSolidDepthMaterial()),
    shadow(mesh(cutout), createCutoutDepthMaterial()),
    shadow(instanced(lanterns.frame)),
    shadow(instanced(cabinet), createCutoutDepthMaterial(true))
  );
  return {
    drawn,
    shadows,
    dispose() {
      for (const object of [...drawn.children, ...shadows.children] as Mesh<BufferGeometry, Material>[]) {
        if (object.material !== GLASS_MATERIAL) object.material.dispose();
      }
    },
  };
}
