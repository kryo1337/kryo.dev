import { Button } from '@/ui/Button';
import { MenuOverlay, MenuTitle } from '../ui/Menu';
import { buildProblems } from './saving';

const SHOWN = 8;

export default function ProblemsDialog({ onBack }: { onBack: () => void }) {
  const problems = buildProblems();
  return (
    <MenuOverlay>
      <div role="dialog" aria-modal="true" aria-label="Build mode is off" className="my-auto flex flex-col items-center gap-9">
        <MenuTitle note="Nothing built now could be saved. Fix this and reload the page.">Build mode is off</MenuTitle>
        <ul className="flex max-w-[720px] flex-col gap-2 text-center font-tui text-[22px] leading-tight text-[#ff6b6b] [text-shadow:2px_2px_0_#000]">
          {problems.slice(0, SHOWN).map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
          {problems.length > SHOWN && <li>and {problems.length - SHOWN} more</li>}
        </ul>
        <Button onClick={onBack} autoFocus className="w-[400px] max-w-full">
          Back
        </Button>
      </div>
    </MenuOverlay>
  );
}
