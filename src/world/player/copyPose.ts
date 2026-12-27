import { CAMERA } from './camera';

const SHOWN_MS = 2500;
const poses: string[] = [];
let note: HTMLOutputElement | null = null;
let hide: ReturnType<typeof setTimeout> | undefined;

function show(text: string) {
  if (!note) {
    note = document.createElement('output');
    note.style.cssText = 'position:fixed;top:16px;left:16px;z-index:9999;padding:8px 12px;background:#000c;color:#fff;font:16px monospace;white-space:pre;pointer-events:none';
    document.body.append(note);
  }
  note.textContent = text;
  note.hidden = false;
  clearTimeout(hide);
  hide = setTimeout(() => note!.toggleAttribute('hidden', true), SHOWN_MS);
}

export function copyPose({ x, y, z }: { x: number; y: number; z: number }) {
  const yaw = ((((CAMERA.yaw + 180) % 360) + 360) % 360) - 180;
  poses.push([x, y, z, yaw, CAMERA.pitch].map((n) => Number(n.toFixed(1))).join());
  const list = poses.join('\n');
  console.log(`poses:\n${list}`);
  navigator.clipboard.writeText(list).then(
    () => show(`copied ${poses.length}\n${list}`),
    () => show(`not copied, see the console\n${list}`)
  );
}
