import { useState } from 'react';
import { controlsList, TOUCH_CONTROLS } from '../player/input';
import { isRacing, useRunView } from '../player/parkour';
import { useSettings } from '../player/settings';
import { TOUCH } from '../player/touch';
import { Button, LinkButton } from '@/ui/Button';
import { KeyCombo } from './KeyCap';
import { MenuOverlay, MenuTitle } from './Menu';
import SettingsMenu from './SettingsMenu';
import TeleportMenu from './TeleportMenu';
import { TOOLTIP } from '@/ui/styles';

const LIST = `${TOOLTIP} grid [@media(max-height:500px)]:col-start-2 [@media(max-height:500px)]:row-span-2 [@media(max-height:500px)]:row-start-1 [@media(max-height:500px)]:max-h-[calc(100dvh-1.5rem-env(safe-area-inset-bottom))] [@media(max-height:500px)]:self-center [@media(max-height:500px)]:overflow-y-auto`;
const BUTTON = 'w-full max-[380px]:px-2';

export default function PauseMenu({
  onPlay,
  onSpawn,
  onTeleport,
  started,
}: {
  onPlay: () => void;
  onSpawn: () => void;
  onTeleport: (project: number) => void;
  started: boolean;
}) {
  const { binds } = useSettings();
  const [view, setView] = useState<'main' | 'settings' | 'teleport'>('main');
  const run = useRunView();
  const racing = run !== null && isRacing(run);
  return (
    <MenuOverlay>
      {view === 'settings' ? (
        <SettingsMenu onBack={() => setView('main')} />
      ) : view === 'teleport' && !racing ? (
        <TeleportMenu onTeleport={onTeleport} onBack={() => setView('main')} />
      ) : (
        <div className="my-auto flex flex-col items-center gap-9 max-md:w-full max-md:gap-6 [@media(max-height:500px)]:grid [@media(max-height:500px)]:w-full [@media(max-height:500px)]:max-w-[800px] [@media(max-height:500px)]:grid-cols-2 [@media(max-height:500px)]:[&>:first-child]:self-end [@media(max-height:500px)]:content-center [@media(max-height:500px)]:justify-items-center [@media(max-height:500px)]:gap-x-6 [@media(max-height:500px)]:gap-y-5">
          <MenuTitle note={racing ? 'No teleport during a parkour run' : started ? 'Game paused' : 'Walk up to a table to see a project'}>kryo&apos;s world</MenuTitle>

          <div className="flex w-[400px] max-w-full flex-col gap-2">
            <Button onClick={onPlay} className={BUTTON}>
              {started ? 'Resume' : 'Play'}
            </Button>
            {started && (
              <Button onClick={onSpawn} className={BUTTON}>
                Back to spawn
              </Button>
            )}
            <div className="flex flex-wrap gap-2">
              <Button disabled={racing} onClick={() => setView('teleport')} className="flex-1">
                Teleport
              </Button>
              <Button onClick={() => setView('settings')} className="flex-1">
                Settings
              </Button>
            </div>
            <LinkButton href="/" className={BUTTON}>
              Back to kryo.dev
            </LinkButton>
          </div>

          {TOUCH ? (
            <dl className={`${LIST} max-w-full grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 px-4 py-3 font-tui text-[20px] leading-none`}>
              {TOUCH_CONTROLS.map(({ action, how }) => (
                <div key={action} className="contents">
                  <dt className="text-[#9d9daa]">{action}</dt>
                  <dd className="text-[#dcdce4]">{how}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <dl className={`${LIST} grid-cols-2 gap-x-10 gap-y-2 px-5 py-4 max-md:grid-cols-1 [@media(max-height:500px)]:grid-cols-1`}>
              {controlsList(binds).map(({ keys, action }) => (
                <div key={action} className="grid grid-cols-[8.5rem_1fr] items-center gap-3">
                  <dt className="flex justify-end">
                    <KeyCombo keys={keys} />
                  </dt>
                  <dd className="font-tui text-[22px] leading-none text-[#dcdce4]">{action}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </MenuOverlay>
  );
}
