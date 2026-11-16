import {
  ArrowLeftRight,
  CalendarDays,
  LayoutDashboard,
  PieChart,
  FileText,
  Scale,
  Wallet,
  Settings,
  Shield,
  History,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  /** false = desktop sidebar and the phone's "More" menu (the mobile tab bar holds 5 items) */
  mobile?: boolean;
}

// Primary destinations — shared by the desktop sidebar and the mobile tab bar.
export const PRIMARY_NAV: NavItem[] = [
  { to: '/overview', label: 'Overview', shortLabel: 'Home', icon: LayoutDashboard },
  { to: '/transactions', label: 'Transactions', shortLabel: 'Activity', icon: ArrowLeftRight },
  { to: '/split', label: 'Split', shortLabel: 'Split', icon: Users },
  { to: '/calendar', label: 'Calendar', shortLabel: 'Calendar', icon: CalendarDays, mobile: false },
  { to: '/statistics', label: 'Statistics', shortLabel: 'Stats', icon: PieChart },
  { to: '/wallet', label: 'Wallets & Plans', shortLabel: 'Wallets', icon: Wallet },
  { to: '/statements', label: 'Statements', shortLabel: 'Statements', icon: FileText, mobile: false },
  { to: '/tax-report', label: 'Tax Report', shortLabel: 'Tax', icon: Scale, mobile: false },
  { to: '/activity-log', label: 'Activity Log', shortLabel: 'Log', icon: History, mobile: false },
];

export const SETTINGS_NAV: NavItem = { to: '/settings', label: 'Settings', shortLabel: 'Settings', icon: Settings };
export const ADMIN_NAV: NavItem = { to: '/admin', label: 'Admin', shortLabel: 'Admin', icon: Shield };

const TITLES: [string, string][] = [
  ['/overview', 'Overview'],
  ['/transactions', 'Transactions'],
  ['/split', 'Split'],
  ['/calendar', 'Calendar'],
  ['/statistics', 'Statistics'],
  ['/wallet/', 'Wallet details'],
  ['/wallet', 'Wallets & Plans'],
  ['/settings', 'Settings'],
  ['/statements', 'Statements'],
  ['/tax-report', 'Tax Report'],
  ['/activity-log', 'Activity Log'],
];

export function pageTitle(pathname: string): string {
  return TITLES.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? 'Money Manager';
}
