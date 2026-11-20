import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { cn, formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import type { SplitExpense, SplitGroupDetail } from '@/types/split';
import { SPLIT_CATEGORIES, categoryOf, dayLabel, timeLabel, useMembers } from '../lib';
import { fieldClass } from '../components/ui';

/** What this bill means for the viewer: paid minus their share. */
function myPosition(bill: SplitExpense, me: number) {
  const paid = bill.payers.filter((p) => p.memberId === me).reduce((t, p) => t + Number(p.amount), 0);
  const share = bill.items.flatMap((i) => i.shares).filter((s) => s.memberId === me).reduce((t, s) => t + Number(s.amount), 0);
  return { paid, share, involved: paid > 0 || share > 0, net: Math.round((paid - share) * 100) / 100 };
}

/** One bill as a row: category icon, who paid, and what it means for you. */
export function BillRow({ group, bill, onOpen, showDate = false }: {
  group: SplitGroupDetail;
  bill: SplitExpense;
  onOpen: (expenseId: number) => void;
  /** Show the date too (lists that are not grouped by day) */
  showDate?: boolean;
}) {
  const { name } = useMembers(group);
  const currency = group.currency;
  const { icon: Icon } = categoryOf(bill.category);
  const mine = myPosition(bill, group.myMemberId);
  const payers = bill.payers.length === 1 ? name(bill.payers[0].memberId) : `${bill.payers.length} people`;
  return (
    <button onClick={() => onOpen(bill.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-gray-50">
      <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-ink">{bill.title}</span>
        <span className="block truncate text-xs text-ink-muted">
          {payers} paid {formatCurrency(bill.totalAmount, currency)}
          {showDate ? ` · ${dayLabel(bill.date)}` : bill.time && ` · ${timeLabel(bill.time)}`}
        </span>
      </span>
      <span className="flex-shrink-0 text-right">
        {!mine.involved ? (
          <span className="text-xs text-ink-muted">not involved</span>
        ) : mine.net === 0 ? (
          <span className="text-xs text-ink-muted">settled</span>
        ) : (
          <>
            <span className="block text-[11px] text-ink-muted">{mine.net > 0 ? 'you lent' : 'you borrowed'}</span>
            <span className={cn('block text-sm font-semibold tabular-nums', mine.net > 0 ? 'text-income' : 'text-expense')}>
              {formatCurrency(Math.abs(mine.net), currency)}
            </span>
          </>
        )}
      </span>
    </button>
  );
}

export function BillsTab({ group, bills, loading, onAdd, onOpen }: {
  group: SplitGroupDetail;
  bills: SplitExpense[] | undefined;
  loading: boolean;
  onAdd: () => void;
  onOpen: (expenseId: number) => void;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');

  const days = useMemo(() => {
    const q = search.trim().toLowerCase();
    const shown = (bills ?? []).filter(
      (b) =>
        (!category || b.category === category) &&
        (!q || b.title.toLowerCase().includes(q) || b.items.some((i) => i.name.toLowerCase().includes(q)) || (b.note ?? '').toLowerCase().includes(q)),
    );
    const groups: { date: string; bills: SplitExpense[] }[] = [];
    for (const b of shown) {
      const last = groups[groups.length - 1];
      if (last?.date === b.date) last.bills.push(b);
      else groups.push({ date: b.date, bills: [b] });
    }
    return groups;
  }, [bills, search, category]);

  if (loading) {
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => <div key={i} className="skeleton h-16 rounded-2xl" />)}
      </div>
    );
  }

  if (!bills?.length) {
    return (
      <div className="card flex flex-col items-center px-6 py-12 text-center">
        <h3 className="text-base font-semibold text-ink">No bills yet</h3>
        <p className="mt-1 max-w-xs text-sm leading-relaxed text-ink-muted">
          Add the first one: who paid, how much, and who it is split between. Everyone's balance updates by itself.
        </p>
        <Button onClick={onAdd} size="lg" className="mt-5">
          <Plus size={16} strokeWidth={2.5} /> Add a bill
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[9rem] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <label htmlFor="bill-search" className="sr-only">Search bills</label>
          <input id="bill-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search bills" className={cn(fieldClass, 'pl-9')} />
        </div>
        <label htmlFor="bill-category-filter" className="sr-only">Filter by category</label>
        <select id="bill-category-filter" value={category} onChange={(e) => setCategory(e.target.value)} className={cn(fieldClass, 'w-auto min-w-[8.5rem]')}>
          <option value="">All categories</option>
          {SPLIT_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
        <Button onClick={onAdd} className="h-11 flex-shrink-0">
          <Plus size={16} strokeWidth={2.5} /> Add bill
        </Button>
      </div>

      {days.length === 0 && (
        <p className="py-8 text-center text-sm text-ink-muted">
          No bill matches{search.trim() ? ` "${search.trim()}"` : ''}{category ? ` in ${categoryOf(category).label}` : ''}.
        </p>
      )}

      {days.map((day) => (
        <section key={day.date}>
          <h3 className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">{dayLabel(day.date)}</h3>
          <ul className="card divide-y divide-line">
            {day.bills.map((bill) => (
              <li key={bill.id}><BillRow group={group} bill={bill} onOpen={onOpen} /></li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
