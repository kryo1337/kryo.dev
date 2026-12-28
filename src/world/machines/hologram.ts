import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, NearestFilter, ShaderMaterial, SRGBColorSpace, Texture, Vector2, Vector3, Vector4 } from 'three';
import type { Project } from '@/projects';
import { statusLabels } from '@/ui/status';
import { INVERSE_ACES_GLSL } from '../render/inverse-aces';
import { SHARPER, TIME } from '../render/shading';

export const TABLE_TOP = 0.96;
export const PANEL = { width: 3, shot: 1.8, info: 0.72, lift: 0.4, emitter: 0.5 };
export const PANEL_HEIGHT = PANEL.shot + PANEL.info;
export const PANEL_TITLE = TABLE_TOP + PANEL.lift + PANEL.info;

const PIXELS = 288;
const INFO_WIDTH = Math.round(PANEL.width * PIXELS);
const INFO_HEIGHT = Math.round(PANEL.info * PIXELS);
const PAD = 26;
const TITLE_Y = 48;
const TAGLINE = { size: 26, y: 112, gap: 40 };
const STATUS = { size: 24, dot: 10, gap: 44 };

const PANEL_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const PANEL_FRAGMENT = `
uniform float uSharper;
uniform sampler2D uShot;
uniform sampler2D uInfo;
uniform vec2 uSize;
uniform vec4 uShotBox;
uniform vec3 uFrame;
uniform float uShown;
uniform float uFolded;
uniform float uSlip;
uniform float uNear;
uniform float uTime;
varying vec2 vUv;
${INVERSE_ACES_GLSL}
const vec2 INFO = vec2(${PANEL.width.toFixed(3)}, ${PANEL.info.toFixed(3)});
const vec3 GOLD = vec3(1.0, 0.62, 0.22);
const vec3 PALE = vec3(1.0, 0.86, 0.6);

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

bool inside(vec2 p) {
  return all(greaterThan(p, vec2(0.0))) && all(lessThan(p, vec2(1.0)));
}

void main() {
  vec2 at = (vUv - 0.5) * uSize;
  vec2 edge = uSize * 0.5 - abs(at);
  float border = min(edge.x, edge.y);
  float low = at.y + uSize.y * 0.5;
  vec2 row = vec2(floor(low * 16.0), floor(uTime * 24.0));
  vec2 from = at + vec2((hash(row) - 0.5) * step(0.72, hash(row + 9.0)) * uSlip * 0.5, 0.0);
  vec3 col = vec3(0.012, 0.007, 0.005);
  vec2 info = vec2(from.x / INFO.x + 0.5, low / INFO.y);
  if (inside(info)) col += texture2D(uInfo, info, uSharper).rgb * uFolded;
  vec2 shot = (from - uShotBox.xy) / uShotBox.zw + 0.5;
  if (inside(shot)) col = mix(col, texture2D(uShot, shot, uSharper).rgb * mix(0.86, 1.0, uNear), uShown);
  col += GOLD * uSlip * (0.3 * exp(-border * 20.0) + 0.03 * hash(row + 3.0));
  float line = 0.94 + 0.06 * smoothstep(0.25, 0.75, abs(fract(low * 44.0 - uTime * 0.6) * 2.0 - 1.0));
  col *= line;
  float rule = step(abs(low - INFO.y), 0.008) * uFolded;
  float frame = step(border, uFrame.x);
  float corner = step(border, uFrame.y) * step(max(edge.x, edge.y), uFrame.z);
  vec3 glow = mix(GOLD * 0.75, PALE, uNear);
  col = mix(col, glow, max(max(frame, corner), rule * 0.6));
  gl_FragColor = vec4(inverseAces(col), 1.0);
}
`;

export const createPanelMaterial = (shot: Texture, info: Texture) =>
  new ShaderMaterial({
    uniforms: {
      uShot: { value: shot },
      uInfo: { value: info },
      uSize: { value: new Vector2(PANEL.width, PANEL_HEIGHT) },
      uShotBox: { value: new Vector4() },
      uFrame: { value: new Vector3() },
      uShown: { value: 1 },
      uFolded: { value: 1 },
      uSlip: { value: 0 },
      uNear: { value: 0 },
      uSharper: SHARPER,
      uTime: TIME,
    },
    vertexShader: PANEL_VERTEX,
    fragmentShader: PANEL_FRAGMENT,
    transparent: true,
  });

const BEAM_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const BEAM_FRAGMENT = `
uniform float uNear;
uniform float uTime;
varying vec2 vUv;
void main() {
  float side = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
  float rays = 0.65 + 0.35 * sin(vUv.x * 70.0 + sin(uTime * 0.8) * 2.0);
  float fall = mix(1.0, 0.25, vUv.y);
  gl_FragColor = vec4(vec3(1.0, 0.5, 0.16) * side * rays * fall * (0.45 + 0.5 * uNear), 1.0);
}
`;

export const createBeamMaterial = () =>
  new ShaderMaterial({
    uniforms: { uNear: { value: 0 }, uTime: TIME },
    vertexShader: BEAM_VERTEX,
    fragmentShader: BEAM_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  });

export function beamGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  const low = PANEL.emitter / 2;
  const high = PANEL.width / 2;
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-low, 0, 0, low, 0, 0, high, PANEL.lift, 0, -high, PANEL.lift, 0]), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

function wrapped(ctx: CanvasRenderingContext2D, text: string, room: number): string[] {
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = `${lines[lines.length - 1]} ${word}`.trim();
    if (ctx.measureText(longer).width <= room) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

function drawStatuses(ctx: CanvasRenderingContext2D, project: Project, family: string): number {
  ctx.font = `${STATUS.size}px ${family}`;
  const statuses = statusLabels(project);
  const left = INFO_WIDTH - PAD - Math.max(...statuses.map(({ short }) => ctx.measureText(short).width));
  statuses.forEach(({ short, color }, i) => {
    const y = TITLE_Y + i * STATUS.gap;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(left - STATUS.dot * 2.2, y - 1, STATUS.dot, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(short, left, y);
  });
  return left - STATUS.dot * 3.2;
}

export function infoTexture(project: Project, family: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = INFO_WIDTH;
  canvas.height = INFO_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, INFO_WIDTH, INFO_HEIGHT);
  ctx.textBaseline = 'middle';
  const room = drawStatuses(ctx, project, family) - 2 * PAD;
  let size = 48;
  do ctx.font = `${size}px ${family}`;
  while (ctx.measureText(project.title).width > room && (size -= 4) > 16);
  ctx.fillStyle = '#ffeccb';
  ctx.fillText(project.title, PAD, TITLE_Y);
  ctx.font = `${TAGLINE.size}px ${family}`;
  ctx.fillStyle = '#d9b98c';
  wrapped(ctx, project.tagline, statusLabels(project).length > 1 ? room : INFO_WIDTH - 2 * PAD).forEach((line, i) => ctx.fillText(line, PAD, TAGLINE.y + i * TAGLINE.gap));
  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
