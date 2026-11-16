import { useMemo } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { format, isToday, isYesterday, parseISO } from 'date-fns';
import {
  Car, HeartPulse, Home, Plane, Receipt, ShoppingBag, ShoppingBasket, Utensils, Zap, type LucideIcon,
} from 'lucide-react';
import type { SplitGroupDetail, SplitMember } from '@/types/split';

export const SPLIT_CATEGORIES: { key: string; label: string; icon: LucideIcon }[] = [
  { key: 'bills', label: 'Bills', icon: Zap },
  { key: 'groceries', label: 'Groceries', icon: ShoppingBasket },
  { key: 'food', label: 'Food', icon: Utensils },
  { key: 'rent', label: 'Rent', icon: Home },
  { key: 'transport', label: 'Transport', icon: Car },
  { key: 'shopping', label: 'Shopping', icon: ShoppingBag },
  { key: 'health', label: 'Health', icon: HeartPulse },
  { key: 'travel', label: 'Travel', icon: Plane },
  { key: 'other', label: 'Other', icon: Receipt },
];

export function categoryOf(key: string | null) {
  return SPLIT_CATEGORIES.find((c) => c.key === key) ?? { key: '', label: 'Bill', icon: Receipt };
}

/** Every cached query of one group. Invalidate them together after any change. */
export function invalidateGroup(qc: QueryClient, groupId: number) {
  return Promise.all([
    ...['split-group', 'split-expenses', 'split-expense', 'split-balances', 'split-settlements', 'split-activity', 'split-pair'].map((root) =>
      qc.invalidateQueries({ queryKey: [root, groupId] }),
    ),
    qc.invalidateQueries({ queryKey: ['split-groups'] }),
  ]);
}

/** Today on this device's clock (never UTC: at 1am in Pakistan, UTC is still yesterday). */
export function todayLocal(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function nowTime(): string {
  return format(new Date(), 'HH:mm');
}

export function dayLabel(ymd: string): string {
  const d = parseISO(ymd);
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, d.getFullYear() === new Date().getFullYear() ? 'EEE, d MMM' : 'd MMM yyyy');
}

export function timeLabel(hhmm: string | null): string {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

export function stampLabel(iso: string): string {
  return format(parseISO(iso), 'd MMM, h:mm a');
}

/** A typed amount as a number with at most 2 decimals; 0 when empty or invalid. */
export function parseAmount(text: string): number {
  const n = Number(text);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}

/** Whole paisa, so sums compare exactly. */
export const paisa = (n: number | string) => Math.round(Number(n) * 100);

/** Names for every member id that can appear on a bill, including people who have left. */
export function useMembers(group: SplitGroupDetail) {
  return useMemo(() => {
    const everyone = [...group.members, ...group.formerMembers];
    const byId = new Map<number, SplitMember>(everyone.map((m) => [m.id, m]));
    const name = (id: number) => {
      const m = byId.get(id);
      if (!m) return 'Someone';
      return m.isMe ? 'You' : m.displayName;
    };
    /** The person's own name even when it is the viewer (for "Asif paid Bilal") */
    const plainName = (id: number) => byId.get(id)?.displayName ?? 'Someone';
    return { byId, name, plainName };
  }, [group]);
}
