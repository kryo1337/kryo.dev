import { Binds, keyLabel } from './settings';

export const BUILD_ENABLED = process.env.NODE_ENV === 'development';

export type ControlHint = { keys: string[]; action: string };

export function controlsList(binds: Binds): ControlHint[] {
  return [
    { keys: [binds.forward, binds.left, binds.back, binds.right].map(keyLabel), action: 'Move' },
    { keys: [keyLabel(binds.jump)], action: 'Jump' },
    { keys: [`${keyLabel(binds.jump)} x2`], action: 'Fly' },
    { keys: [keyLabel(binds.sprint)], action: 'Sprint' },
    { keys: [keyLabel(binds.sneak)], action: 'Sneak' },
    { keys: ['Mouse'], action: 'Look around' },
    { keys: [keyLabel(binds.interact)], action: 'Inspect' },
    { keys: [keyLabel(binds.zoom)], action: 'Zoom' },
    { keys: [keyLabel(binds.restart)], action: 'Restart parkour' },
    ...(BUILD_ENABLED
      ? [
          { keys: ['B'], action: 'Build mode' },
          { keys: ['Scroll'], action: 'Pick block' },
          { keys: ['LMB', 'RMB'], action: 'Break / place' },
        ]
      : []),
    { keys: ['Esc'], action: 'Pause' },
  ];
}

export const TOUCH_CONTROLS = [
  { action: 'Move', how: 'Left stick' },
  { action: 'Sprint', how: 'Push stick far forward' },
  { action: 'Look around', how: 'Drag the screen' },
  { action: 'Jump', how: 'Jump button' },
  { action: 'Fly', how: 'Jump twice' },
  { action: 'Sneak', how: 'Sneak button (tap to toggle, hold to go down while flying)' },
  { action: 'Inspect', how: 'Tap a machine or the Inspect button' },
  { action: 'Zoom', how: 'Zoom button' },
  { action: 'Restart parkour', how: 'Restart button (shown during a run)' },
  { action: 'Pause', how: 'Pause button' },
];
