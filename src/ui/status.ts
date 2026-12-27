import { Project } from '@/projects';

type Status = { label: string; short: string; color: string; soft: string };

const OPEN: Status = { label: 'open source', short: 'open', color: '#1fff5a', soft: '#39e96d' };
const CLOSED: Status = { label: 'closed source', short: 'closed', color: '#ffe11f', soft: '#efd537' };
const WIP: Status = { label: 'in progress', short: 'wip', color: '#1fefff', soft: '#39ddec' };
const PRIVATE: Status = { label: 'private', short: 'priv', color: '#b14dff', soft: '#ae66f3' };

export function statusLabels(project: Project): Status[] {
  return [project.isOpenSource ? OPEN : CLOSED, ...(project.wip ? [WIP] : []), ...(project.isPrivate ? [PRIVATE] : [])];
}
