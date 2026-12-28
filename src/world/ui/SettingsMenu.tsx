import { ReactNode, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Action, ACTION_LABELS, ACTIONS, DEFAULT_BINDS, getSettings, keyLabel, updateSettings, UPSCALINGS, useSettings } from '../player/settings';
import { TOUCH } from '../player/touch';
import { LOW_END } from '../quality';
import { useUpscaling } from '../scene/upscaling';
import { Button } from '@/ui/Button';
import Panel from '@/ui/Panel';
import Slider from './Slider';
import { TOOLTIP } from '@/ui/styles';

const TOGGLE = 'max-sm:px-2 max-sm:text-[12px] max-[380px]:whitespace-normal max-[380px]:leading-[1.4]';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 [@media(max-height:500px)]:space-y-2">
      <h3 className="flex items-center gap-3 font-tui text-[20px] uppercase leading-none tracking-wider text-[#9d9daa]">
        {title}
        <span className="h-[2px] flex-1 bg-white/10" />
      </h3>
      {children}
    </section>
  );
}

export default function SettingsMenu({ onBack }: { onBack: () => void }) {
  const settings = useSettings();
  const upscaled = useUpscaling() !== null;
  const { binds } = settings;
  const [capturing, setCapturing] = useState<Action | null>(null);
  const swallowUp = useRef<string | null>(null);

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (!capturing) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.code) return;
    swallowUp.current = e.code;
    setCapturing(null);
    if (e.code !== 'Escape') updateSettings({ binds: { ...getSettings().binds, [capturing]: e.code } });
  });

  useEffect(() => {
    const keyDown = (e: KeyboardEvent) => onKeyDown(e);
    const keyUp = (e: KeyboardEvent) => {
      if (e.code !== swallowUp.current) return;
      swallowUp.current = null;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', keyDown, true);
    window.addEventListener('keyup', keyUp, true);
    return () => {
      window.removeEventListener('keydown', keyDown, true);
      window.removeEventListener('keyup', keyUp, true);
    };
  }, []);

  const conflicts = new Set(ACTIONS.filter((a) => ACTIONS.some((b) => a !== b && binds[a] === binds[b])));
  const ctrlActions = ACTIONS.filter((a) => /^Control/.test(binds[a])).map((a) => ACTION_LABELS[a].toLowerCase());

  return (
    <Panel
      title="Settings"
      className="w-full max-w-[840px]"
      bodyClassName="space-y-5 [@media(max-height:500px)]:space-y-4"
      footer={
        <>
          {!TOUCH && (
            <Button onClick={() => updateSettings({ binds: DEFAULT_BINDS })} className="flex-1">
              Reset controls
            </Button>
          )}
          <Button onClick={onBack} className="flex-1">
            Done
          </Button>
        </>
      }
    >
      {!TOUCH && (
        <Section title="Controls">
          <div className="grid grid-cols-2 gap-x-6 gap-y-2">
            {ACTIONS.map((action) => {
              const conflict = conflicts.has(action);
              const label = capturing === action ? '> press a key <' : keyLabel(binds[action]);
              return (
                <div key={action} className="flex items-center justify-between gap-3">
                  <span className={`font-tui text-[22px] leading-none ${conflict ? 'text-[#ff6b6b]' : 'text-[#dcdce4]'}`}>
                    {ACTION_LABELS[action]}
                  </span>
                  <Button
                    size="md"
                    danger={conflict}
                    aria-label={`${ACTION_LABELS[action]}: ${label}${conflict ? ', conflicts with another action' : ''}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setCapturing(action);
                    }}
                    className="w-[17.5rem]"
                  >
                    {label}
                  </Button>
                </div>
              );
            })}
          </div>
          {conflicts.size > 0 && (
            <p className="font-tui text-[20px] leading-none text-[#ff6b6b]">Keys in red are bound to more than one action</p>
          )}
        </Section>
      )}

      <Section title={TOUCH ? 'Touch' : 'Mouse'}>
        <Slider
          label="Sensitivity"
          value={settings.sensitivity}
          min={1}
          max={200}
          onChange={(sensitivity) => updateSettings({ sensitivity })}
          format={(value) => `${value}%`}
        />
      </Section>

      <Section title="Graphics">
        <div className={LOW_END ? 'flex flex-col' : 'grid grid-cols-2 gap-2'}>
          {!LOW_END && (
            <Button aria-pressed={settings.ultra} onClick={() => updateSettings({ ultra: !settings.ultra })}>
              Ultra: {settings.ultra ? 'ON' : 'OFF'}
            </Button>
          )}
          <Button
            disabled={settings.ultra}
            onClick={() => updateSettings({ upscaling: UPSCALINGS[(UPSCALINGS.indexOf(settings.upscaling) + 1) % UPSCALINGS.length] })}
            className={TOGGLE}
          >
            AI upscaling: {settings.ultra ? 'OFF' : settings.upscaling === 'auto' ? `AUTO (${upscaled ? 'ON' : 'OFF'})` : settings.upscaling.toUpperCase()}
          </Button>
        </div>
      </Section>

      <Section title="Gameplay">
        <div className={TOUCH ? 'flex flex-col gap-2' : 'grid grid-cols-2 gap-2'}>
          {!TOUCH && (
            <Button
              aria-pressed={settings.toggleSprint}
              onClick={() => updateSettings({ toggleSprint: !settings.toggleSprint })}
            >
              Toggle sprint: {settings.toggleSprint ? 'ON' : 'OFF'}
            </Button>
          )}
          <Button
            aria-pressed={settings.viewBobbing}
            onClick={() => updateSettings({ viewBobbing: !settings.viewBobbing })}
            className={TOGGLE}
          >
            View bobbing: {settings.viewBobbing ? 'ON' : 'OFF'}
          </Button>
          {document.fullscreenEnabled && (
            <Button
              aria-pressed={settings.fullscreenOnPlay}
              onClick={() => updateSettings({ fullscreenOnPlay: !settings.fullscreenOnPlay })}
              className={`col-span-2 ${TOGGLE}`}
            >
              Fullscreen on play: {settings.fullscreenOnPlay ? 'ON' : 'OFF'}
            </Button>
          )}
        </div>
        {!TOUCH && !settings.fullscreenOnPlay && ctrlActions.length > 0 && (
          <p role="note" className={`${TOOLTIP} flex items-center gap-3 px-3 py-2`}>
            <span className="font-minecraft text-[16px] leading-none text-[#f5a524] [text-shadow:2px_2px_0_#3d2600]">!</span>
            <span className="font-tui text-[20px] leading-tight text-[#eadfb8]">
              Fullscreen recommended: Ctrl ({ctrlActions.join(' / ')}) + W can close the tab
            </span>
          </p>
        )}
      </Section>
    </Panel>
  );
}
