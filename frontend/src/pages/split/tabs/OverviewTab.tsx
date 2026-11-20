import { Banknote, ChevronRight, Link2, PartyPopper, Plus } from 'lucide-react';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import type { SplitBalances, SplitExpense, SplitGroupDetail } from '@/types/split';
import { useMembers } from '../lib';
import { MemberAvatar } from '../components/ui';
import { BillRow } from './BillsTab';

/** The group at a glance: latest bills, who owes whom, and the two things you do most. */
export function OverviewTab({ group, bills, balances, onAdd, onOpenBill, onPair, onSettle, onSeeAll, onInvite }: {
  group: SplitGroupDetail;
  bills: SplitExpense[] | undefined;
  balances: SplitBalances | undefined;
  onAdd: () => void;
  onOpenBill: (expenseId: number) => void;
  onPair: (a: number, b: number) => void;
  onSettle: () => void;
  onSeeAll: (tab: 'bills' | 'balances') => void;
  onInvite: () => void;
}) {
  const { name, plainName } = useMembers(group);
  const currency = group.currency;
  const recent = (bills ?? []).slice(0, 5);
  const debts = (balances?.debts ?? []).slice(0, 5);
  const isAdmin = group.myRole !== 'MEMBER';

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section>
        <div className="mb-1.5 flex items-baseline justify-between px-1">
          <h3 className="text-sm font-semibold text-ink">Recent bills</h3>
          {!!bills?.length && (
            <button onClick={() => onSeeAll('bills')} className="text-xs font-semibold text-primary-600 hover:underline">See all →</button>
          )}
        </div>
        {!bills ? (
          <div className="skeleton h-40 rounded-2xl" />
        ) : recent.length === 0 ? (
          <div className="card flex flex-col items-center px-5 py-9 text-center">
            <p className="text-sm text-ink-muted">No bills yet. Add one and everyone's balance updates by itself.</p>
            <Button onClick={onAdd} className="mt-4">
              <Plus size={16} strokeWidth={2.5} /> Add a bill
            </Button>
          </div>
        ) : (
          <ul className="card divide-y divide-line">
            {recent.map((bill) => (
              <li key={bill.id}><BillRow group={group} bill={bill} onOpen={onOpenBill} showDate /></li>
            ))}
          </ul>
        )}
      </section>

      <div className="space-y-4">
        <section>
          <div className="mb-1.5 flex items-baseline justify-between px-1">
            <h3 className="text-sm font-semibold text-ink">Who owes whom</h3>
            {!!balances?.debts.length && (
              <button onClick={() => onSeeAll('balances')} className="text-xs font-semibold text-primary-600 hover:underline">All balances →</button>
            )}
          </div>
          {!balances ? (
            <div className="skeleton h-32 rounded-2xl" />
          ) : debts.length === 0 ? (
            <div className="card flex items-center gap-3 px-4 py-5">
              <PartyPopper size={20} className="flex-shrink-0 text-income" />
              <p className="text-sm text-ink-muted">Everyone is settled up.</p>
            </div>
          ) : (
            <ul className="card divide-y divide-line">
              {debts.map((d) => (
                <li key={`${d.fromMemberId}-${d.toMemberId}`}>
                  <button onClick={() => onPair(d.fromMemberId, d.toMemberId)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-gray-50">
                    <MemberAvatar name={plainName(d.fromMemberId)} size={36} me={d.fromMemberId === group.myMemberId} />
                    <span className="min-w-0 flex-1 truncate text-sm text-ink">
                      <span className="font-medium">{name(d.fromMemberId)}</span> {d.fromMemberId === group.myMemberId ? 'owe' : 'owes'}{' '}
                      <span className="font-medium">{name(d.toMemberId)}</span>
                    </span>
                    <span className="flex-shrink-0 text-sm font-semibold tabular-nums text-ink">{formatCurrency(d.amount, currency)}</span>
                    <ChevronRight size={16} className="flex-shrink-0 text-gray-400" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card flex flex-wrap gap-2 px-4 py-3.5">
          <Button onClick={onSettle} variant="secondary" className="flex-1">
            <Banknote size={15} /> Settle up
          </Button>
          {isAdmin && (
            <Button onClick={onInvite} variant="secondary" className="flex-1">
              <Link2 size={15} /> Invite people
            </Button>
          )}
        </section>
      </div>
    </div>
  );
}
