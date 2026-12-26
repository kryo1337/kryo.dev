import { useEffect, useState, useSyncExternalStore } from 'react';
import { useProgress } from '@react-three/drei';
import { advanceFrontier, DONE, loadPercent, lowestState, MESHED, QUEUED, subscribeChunks } from './map/chunks';
import { FRAMES_NEEDED, useFramesRendered, useLinked } from './scene/warmup';
import ChunkMap from './ui/ChunkMap';
import WorldLoader from './WorldLoader';

const STAGES = ['Generating terrain', 'Generating terrain', 'Building terrain', 'Preparing spawn area', 'Preparing spawn area', 'Preparing spawn area'];
const SETTLE_MS = 240;
const FADE_MS = 500;

export default function LoadingOverlay() {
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
  const linked = useLinked();
  const loadStage = !assetsReady ? 'Loading textures' : lowest === MESHED && !linked ? 'Compiling shaders' : STAGES[lowest];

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
