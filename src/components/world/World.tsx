'use client';

import { Suspense, useCallback, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react';
import { Canvas } from '@react-three/fiber';
import { useProgress } from '@react-three/drei';
import { BoxGeometry, EdgesGeometry, Mesh, Object3D } from 'three';
import { personalProjects } from '@/lib/data';
import { BlockId, EDITS, mapVersions, PLAYER_STATE, resetWorld, WORLD } from './map';
import VoxelMap from './VoxelMap';
import Decorations from './Decorations';
import Lanterns from './Lanterns';
import Player from './Player';
import ArcadeMachine, { Cabinets } from './ArcadeMachine';
import NameTag from './NameTag';
import ProjectPanel from './ProjectPanel';
import WorldLoader from './WorldLoader';
import { BUILD_ENABLED } from './input';
import { LOW_END } from './quality';
import { editExport, PALETTE } from './build';
import { usePointerLock } from './usePointerLock';
import { installControls, isBound, setFlyAllowed } from './controls';
import { installMouseLook } from './camera';
import Atmosphere from './scene/Atmosphere';
import Effects from './scene/Effects';
import Hud from './ui/Hud';
import PauseMenu from './ui/PauseMenu';
import ResumeHint from './ui/ResumeHint';
import { FRAMES_NEEDED, resetFrames, useFramesRendered, Warmup } from './ui/loading';
import ChunkMap from './ui/ChunkMap';
import { advanceFrontier, DONE, loadPercent, lowestState, QUEUED, resetChunks, subscribeChunks } from './ui/chunks';

const HIGHLIGHT_GEOMETRY = (() => {
  const box = new BoxGeometry(1.02, 1.02, 1.02);
  const edges = new EdgesGeometry(box);
  box.dispose();
  return edges;
})();

const STAGES = ['Generating terrain', 'Generating terrain', 'Building terrain', 'Compiling shaders', 'Preparing spawn area', 'Preparing spawn area'];
const SETTLE_MS = 240;
const FADE_MS = 500;

function LoadingOverlay() {
  const { progress, active, loaded, total } = useProgress();
  const [loadStarted, setLoadStarted] = useState(false);
  const [assetsReady, setAssetsReady] = useState(false);
  if (active && !loadStarted) setLoadStarted(true);
  if (!active && !assetsReady && (loadStarted || progress === 100)) setAssetsReady(true);
  const framesRendered = useFramesRendered();
  const percent = useSyncExternalStore(subscribeChunks, loadPercent, () => 0);
  const lowest = useSyncExternalStore(subscribeChunks, lowestState, () => 0);
  const [worldReady, setWorldReady] = useState(false);
  if (lowest === DONE && !worldReady) setWorldReady(true);
  const [faded, setFaded] = useState(false);
  const loadStage = !assetsReady ? 'Loading textures' : STAGES[lowest];

  useEffect(() => advanceFrontier(assetsReady ? 1 : progress / 100, QUEUED), [assetsReady, progress]);

  useEffect(() => {
    if (framesRendered < FRAMES_NEEDED) return;
    const start = performance.now();
    let frame = 0;
    const settle = () => {
      const elapsed = performance.now() - start;
      advanceFrontier(elapsed / SETTLE_MS, DONE);
      if (elapsed < SETTLE_MS) frame = requestAnimationFrame(settle);
    };
    settle();
    return () => cancelAnimationFrame(frame);
  }, [framesRendered]);

  useEffect(() => {
    if (!worldReady) return;
    const timer = setTimeout(() => setFaded(true), FADE_MS);
    return () => clearTimeout(timer);
  }, [worldReady]);

  if (faded) return null;

  return (
    <div
      aria-hidden={worldReady}
      className={`absolute inset-0 z-40 transition-opacity duration-500 ${worldReady ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
    >
      <WorldLoader
        stage={loadStage}
        detail={!assetsReady && total > 0 ? `${loaded} / ${total} files` : undefined}
        progress={percent}
        map={<ChunkMap />}
      />
    </div>
  );
}

export default function World() {
  const [versions, setVersions] = useState(() => {
    resetWorld();
    resetFrames();
    resetChunks();
    return mapVersions();
  });
  const [near, setNear] = useState<number | null>(null);
  const [activeProject, setActiveProject] = useState<number | null>(null);
  const { canvasRef, locked, resumeHint, requestLock } = usePointerLock(activeProject, setActiveProject);
  const [started, setStarted] = useState(false);
  const [respawns, setRespawns] = useState(0);
  if (locked && !started) setStarted(true);
  const [sun, setSun] = useState<Mesh | null>(null);
  const [buildMode, setBuildMode] = useState(false);
  const [selected, setSelected] = useState(0);
  const onMapChange = useCallback(() => setVersions(mapVersions()), []);
  const highlightRef = useRef<Object3D | null>(null);
  const setSunRef = useCallback((m: Mesh | null) => setSun(m), []);
  const onPickBlock = useCallback((id: BlockId) => {
    const i = PALETTE.indexOf(id);
    if (i >= 0) setSelected(i);
  }, []);

  useEffect(() => installControls(), []);
  useEffect(() => installMouseLook(), []);
  useEffect(() => setFlyAllowed(buildMode), [buildMode]);

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (isBound('interact', e.code) && locked && near !== null && activeProject === null) {
      setActiveProject(WORLD.machines[near].projectIndex);
      document.exitPointerLock();
    }

    if (e.code === 'KeyB' && locked && BUILD_ENABLED) {
      setBuildMode((b) => !b);
    }
    if (e.code === 'KeyG' && locked && BUILD_ENABLED) {
      const { json, pos } = editExport(EDITS, PLAYER_STATE);
      console.log(pos);
      console.log('Append these rows to WORLD_EDITS in src/components/world/world-edits.ts:\n' + json);
      navigator.clipboard?.writeText(json).catch(() => {});
    }
  });

  useEffect(() => {
    const keyDown = (e: KeyboardEvent) => onKeyDown(e);
    window.addEventListener('keydown', keyDown);
    return () => window.removeEventListener('keydown', keyDown);
  }, []);

  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (!locked || !buildMode) return;
      setSelected((s) => (s + (e.deltaY > 0 ? 1 : PALETTE.length - 1)) % PALETTE.length);
    };
    window.addEventListener('wheel', onWheel);
    return () => window.removeEventListener('wheel', onWheel);
  }, [locked, buildMode]);

  return (
    <div className="fixed inset-0 bg-[#0e0d12]">
      <Canvas
        ref={canvasRef}
        shadows="percentage"
        dpr={LOW_END ? 1 : [1, 1.5]}
        gl={{ antialias: false, stencil: false, powerPreference: 'high-performance' }}
        camera={{ fov: 75, near: 0.1, far: 1000 }}
      >
        <Suspense fallback={null}>
          <Atmosphere versions={versions} onSun={setSunRef} />

          <VoxelMap versions={versions} />
          <Decorations version={versions.decor} />
          <Lanterns version={versions.lanterns} />
          <lineSegments
            ref={(o: Object3D | null) => {
              highlightRef.current = o;
            }}
            geometry={HIGHLIGHT_GEOMETRY}
            visible={false}
          >
            <lineBasicMaterial color="#ffffff" />
          </lineSegments>
          <Cabinets />
          {WORLD.machines.map((m, i) => (
            <ArcadeMachine key={i} machine={m} project={personalProjects[m.projectIndex]} highlighted={near === i} />
          ))}
          {WORLD.machines.map((m, i) => (
            <NameTag
              key={`tag${i}`}
              text={personalProjects[m.projectIndex].title}
              position={[m.x + 0.5, 4.45, m.z + 0.5]}
            />
          ))}

          <Player
            active={locked && activeProject === null}
            respawns={respawns}
            buildMode={buildMode}
            selectedBlock={PALETTE[selected]}
            highlightRef={highlightRef}
            onMapChange={onMapChange}
            onNearMachine={setNear}
            onPickBlock={onPickBlock}
          />
          {sun && <Effects sun={sun} />}
          <Warmup composing={sun !== null} />
        </Suspense>
      </Canvas>

      <LoadingOverlay />

      {locked && (
        <Hud
          prompt={near !== null && activeProject === null ? personalProjects[WORLD.machines[near].projectIndex].title : null}
          buildMode={buildMode}
          selected={selected}
        />
      )}

      {activeProject !== null && (
        <ProjectPanel
          project={personalProjects[activeProject]}
          onClose={() => {
            setActiveProject(null);
            requestLock();
          }}
        />
      )}

      {!locked && activeProject === null && resumeHint && <ResumeHint onResume={requestLock} />}

      {!locked && activeProject === null && !resumeHint && (
        <PauseMenu
          onPlay={requestLock}
          onSpawn={() => {
            setRespawns((n) => n + 1);
            requestLock();
          }}
          started={started}
        />
      )}
    </div>
  );
}
