import { Project } from '@/lib/data';

export const STATUS_COLORS = {
  open: '#3ccf6a',
  closed: '#ef4444',
  wip: '#f5a524',
  private: '#9d7cff',
} as const;

export function statusLabels(project: Project): { label: string; color: string }[] {
  return [
    project.isOpenSource
      ? { label: 'open source', color: STATUS_COLORS.open }
      : { label: 'closed source', color: STATUS_COLORS.closed },
    ...(project.wip ? [{ label: 'in progress', color: STATUS_COLORS.wip }] : []),
    ...(project.isPrivate ? [{ label: 'private', color: STATUS_COLORS.private }] : []),
  ];
}

export function marquee(project: Project): { label: string; color: string } {
  const labels = statusLabels(project);
  return labels[labels.length - 1];
}
