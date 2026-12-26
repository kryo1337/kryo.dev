import { Project } from '@/projects';

type Status = { label: string; color: string; soft: string };

const OPEN: Status = { label: 'open source', color: '#1fff5a', soft: '#39e96d' };
const CLOSED: Status = { label: 'closed source', color: '#ffe11f', soft: '#efd537' };
const WIP: Status = { label: 'in progress', color: '#1fefff', soft: '#39ddec' };
const PRIVATE: Status = { label: 'private', color: '#b14dff', soft: '#ae66f3' };

export function statusLabels(project: Project): Status[] {
  return [project.isOpenSource ? OPEN : CLOSED, ...(project.wip ? [WIP] : []), ...(project.isPrivate ? [PRIVATE] : [])];
}

export function marquee(project: Project): Status {
  const labels = statusLabels(project);
  return labels[labels.length - 1];
}
