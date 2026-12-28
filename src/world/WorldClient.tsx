import { Component, lazy, type ReactNode, Suspense, useSyncExternalStore } from 'react';
import WorldLoader from './loading/WorldLoader';
import Panel from '@/ui/Panel';
import { Button, LinkButton } from '@/ui/Button';
import { TITLE } from '@/ui/styles';

const painted = () =>
  new Promise<void>((resolve) => {
    if (document.hidden) resolve();
    else requestAnimationFrame(() => setTimeout(resolve));
  });

const World = lazy(() => painted().then(() => import('./World')));
const BOOT_SCREEN = <WorldLoader stage="Loading game files" progress={0} />;

const subscribe = () => () => {};

class CrashScreen extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <div className="fixed inset-0 flex bg-background flex-col items-center justify-center gap-8 p-6">
        <h1 className={`${TITLE} text-center text-[24px]`}>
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
