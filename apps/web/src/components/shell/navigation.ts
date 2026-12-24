import { House, MessageCircle, ScrollText, Sparkle, Trophy, type LucideIcon } from 'lucide-react';
import type { Route } from 'next';

export interface NavItem {
  href: Route;
  label: string;
  icon?: LucideIcon;
}

/** The floating bar at the bottom of a phone. */
export const DOCK: Required<NavItem>[] = [
  { href: '/', label: 'Live match', icon: House },
  { href: '/scorecard', label: 'Scorecard', icon: ScrollText },
  { href: '/ask', label: 'Ask the match', icon: Sparkle },
  { href: '/chat', label: 'Fan chat', icon: MessageCircle },
  { href: '/fans', label: 'Leaderboard', icon: Trophy },
];

/** The bar at the top of a bigger screen. Chat is missing because it sits next to the match there. */
export const TOP_NAV: NavItem[] = [
  { href: '/', label: 'Match centre' },
  { href: '/scorecard', label: 'Scorecard' },
  { href: '/ask', label: 'Ask the match' },
  { href: '/fans', label: 'Leaderboard' },
  { href: '/matches', label: 'Matches' },
];

/** On a phone these pages have their own bar at the bottom, or need none. */
const WITHOUT_DOCK = ['/ask', '/chat', '/login', '/signup'];

export const hidesDock = (pathname: string) =>
  WITHOUT_DOCK.includes(pathname) || pathname.startsWith('/classics/');

export const isActive = (href: string, pathname: string) =>
  href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
