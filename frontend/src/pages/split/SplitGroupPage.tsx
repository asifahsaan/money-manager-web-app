import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { ArrowLeft, Pencil, Plus } from 'lucide-react';
import { splitService } from '@/services/split.service';
import { cn, formatCurrency } from '@/lib/utils';
import type { SplitExpense } from '@/types/split';
import { BillSheet } from './components/BillSheet';
import { BillDetailSheet, PairSheet, SettleSheet } from './components/sheets';
import { OverviewTab } from './tabs/OverviewTab';
import { BillsTab } from './tabs/BillsTab';
import { BalancesTab } from './tabs/BalancesTab';
import { ActivityTab } from './tabs/ActivityTab';
import { MembersTab, RenameSheet } from './tabs/MembersTab';
import { SPLIT_REFETCH_MS } from './constants';
import { invalidateGroup } from './lib';

const TABS = [
  ['overview', 'Overview'],
  ['bills', 'Bills'],
  ['balances', 'Balances'],
  ['activity', 'Activity'],
  ['members', 'Members'],
] as const;
type Tab = (typeof TABS)[number][0];

// One sheet at a time; opening a bill from another sheet replaces it.
type Open =
  | { kind: 'add' }
  | { kind: 'edit'; expense: SplitExpense }
  | { kind: 'bill'; expenseId: number }
  | { kind: 'pair'; a: number; b: number }
  | { kind: 'settle'; from?: number; to?: number; amount?: number }
  | { kind: 'rename' };

// Fixed colours: palette shades flip to light tints in dark mode, and this banner is white-on-colour in both
const HERO = 'linear-gradient(135deg, #4f46e5 0%, #4338ca 50%, #5b21b6 100%)';

