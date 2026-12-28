import { use, useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { type BufferGeometry, type DataArrayTexture, type DataTexture, DoubleSide, Group, type Material, Mesh, MeshStandardMaterial, type Vector3 } from 'three';
import { loadWorld } from '../load';
import { SIZE_X } from '../map/voxels';
import { LOW_END } from '../quality';
import { layerOf } from '../render/layers';
import { createSolidDepthMaterial, INDOOR_GAIN, INDOOR_SUN } from '../render/materials';
import { type FadeSide, type Shader, SHARPER, withDetailFade, withFog } from '../render/shading';
import { distanceTo, FADE, type Level, levelAt, NEARBY } from '../render/sectors';
import { useLayers } from '../render/textures';
import { BORDER, BORDER_SECTORS } from './borderSand';
import { rockBlock } from './scenery';
import { loadScenery, requestBlocks } from './scenery-client';
import { shadeTexture, withRockShade, withSandShade } from './shade';
import { SHADOWS } from './shadows';

const BLOCK = rockBlock(LOW_END);
const OPEN_SKY = 1.11;
const PREPARE = NEARBY + 30;
const CLOSE = 60;
const BEYOND = `(max(abs(vPlace.x), abs(vPlace.z)) - ${(SIZE_X / 2).toFixed(1)})`;
const RIM_FADE = `smoothstep(${(BORDER - 24).toFixed(1)}, ${(BORDER - 2).toFixed(1)}, ${BEYOND})`;

function withPlace(shader: Shader) {
  shader.uniforms.uSharper = SHARPER;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace;\nuniform highp sampler2DArray layers;\nuniform float uSharper;');
}

function sandMaterial(layers: DataArrayTexture, shade: DataTexture, side: FadeSide): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1, shadowSide: DoubleSide });
  material.onBeforeCompile = (shader) => {
    withFog(shader);
    withSandShade(shader, shade);
    if (FADE) withDetailFade(shader, side, RIM_FADE);
    withPlace(shader);
    shader.uniforms.layers = { value: layers };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 grain;\nvarying vec2 vGrain;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = grain;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGrain;')
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= texture(layers, vec3(vGrain, ${layerOf('/textures/dune_sand.png').toFixed(1)}), uSharper).rgb;`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
float indoors = (1.0 - uOpenness) * (1.0 - smoothstep(0.0, ${BORDER.toFixed(1)}, ${BEYOND}));
reflectedLight.indirectDiffuse *= ${OPEN_SKY.toFixed(2)} * mix(1.0, ${INDOOR_GAIN.toFixed(2)}, indoors);
reflectedLight.directDiffuse *= mix(1.0, ${INDOOR_SUN.toFixed(2)}, indoors);`);
  };
  material.customProgramCacheKey = () => 'backdrop-sand';
  return material;
}

function rockMaterial(layers: DataArrayTexture, shade: DataTexture): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    withFog(shader);
    withRockShade(shader, shade);
    withPlace(shader);
    shader.uniforms.layers = { value: layers };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 light;\nvarying vec2 vLight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLight = light;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLight;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec3 face = normalize(cross(dFdx(vPlace), dFdy(vPlace)));
vec3 blockAt = floor((vPlace - face * 0.2) / ${BLOCK.toFixed(1)} + 0.5);
float grain = fract(sin(dot(mod(blockAt, 97.0), vec3(12.99, 78.23, 37.72))) * 4375.85);
vec2 onFace = abs(face.y) > 0.5 ? vPlace.xz : abs(face.x) > 0.5 ? vPlace.zy : vPlace.xy;
vec3 rock = texture(layers, vec3(onFace / ${BLOCK.toFixed(1)} + 0.5, ${layerOf('/textures/desert_rock.png').toFixed(1)}), uSharper).rgb;
diffuseColor.rgb *= (0.86 + 0.28 * grain) * mix(1.0, rock.g / 0.14, 0.8);`
      )
      .replace(
        '#include <aomap_fragment>',
        '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vLight.x;\nreflectedLight.directDiffuse *= vLight.y * mix(1.0, vLight.x, 0.5);\nreflectedLight.directSpecular *= vLight.y;'
      );
  };
  material.customProgramCacheKey = () => 'backdrop-rock';
  return material;
}

function releaseOnUpload(geometry: BufferGeometry) {
  for (const buffer of [...Object.values(geometry.attributes), geometry.index!]) {
    if (!('onUpload' in buffer)) continue;
    buffer.onUpload(() => {
      buffer.array = buffer.array.slice(0, 0);
    });
  }
}

function borderSand(smoothed: BufferGeometry[], sand: Record<FadeSide, Material>) {
  const group = new Group();
  const depth = createSolidDepthMaterial();
  const add = (geometry: BufferGeometry, material: Material) => {
    const mesh = new Mesh(geometry, material);
    mesh.customDepthMaterial = depth;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const sectors = BORDER_SECTORS.map((spot, i) => ({ ...spot, smooth: add(smoothed[i], sand.all), blocks: null as Mesh | null, asked: false, level: 'far' as Level }));

  const prepare = (i: number) => {
    sectors[i].asked = true;
    requestBlocks(i, (geometry) => {
      releaseOnUpload(geometry);
      sectors[i].blocks = add(geometry, FADE ? sand.near : sand.all);
      sectors[i].blocks!.visible = false;
    });
  };

  return {
    group,
    update(eye: Vector3) {
      sectors.forEach((sector, i) => {
        if (!sector.asked && distanceTo(eye, sector) < PREPARE) prepare(i);
        const level = sector.blocks ? levelAt(eye, sector, sector.level) : 'far';
        if (level === sector.level) return;
        const { smooth, blocks } = sector;
        const far = level === 'far';
        sector.level = level;
        smooth.visible = far || FADE !== null;
        smooth.material = far ? sand.all : sand.far;
        smooth.castShadow = far;
        if (blocks) blocks.visible = !far;
        SHADOWS.far = true;
        if (distanceTo(eye, sector) < CLOSE) SHADOWS.near = true;
      });
    },
    dispose() {
      depth.dispose();
      for (const { smooth, blocks } of sectors) {
        smooth.geometry.dispose();
        blocks?.geometry.dispose();
      }
    },
  };
}

export default function Backdrop() {
  const world = loadWorld();
  const layers = useLayers();
  use(world);
  const scenery = use(loadScenery());
  const parts = useMemo(() => {
    const shade = shadeTexture(scenery.shade);
    const sand = { all: sandMaterial(layers, shade, 'all'), near: sandMaterial(layers, shade, 'near'), far: sandMaterial(layers, shade, 'far') };
    return { shade, sand, border: borderSand(scenery.smooth, sand), rocky: rockMaterial(layers, shade) };
  }, [layers, scenery]);
  useEffect(
    () => () => [parts.shade, parts.border, scenery.sand, ...scenery.rocks, ...Object.values(parts.sand), parts.rocky].forEach((part) => part.dispose()),
    [parts, scenery]
  );
  useFrame(({ camera }) => parts.border.update(camera.position));
  return (
    <>
      <primitive object={parts.border.group} />
      <mesh geometry={scenery.sand} material={parts.sand.all} frustumCulled={false} />
      {scenery.rocks.map((rock) => (
        <mesh key={rock.uuid} geometry={rock} material={parts.rocky} />
      ))}
    </>
  );
}
