import { use } from 'react';
import { personalProjects } from '@/projects';
import { loadWorld } from '../load';
import { WORLD } from '../map';
import HologramTable from './HologramTable';

export default function Machines({ near }: { near: number | null }) {
  use(loadWorld());
  return WORLD.machines.map((m, i) => <HologramTable key={i} machine={m} project={personalProjects[m.projectIndex]} highlighted={near === i} />);
}