export function SplitGroupPage() {
  const groupId = Number(useParams().groupId);
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find(([key]) => key === params.get('tab'))?.[0] ?? 'overview';
  const [open, setOpen] = useState<Open | null>(null);
  const valid = Number.isInteger(groupId);

  const notFound = (count: number, err: unknown) => !(isAxiosError(err) && err.response?.status === 404) && count < 1;
  const { data: group, error, isLoading } = useQuery({
    queryKey: ['split-group', groupId],
    queryFn: () => splitService.getGroup(groupId),
    enabled: valid,
    refetchInterval: SPLIT_REFETCH_MS,
    retry: notFound,
  });
  const ready = valid && !!group;
  const { data: bills, isLoading: billsLoading } = useQuery({
    queryKey: ['split-expenses', groupId],
    queryFn: () => splitService.listExpenses(groupId),
    enabled: ready,
    refetchInterval: SPLIT_REFETCH_MS,
  });
  const { data: balances } = useQuery({
    queryKey: ['split-balances', groupId],
    queryFn: () => splitService.getBalances(groupId),
    enabled: ready,
    refetchInterval: SPLIT_REFETCH_MS,
  });

  // Arriving from "Add bill" on the Split home: open the form straight away
  const wantsAdd = params.get('add') === '1';
  useEffect(() => {
    if (!ready || !wantsAdd) return;
    setOpen({ kind: 'add' });
    const next = new URLSearchParams(params);
    next.delete('add');
    setParams(next, { replace: true });
  }, [ready, wantsAdd, params, setParams]);

  const goTab = (key: Tab) => setParams(key === 'overview' ? {} : { tab: key }, { replace: true });

  if (!valid || (isAxiosError(error) && error.response?.status === 404)) {
    return (
      <div className="mx-auto max-w-3xl p-4 lg:p-6">
        <div className="card px-6 py-12 text-center">
          <h2 className="text-base font-semibold text-ink">This group isn't available</h2>
          <p className="mt-1 text-sm text-ink-muted">It may have been deleted, or you are no longer a member.</p>
          <Link to="/split" className="mt-4 inline-block text-sm font-semibold text-primary-600 hover:underline">Back to your groups</Link>
        </div>
      </div>
    );
  }

  if (isLoading || !group) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4 lg:p-6">
        <div className="skeleton h-24 rounded-2xl" />
        <div className="skeleton h-64 rounded-2xl" />
      </div>
    );
  }

  const currency = group.currency;
  const isAdmin = group.myRole !== 'MEMBER';
  const youOwe = Number(balances?.me.youOwe ?? 0);
  const owedToYou = Number(balances?.me.owedToYou ?? 0);
  const stats = [
    { label: 'You owe', value: youOwe, tone: youOwe > 0 ? 'text-expense' : 'text-ink' },
    { label: 'You are owed', value: owedToYou, tone: owedToYou > 0 ? 'text-income' : 'text-ink' },
    { label: 'Your share of bills', value: Number(balances?.me.share ?? 0), tone: 'text-ink' },
  ];
  const roleWord = group.myRole === 'OWNER' ? 'Owner' : group.myRole === 'ADMIN' ? 'Admin' : 'Member';

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 lg:p-6">
      <Link to="/split" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
        <ArrowLeft size={16} /> All groups
      </Link>

      <section className="overflow-hidden rounded-2xl text-white shadow-sm" style={{ background: HERO }}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-6 sm:py-5">
          <span aria-hidden className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-white/15 text-2xl font-semibold">
            {group.icon ?? group.name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold tracking-tight">{group.name}</h2>
            <p className="mt-0.5 text-xs text-white/75">
              {roleWord} · {group.members.length} {group.members.length === 1 ? 'member' : 'members'} · {currency}
            </p>
          </div>
          <div className="flex flex-shrink-0 items-center gap-2">
            {isAdmin && (
              <button
                onClick={() => setOpen({ kind: 'rename' })}
                aria-label="Rename group"
                title="Rename group"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/15 hover:text-white"
              >
                <Pencil size={16} />
              </button>
            )}
            <button
              onClick={() => setOpen({ kind: 'add' })}
              // Inline: the dark theme repaints every `bg-white` class, and this button must stay white on the banner
              style={{ backgroundColor: '#ffffff' }}
              className="flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-sm font-semibold text-indigo-700 shadow-sm hover:opacity-90"
            >
              <Plus size={16} strokeWidth={2.5} /> Add bill
            </button>
          </div>
        </div>
      </section>

      <dl className="card grid grid-cols-3 divide-x divide-line">
        {stats.map((s) => (
          <div key={s.label} className="px-3 py-3 text-center sm:px-4">
            <dt className="text-[11px] font-medium text-ink-muted sm:text-xs">{s.label}</dt>
            <dd className={cn('mt-0.5 truncate text-sm font-semibold tabular-nums sm:text-base', s.tone)}>
              {balances ? formatCurrency(s.value, currency) : '…'}
            </dd>
          </div>
        ))}
      </dl>

      <div role="tablist" aria-label="Group sections" className="grid grid-cols-5 gap-1 rounded-xl bg-gray-100 p-1">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => goTab(key)}
            className={cn(
              'relative h-9 rounded-lg px-0.5 text-[11px] font-semibold transition-colors sm:text-sm',
              tab === key ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
            )}
          >
            {label}
            {key === 'activity' && group.unread > 0 && tab !== 'activity' && (
              <span className="absolute -right-0.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-expense px-1 text-[10px] font-bold text-white">
                {group.unread > 99 ? '99+' : group.unread}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <OverviewTab
          group={group}
          bills={bills}
          balances={balances}
          onAdd={() => setOpen({ kind: 'add' })}
          onOpenBill={(expenseId) => setOpen({ kind: 'bill', expenseId })}
          onPair={(a, b) => setOpen({ kind: 'pair', a, b })}
          onSettle={() => setOpen({ kind: 'settle' })}
          onSeeAll={goTab}
          onInvite={() => goTab('members')}
        />
      )}
      {tab === 'bills' && (
        <BillsTab group={group} bills={bills} loading={billsLoading} onAdd={() => setOpen({ kind: 'add' })} onOpen={(expenseId) => setOpen({ kind: 'bill', expenseId })} />
      )}
      {tab === 'balances' && (
        <BalancesTab
          group={group}
          balances={balances}
          onPair={(a, b) => setOpen({ kind: 'pair', a, b })}
          onSettle={(from, to, amount) => setOpen({ kind: 'settle', from, to, amount })}
        />
      )}
      {tab === 'activity' && <ActivityTab group={group} onOpenBill={(expenseId) => setOpen({ kind: 'bill', expenseId })} />}
      {tab === 'members' && <MembersTab group={group} />}

      {open?.kind === 'add' && <BillSheet group={group} onClose={() => setOpen(null)} />}
      {open?.kind === 'edit' && <BillSheet group={group} expense={open.expense} onClose={() => setOpen(null)} />}
      {open?.kind === 'bill' && (
        <BillDetailSheet group={group} expenseId={open.expenseId} onEdit={(expense) => setOpen({ kind: 'edit', expense })} onClose={() => setOpen(null)} />
      )}
      {open?.kind === 'pair' && (
        <PairSheet
          group={group}
          a={open.a}
          b={open.b}
          onOpenBill={(expenseId) => setOpen({ kind: 'bill', expenseId })}
          onSettle={(from, to, amount) => setOpen({ kind: 'settle', from, to, amount })}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'settle' && <SettleSheet group={group} from={open.from} to={open.to} amount={open.amount} onClose={() => setOpen(null)} />}
      {open?.kind === 'rename' && (
        <RenameSheet
          title="Rename group"
          label="Group name"
          initial={group.name}
          save={(name) => splitService.updateGroup(groupId, { name })}
          onDone={() => void invalidateGroup(qc, groupId)}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
