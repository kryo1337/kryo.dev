import { Project } from '@/projects';

type Status = { label: string; short: string; color: string; grey: string };

const OPEN: Status = { label: 'open source', short: 'open', color: '#1fff5a', grey: '#d8d4d6' };
const CLOSED: Status = { label: 'closed source', short: 'closed', color: '#ffe11f', grey: '#9d989e' };
const WIP: Status = { label: 'in progress', short: 'wip', color: '#1fefff', grey: '#bdb8bc' };
const PRIVATE: Status = { label: 'private', short: 'priv', color: '#b14dff', grey: '#847f86' };

export function statusLabels(project: Project): Status[] {
  return [project.isOpenSource ? OPEN : CLOSED, ...(project.wip ? [WIP] : []), ...(project.isPrivate ? [PRIVATE] : [])];
}
