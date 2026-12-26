import { Component, lazy, type ReactNode, Suspense, useSyncExternalStore } from 'react';
import WorldLoader from './WorldLoader';
import Panel from '@/ui/Panel';
import { Button, LinkButton } from '@/ui/Button';
import { tiledBackground } from '@/ui/styles';

const World = lazy(() => import('./World'));
const BOOT_SCREEN = <WorldLoader stage="Loading game files" progress={0} />;

const BACKGROUND = tiledBackground('dirt', 0.74);

let mediaQuery: MediaQueryList | null = null;
const getMediaQuery = () => (mediaQuery ??= window.matchMedia('(pointer: coarse), (max-width: 767px)'));

const subscribe = (onChange: () => void) => {
  const query = getMediaQuery();
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

function Notice({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div style={BACKGROUND} className="fixed inset-0 flex flex-col items-center justify-center gap-8 p-6">
      <h1 className="text-center font-minecraft text-[24px] leading-none text-mauve [text-shadow:3px_3px_0_#420812]">
        kryo&apos;s world
      </h1>
      <Panel title={title} className="w-full max-w-sm">
        <div className="space-y-5">
          <p className="font-tui text-[22px] leading-snug text-[#d8d8e0]">{text}</p>
          {children}
          <LinkButton href="/" className="w-full max-[380px]:text-[12px]">
            Back to kryo.dev
          </LinkButton>
        </div>
      </Panel>
    </div>
  );
}

class CrashScreen extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <Notice title="The world crashed" text="Something went wrong. Reload the page, and check that WebGL is on in your browser.">
        <Button onClick={() => window.location.reload()} className="w-full">
          Reload
        </Button>
      </Notice>
    );
  }
}

export default function WorldClient() {
  const isMobile = useSyncExternalStore<boolean | null>(
    subscribe,
    () => getMediaQuery().matches,
    () => null
  );

  if (isMobile === null) {
    return BOOT_SCREEN;
  }

  if (isMobile) {
    return (
      <Notice title="Desktop only" text="This world is explored with a keyboard and mouse. Open it on a desktop to walk around." />
    );
  }

  return (
    <CrashScreen>
      <Suspense fallback={BOOT_SCREEN}>
        <World />
      </Suspense>
    </CrashScreen>
  );
}
