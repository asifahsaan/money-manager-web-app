import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, Pencil, Plus, Trash2, type LucideIcon } from 'lucide-react';
import { splitService } from '@/services/split.service';
import { cn } from '@/lib/utils';
import type { SplitActivityEntry, SplitGroupDetail } from '@/types/split';
import { stampLabel, useMembers } from '../lib';
import { SPLIT_REFETCH_MS } from '../constants';
import { BalanceNote } from '../components/sheets';

function iconFor(a: SplitActivityEntry): LucideIcon {
  if (a.action === 'DELETED') return Trash2;
  if (a.entity === 'SETTLEMENT') return Banknote;
  return a.action === 'EDITED' ? Pencil : Plus;
}

/**
 * Who added, edited or deleted what, with how it moved the balances. Because
 * anyone can edit any bill, this is where a wrong change gets noticed.
 */
export function ActivityTab({ group, onOpenBill }: { group: SplitGroupDetail; onOpenBill: (expenseId: number) => void }) {
  const qc = useQueryClient();
  const { name } = useMembers(group);
  const { data: entries, isLoading } = useQuery({
    queryKey: ['split-activity', group.id],
    queryFn: () => splitService.listActivity(group.id),
    refetchInterval: SPLIT_REFETCH_MS,
  });

  // Looking at the list is what marks it read. The entries on screen keep their
  // "new" highlight until the list is next refreshed.
  const unread = entries?.some((e) => e.unread) ?? false;
  useEffect(() => {
    if (!unread) return;
    void splitService.markActivitySeen(group.id).then(() =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['split-group', group.id] }),
        qc.invalidateQueries({ queryKey: ['split-groups'] }),
      ]),
    );
  }, [unread, group.id, qc]);

  if (isLoading) return <div className="skeleton h-48 rounded-2xl" />;
  if (!entries?.length) {
    return <p className="card px-6 py-12 text-center text-sm text-ink-muted">Nothing has happened yet. Every bill and payment will be listed here.</p>;
  }

  return (
    <ul className="card divide-y divide-line">
      {entries.map((a) => {
        const Icon = iconFor(a);
        const isBill = a.entity === 'EXPENSE';
        const body = (
          <>
            <span
              className={cn(
                'mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full',
                a.action === 'DELETED' ? 'bg-expense-light text-expense' : 'bg-primary-50 text-primary-600',
              )}
            >
              <Icon size={15} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm leading-snug text-ink">
                {isBill && <span className="font-semibold">{name(a.actorMemberId)} </span>}
                {a.summary}
              </span>
              <span className="mt-0.5 block text-xs text-ink-muted">
                {!isBill && `recorded by ${name(a.actorMemberId)} · `}
                {stampLabel(a.createdAt)}
              </span>
              <BalanceNote note={a.balanceNote} />
            </span>
            {a.unread && <span className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full bg-primary" aria-label="New" />}
          </>
        );
        return (
          <li key={a.id} className={cn(a.unread && 'bg-primary-50/40')}>
            {isBill ? (
              <button onClick={() => onOpenBill(a.entityId)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-gray-50 sm:px-5">{body}</button>
            ) : (
              <div className="flex items-start gap-3 px-4 py-3 sm:px-5">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
