import { Component, lazy, type ReactNode, Suspense, useSyncExternalStore } from 'react';
import WorldLoader from './WorldLoader';
import Panel from '@/ui/Panel';
import { Button, LinkButton } from '@/ui/Button';
import { tiledBackground } from '@/ui/styles';

const World = lazy(() => import('./World'));
const BOOT_SCREEN = <WorldLoader stage="Loading game files" progress={0} />;

const BACKGROUND = tiledBackground('dirt', 0.74);

const subscribe = () => () => {};

class CrashScreen extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <div style={BACKGROUND} className="fixed inset-0 flex flex-col items-center justify-center gap-8 p-6">
        <h1 className="text-center font-minecraft text-[24px] leading-none text-mauve [text-shadow:3px_3px_0_#420812]">
          kryo&apos;s world
        </h1>
        <Panel title="The world crashed" className="w-full max-w-sm">
          <div className="space-y-5">
            <p className="font-tui text-[22px] leading-snug text-[#d8d8e0]">
              Something went wrong. Reload the page, and check that WebGL is on in your browser.
            </p>
            <Button onClick={() => window.location.reload()} className="w-full">
              Reload
            </Button>
            <LinkButton href="/" className="w-full max-[380px]:text-[12px]">
              Back to kryo.dev
            </LinkButton>
          </div>
        </Panel>
      </div>
    );
  }
}

export default function WorldClient() {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  if (!mounted) return BOOT_SCREEN;

  return (
    <CrashScreen>
      <Suspense fallback={BOOT_SCREEN}>
        <World />
      </Suspense>
    </CrashScreen>
  );
}
