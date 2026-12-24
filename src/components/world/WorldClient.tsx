'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import WorldLoader from './WorldLoader';
import Panel from './ui/Panel';
import { LinkButton } from './ui/Button';
import { tiledBackground } from './ui/styles';

const BOOT_STAGE = 'Loading game files';

const World = dynamic(() => import('./World'), {
  ssr: false,
  loading: () => <WorldLoader stage={BOOT_STAGE} progress={0} />,
});

const BACKGROUND = tiledBackground('dirt', 0.74);
const DESKTOP = '(min-width: 768px) and (pointer: fine), (min-width: 768px) and (pointer: none)';

let mediaQuery: MediaQueryList | null = null;
const getMediaQuery = () => (mediaQuery ??= window.matchMedia('(pointer: coarse), (max-width: 767px)'));

const subscribe = (onChange: () => void) => {
  const query = getMediaQuery();
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

function View() {
  const isMobile = useSyncExternalStore<boolean | null>(
    subscribe,
    () => getMediaQuery().matches,
    () => null
  );

  if (isMobile === null) {
    return <WorldLoader stage={BOOT_STAGE} progress={0} />;
  }

  if (isMobile) {
    return (
      <div style={BACKGROUND} className="fixed inset-0 flex flex-col items-center justify-center gap-8 p-6">
        <h1 className="text-center font-minecraft text-[24px] leading-none text-mauve [text-shadow:3px_3px_0_#420812]">
          kryo&apos;s world
        </h1>
        <Panel title="Desktop only" className="w-full max-w-sm">
          <div className="space-y-5">
            <p className="font-tui text-[22px] leading-snug text-[#d8d8e0]">
              This world is explored with a keyboard and mouse. Open it on a desktop to walk around.
            </p>
            <LinkButton href="/" className="w-full">
              Back to kryo.dev
            </LinkButton>
          </div>
        </Panel>
      </div>
    );
  }

  return <World />;
}

let visited = false;

export default function WorldClient({ preloads }: { preloads: string[] }) {
  const [urls] = useState(() => (visited ? [] : preloads));
  useEffect(() => {
    visited = true;
  }, []);

  return (
    <>
      {urls.map((url) => (
        <link key={url} rel="preload" as="fetch" crossOrigin="anonymous" href={url} media={DESKTOP} />
      ))}
      <View />
    </>
  );
}
