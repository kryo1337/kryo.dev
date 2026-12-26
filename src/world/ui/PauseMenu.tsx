import { useState } from 'react';
import { controlsList } from '../player/input';
import { useSettings } from '../player/settings';
import { Button, LinkButton } from '@/ui/Button';
import { KeyCombo } from './KeyCap';
import SettingsMenu from './SettingsMenu';
import { TITLE, TOOLTIP } from '@/ui/styles';

export default function PauseMenu({
  onPlay,
  onSpawn,
  started,
}: {
  onPlay: () => void;
  onSpawn: () => void;
  started: boolean;
}) {
  const { binds } = useSettings();
  const [view, setView] = useState<'main' | 'settings'>('main');
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-[#08080c]/55 p-6 backdrop-blur-[3px]">
      {view === 'settings' ? (
        <SettingsMenu onBack={() => setView('main')} />
      ) : (
        <div className="my-auto flex flex-col items-center gap-9">
          <div className="flex flex-col items-center gap-5">
            <h1 className={`${TITLE} text-[48px]`}>kryo&apos;s world</h1>
            <p className="font-tui text-[22px] leading-none text-[#c9c9d2] [text-shadow:2px_2px_0_#000]">
              {started ? 'Game paused' : 'Walk up to a machine to see a project'}
            </p>
          </div>

          <div className="flex w-[400px] max-w-full flex-col gap-2">
            <Button onClick={onPlay} className="w-full">
              {started ? 'Resume' : 'Play'}
            </Button>
            {started && (
              <Button onClick={onSpawn} className="w-full">
                Back to spawn
              </Button>
            )}
            <Button onClick={() => setView('settings')} className="w-full">
              Settings
            </Button>
            <LinkButton href="/" className="w-full">
              Back to kryo.dev
            </LinkButton>
          </div>

          <dl className={`${TOOLTIP} grid grid-cols-2 gap-x-10 gap-y-2 px-5 py-4`}>
            {controlsList(binds).map(({ keys, action }) => (
              <div key={action} className="grid grid-cols-[8.5rem_1fr] items-center gap-3">
                <dt className="flex justify-end">
                  <KeyCombo keys={keys} />
                </dt>
                <dd className="font-tui text-[22px] leading-none text-[#dcdce4]">{action}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
