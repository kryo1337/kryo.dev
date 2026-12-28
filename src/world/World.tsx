import { Suspense, useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import type { LineSegments, Mesh } from 'three';
import { personalProjects } from '@/projects';
import BlockHighlight from './build/BlockHighlight';
import { PALETTE } from './build/palette';
import ProblemsDialog from './build/ProblemsDialog';
import SaveDialog from './build/SaveDialog';
import { useBuildMode } from './build/useBuildMode';
import LoadingOverlay from './loading/LoadingOverlay';
import { preloadScreen } from './machines/HologramTable';
import Machines from './machines/Machines';
import ProjectPanel from './machines/ProjectPanel';
import { mapVersions, resetWorld, WORLD } from './map';
import { resetChunks } from './map/chunks';
import { installMouseLook } from './player/camera';
import { installControls, isBound } from './player/controls';
import { BUILD_ENABLED } from './player/input';
import Player, { type Arrival } from './player/Player';
import { useSettings } from './player/settings';
import { TOUCH } from './player/touch';
import { usePointerLock } from './player/usePointerLock';
import { canvasDpr, LOW_END } from './quality';
import VoxelMap from './render/VoxelMap';
import AdaptiveResolution from './scene/AdaptiveResolution';
import Atmosphere from './scene/Atmosphere';
import Backdrop from './scene/Backdrop';
import Decorations from './scene/Decorations';
import Effects, { type Composer } from './scene/Effects';
import Lanterns from './scene/Lanterns';
import { resetOpening } from './scene/opening';
import Particles from './scene/Particles';
import { resetUpscaling, useUpscaling } from './scene/upscaling';
import { resetWarmup, Warmup } from './scene/warmup';
import Hud from './ui/Hud';
import PauseMenu from './ui/PauseMenu';
import ResumeHint from './ui/ResumeHint';
import TouchControls from './ui/TouchControls';

function Mounted({ onChange }: { onChange: (mounted: boolean) => void }) {
  useLayoutEffect(() => {
    onChange(true);
    return () => onChange(false);
  }, [onChange]);
  return null;
}

export default function World() {
  const [versions, setVersions] = useState(() => {
    resetWorld();
    resetWarmup();
    resetUpscaling();
    resetOpening();
    resetChunks();
    personalProjects.forEach(preloadScreen);
    return mapVersions();
  });
  const [near, setNear] = useState<number | null>(null);
  const [openTable, setOpenTable] = useState<number | null>(null);
  const { canvasRef, locked, resumeHint, requestLock, releaseLock } = usePointerLock(openTable, setOpenTable);
  const [started, setStarted] = useState(false);
  const [arrival, setArrival] = useState<Arrival | null>(null);
  if (locked && !started) setStarted(true);
  const [sun, setSun] = useState<Mesh | null>(null);
  const [composer, setComposer] = useState<Composer | null>(null);
  const [scale, setScale] = useState(1);
  const { ultra } = useSettings();
  const plan = useUpscaling();
  const [mounted, setMounted] = useState(false);
  const { building, dialog, selected, pickBlock, leave } = useBuildMode(locked && !TOUCH);
  const onMapChange = useCallback(() => setVersions(mapVersions()), []);
  const highlightRef = useRef<LineSegments>(null);
  const setSunRef = useCallback((m: Mesh | null) => setSun(m), []);

  useEffect(() => installControls(), []);
  useEffect(() => installMouseLook(), []);

  const inspect = (machine: number | null) => {
    if (!locked || machine === null || openTable !== null) return;
    setOpenTable(machine);
    releaseLock();
  };

  const arrive = (project: number | null) => {
    setArrival({ project });
    requestLock();
  };

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (isBound('interact', e.code) && !e.repeat) inspect(near);
  });

  useEffect(() => {
    const keyDown = (e: KeyboardEvent) => onKeyDown(e);
    window.addEventListener('keydown', keyDown);
    return () => window.removeEventListener('keydown', keyDown);
  }, []);

  return (
    <div className="fixed inset-0 bg-[#0e0d12]">
      <Canvas
        ref={canvasRef}
        shadows="percentage"
        dpr={canvasDpr(scale, ultra, plan)}
        gl={{ antialias: false, stencil: false, powerPreference: 'high-performance' }}
        camera={{ fov: 75, near: 0.1, far: 1000 }}
      >
        <Atmosphere versions={versions} onSun={setSunRef} />
        <BlockHighlight ref={highlightRef} />
        {sun && <Effects sun={sun} onComposer={setComposer} />}
        <AdaptiveResolution active={locked && openTable === null} onScale={setScale} />
        <Warmup composer={composer} mounted={mounted} />

        <Suspense fallback={null}>
          <VoxelMap versions={versions} />
          <Backdrop />
          <Decorations version={versions.decor} />
          <Lanterns version={versions.lanterns} />
          {!LOW_END && <Particles />}
          <Machines near={near} />

          <Player
            active={locked && openTable === null}
            arrival={arrival}
            buildMode={building}
            selectedBlock={PALETTE[selected]}
            highlightRef={highlightRef}
            onMapChange={onMapChange}
            onNearMachine={setNear}
            onPickBlock={pickBlock}
            onInspect={inspect}
          />
          <Mounted onChange={setMounted} />
        </Suspense>
      </Canvas>

      <LoadingOverlay />

      {locked && TOUCH && <TouchControls onPause={releaseLock} />}

      {locked && (
        <Hud
          prompt={near !== null && openTable === null ? personalProjects[WORLD.machines[near].projectIndex].title : null}
          buildMode={building}
          selected={selected}
          onInspect={() => inspect(near)}
        />
      )}

      {openTable !== null && (
        <ProjectPanel machine={WORLD.machines[openTable]} project={personalProjects[WORLD.machines[openTable].projectIndex]} onClose={requestLock} />
      )}

      {BUILD_ENABLED && dialog === 'problems' && <ProblemsDialog onBack={requestLock} />}

      {BUILD_ENABLED && dialog === 'save' && (
        <SaveDialog
          onLeave={() => {
            leave();
            requestLock();
          }}
          onKeepBuilding={requestLock}
          onMapChange={onMapChange}
        />
      )}

      {!locked && !dialog && openTable === null && resumeHint && <ResumeHint onResume={requestLock} />}

      {!locked && !dialog && openTable === null && !resumeHint && (
        <PauseMenu
          onPlay={requestLock}
          onSpawn={() => arrive(null)}
          onTeleport={arrive}
          started={started}
        />
      )}
    </div>
  );
}
