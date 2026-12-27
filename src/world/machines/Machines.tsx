import { use } from 'react';
import { personalProjects } from '@/projects';
import { loadWorld } from '../load';
import { WORLD } from '../map';
import ArcadeMachine from './ArcadeMachine';
import NameTag from './NameTag';

export default function Machines({ near }: { near: number | null }) {
  use(loadWorld());
  return (
    <>
      {WORLD.machines.map((m, i) => (
        <ArcadeMachine key={i} machine={m} project={personalProjects[m.projectIndex]} highlighted={near === i} />
      ))}
      {WORLD.machines.map((m, i) => (
        <NameTag
          key={`tag${i}`}
          text={personalProjects[m.projectIndex].title}
          position={[m.x + 0.5, m.y + 3.45, m.z + 0.5]}
        />
      ))}
    </>
  );
}
