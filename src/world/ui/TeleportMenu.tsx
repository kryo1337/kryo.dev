import { personalProjects, thumbImage } from '@/projects';
import { Button } from '@/ui/Button';
import Panel from '@/ui/Panel';

export default function TeleportMenu({ onTeleport, onBack }: { onTeleport: (project: number) => void; onBack: () => void }) {
  return (
    <Panel
      title="Teleport to a project"
      className="w-full max-w-[720px]"
      footer={
        <Button onClick={onBack} className="flex-1">
          Back
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-2 max-sm:grid-cols-1">
        {personalProjects.map(({ title, image }, project) => (
          <Button key={title} onClick={() => onTeleport(project)}>
            <img src={thumbImage(image)} alt="" className="h-7 w-12 border-2 border-black object-cover" />
            <span className="flex-1 text-left font-minecraft max-md:text-[12px]">{title}</span>
          </Button>
        ))}
      </div>
    </Panel>
  );
}
