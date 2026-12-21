import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  Droplets,
  FlaskConical,
  Gauge,
  HeartPulse,
  LayoutDashboard,
  LineChart,
  NotebookPen,
  Settings,
  Share2,
  Sigma,
  SlidersHorizontal,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  end?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Simulation',
    items: [
      { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/heart-lab', label: 'Heart Lab', icon: HeartPulse },
      { to: '/circulation', label: 'Circulation', icon: Share2 },
      { to: '/hemodynamics', label: 'Hemodynamics', icon: Gauge },
      { to: '/electrical', label: 'Electrical Activity', icon: Activity },
      { to: '/oxygen', label: 'Oxygen & Transport', icon: Droplets },
      { to: '/autonomic', label: 'Autonomic Control', icon: SlidersHorizontal },
    ],
  },
  {
    label: 'Research',
    items: [
      { to: '/experiments', label: 'Experiments', icon: FlaskConical },
      { to: '/data-studio', label: 'Data Studio', icon: LineChart },
      { to: '/notebook', label: 'Research Notebook', icon: NotebookPen },
      { to: '/equations', label: 'Equations & Models', icon: Sigma },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

export function findNavLabel(pathname: string): string {
  if (pathname === '/') return 'Overview';
  const match = ALL_NAV_ITEMS.find(
    (item) => item.to !== '/' && pathname.startsWith(item.to),
  );
  return match?.label ?? 'Research workspace';
}
