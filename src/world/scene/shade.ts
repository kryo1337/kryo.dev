import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from 'three';
import { OPAQUE } from '../map/blocks';
import { duneHeight } from '../map/dunes';
import { SIZE_X, SIZE_Y, SIZE_Z, X0, Y0, Z0 } from '../map/voxels';
import { WORLD } from '../map/world-data';
import type { Shader } from '../render/shading';
import { mountainTop } from './mountains';
import { SHADOW_MARGIN, SUN_DIR } from './sky';

const REACH = 800;
const FLAT = Math.hypot(SUN_DIR.x, SUN_DIR.z);
const TOWARD = [SUN_DIR.x / FLAT, SUN_DIR.z / FLAT];
const DROP = SUN_DIR.y / FLAT;

const THIN = 1.6;
const ABOVE = 1000;
const BLEND = [4, SHADOW_MARGIN - 6];

interface Column {
  top: number;
  low: number;
  high: number;
}

function columnAt(x: number, z: number, column: Column): void {
  column.low = column.high = -REACH;
  const cx = Math.floor(x - X0);
  const cz = Math.floor(z - Z0);
  if (cx < 0 || cz < 0 || cx >= SIZE_X || cz >= SIZE_Z) {
    column.top = duneHeight(x, z);
    return;
  }
  const base = (cx * SIZE_Z + cz) * SIZE_Y;
  const solid = (y: number) => OPAQUE[WORLD.voxels.codes[base + y]] === 1;
  let y = 0;
  while (y < SIZE_Y && solid(y)) y++;
  column.top = Y0 + y;
  let high = SIZE_Y - 1;
  while (high > y && !solid(high)) high--;
  if (high <= y) return;
  while (!solid(y)) y++;
  column.low = Y0 + y;
  column.high = Y0 + high + 1;
}

function castAt(x: number, z: number, cast: Column, other: Column): void {
  columnAt(x + TOWARD[1] * THIN, z - TOWARD[0] * THIN, cast);
  columnAt(x - TOWARD[1] * THIN, z + TOWARD[0] * THIN, other);
  cast.top = Math.min(cast.top, other.top);
  cast.low = Math.max(cast.low, other.low);
  cast.high = Math.min(cast.high, other.high);
  if (cast.high <= cast.low) cast.low = cast.high = -REACH;
}

export interface ShadeMap {
  data: Uint16Array<ArrayBuffer>;
  size: number;
}

export function shadeMap(cell: number): ShadeMap {
  const size = Math.ceil((2 * REACH) / cell);
  const data = new Uint16Array(size * size * 4);
  const column: Column = { top: 0, low: 0, high: 0 };
  const other = { ...column };
  for (let j = 0; j < size; j++) {
    const across = (j + 0.5) * cell - REACH;
    let ground = -REACH;
    let all = -REACH;
    let low = -REACH;
    let high = -REACH;
    let landed = false;
    for (let i = size - 1; i >= 0; i--) {
      const along = (i + 0.5) * cell - REACH;
      const x = along * TOWARD[0] - across * TOWARD[1];
      const z = along * TOWARD[1] + across * TOWARD[0];
      const at = (j * size + i) * 4;
      data[at] = DataUtils.toHalfFloat(all);
      data[at + 1] = DataUtils.toHalfFloat(ground);
      const open = high === -REACH && !landed;
      data[at + 2] = DataUtils.toHalfFloat(open ? ABOVE : Math.max(low, ground));
      data[at + 3] = DataUtils.toHalfFloat(open ? ABOVE : Math.max(high, ground));
      castAt(x, z, column, other);
      ground = Math.max(ground, column.top) - cell * DROP;
      all = Math.max(all, column.top, mountainTop(x, z)) - cell * DROP;
      if (column.high > -REACH) {
        low = high > ground ? Math.min(low, column.low) : column.low;
        high = Math.max(high, column.high);
      }
      if (high === -REACH) continue;
      low -= cell * DROP;
      high -= cell * DROP;
      if (low <= ground) {
        landed = true;
        ground = Math.max(ground, high);
        all = Math.max(all, high);
        low = high = -REACH;
      }
    }
  }
  return { data, size };
}

export function shadeTexture({ data, size }: ShadeMap): DataTexture {
  const texture = new DataTexture(data, size, size, RGBAFormat, HalfFloatType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function withBakedSun(shader: Shader, shade: DataTexture, casters: 'all' | 'ground') {
  const soft = ((2 * REACH) / shade.image.width) * DROP;
  shader.uniforms.shadeMap = { value: shade };
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <logdepthbuf_pars_fragment>',
    `#include <logdepthbuf_pars_fragment>
uniform sampler2D shadeMap;
float bakedSun() {
  vec2 sunward = vec2(${TOWARD[0].toFixed(5)}, ${TOWARD[1].toFixed(5)});
  vec2 shadeAt = vec2(dot(vPlace.xz, sunward), dot(vPlace.xz, vec2(-sunward.y, sunward.x))) / ${(2 * REACH).toFixed(1)} + 0.5;
  vec4 shadow = texture2D(shadeMap, shadeAt);
  vec3 over = smoothstep(${(-soft).toFixed(3)}, ${(soft * 0.8).toFixed(3)}, vPlace.y - shadow.${casters === 'all' ? 'rba' : 'gba'});
  return over.x * (1.0 - max(0.0, over.y - over.z));
}`
  );
}

export function withRockShade(shader: Shader, shade: DataTexture) {
  withBakedSun(shader, shade, 'ground');
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <aomap_fragment>',
    `#include <aomap_fragment>
float sunHere = bakedSun();
reflectedLight.directDiffuse *= sunHere;
reflectedLight.directSpecular *= sunHere;`
  );
}

export function withSandShade(shader: Shader, shade: DataTexture) {
  withBakedSun(shader, shade, 'all');
  shader.fragmentShader = shader.fragmentShader
    .replace('&& receiveShadow ) ? sunShadow()', ') ? sandSun()')
    .replace(
      '#include <clipping_planes_pars_fragment>',
      `#include <clipping_planes_pars_fragment>
float sandSun() {
  vec2 beyond = abs(vPlace.xz) - ${(SIZE_X / 2).toFixed(1)};
  float baked = smoothstep(${BLEND[0].toFixed(1)}, ${BLEND[1].toFixed(1)}, max(beyond.x, beyond.y));
  float sun = baked > 0.0 ? bakedSun() : 1.0;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if (baked < 1.0) sun = mix(sunShadow(), sun, baked);
#endif
  return sun;
}`
    );
}
