import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { ArrowLeft, Pencil } from 'lucide-react';
import { splitService } from '@/services/split.service';
import { cn, formatCurrency } from '@/lib/utils';
import type { SplitExpense } from '@/types/split';
import { MemberAvatar, RoleBadge } from './components/ui';
import { BillSheet } from './components/BillSheet';
import { BillDetailSheet, PairSheet, SettleSheet } from './components/sheets';
import { BillsTab } from './tabs/BillsTab';
import { BalancesTab } from './tabs/BalancesTab';
import { ActivityTab } from './tabs/ActivityTab';
import { MembersTab, RenameSheet } from './tabs/MembersTab';
import { SPLIT_REFETCH_MS } from './constants';
import { invalidateGroup } from './lib';

const TABS = [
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

export function SplitGroupPage() {
  const groupId = Number(useParams().groupId);
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find(([key]) => key === params.get('tab'))?.[0] ?? 'bills';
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

  if (!valid || (isAxiosError(error) && error.response?.status === 404)) {
    return (
      <div className="mx-auto max-w-2xl p-4 lg:p-6">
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
      <div className="mx-auto max-w-2xl space-y-4 p-4 lg:p-6">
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

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4 lg:p-6">
      <Link to="/split" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
        <ArrowLeft size={16} /> All groups
      </Link>

      <section className="card">
        <div className="flex items-center gap-4 px-4 pt-4 sm:px-5">
          <MemberAvatar name={group.name} size={48} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-lg font-semibold tracking-tight text-ink">{group.name}</h2>
              <RoleBadge role={group.myRole} />
            </div>
            <p className="mt-0.5 text-sm text-ink-muted">
              {group.members.length} {group.members.length === 1 ? 'member' : 'members'} · {currency}
            </p>
          </div>
          {isAdmin && (
            <button
              onClick={() => setOpen({ kind: 'rename' })}
              aria-label="Rename group"
              title="Rename group"
              className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-gray-100 hover:text-ink"
            >
              <Pencil size={16} />
            </button>
          )}
        </div>
        <dl className="mt-4 grid grid-cols-3 divide-x divide-line border-t border-line">
          {stats.map((s) => (
            <div key={s.label} className="px-3 py-3 text-center sm:px-4">
              <dt className="text-[11px] font-medium text-ink-muted sm:text-xs">{s.label}</dt>
              <dd className={cn('mt-0.5 truncate text-sm font-semibold tabular-nums sm:text-base', s.tone)}>
                {balances ? formatCurrency(s.value, currency) : '…'}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div role="tablist" aria-label="Group sections" className="grid grid-cols-4 gap-1 rounded-xl bg-gray-100 p-1">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setParams(key === 'bills' ? {} : { tab: key }, { replace: true })}
            className={cn(
              'relative h-9 rounded-lg text-xs font-semibold transition-colors sm:text-sm',
              tab === key ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
            )}
          >
            {label}
            {key === 'activity' && group.unread > 0 && tab !== 'activity' && (
              <span className="ml-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-expense px-1 align-middle text-[10px] font-bold text-white">
                {group.unread > 99 ? '99+' : group.unread}
              </span>
            )}
          </button>
        ))}
      </div>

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
