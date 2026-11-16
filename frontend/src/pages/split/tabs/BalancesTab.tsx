import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowRight, Banknote, ChevronRight, PartyPopper } from 'lucide-react';
import { splitService } from '@/services/split.service';
import { apiErrorMessage } from '@/lib/api-error';
import { cn, formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import type { SplitBalances, SplitGroupDetail } from '@/types/split';
import { dayLabel, invalidateGroup, useMembers } from '../lib';
import { SPLIT_REFETCH_MS } from '../constants';
import { MemberAvatar } from '../components/ui';

export function BalancesTab({ group, balances, onPair, onSettle }: {
  group: SplitGroupDetail;
  balances: SplitBalances | undefined;
  onPair: (a: number, b: number) => void;
  onSettle: (from?: number, to?: number, amount?: number) => void;
}) {
  const qc = useQueryClient();
  const { name, plainName } = useMembers(group);
  const currency = group.currency;
  const me = group.myMemberId;
  const isAdmin = group.myRole !== 'MEMBER';

  const { data: payments } = useQuery({
    queryKey: ['split-settlements', group.id],
    queryFn: () => splitService.listSettlements(group.id),
    refetchInterval: SPLIT_REFETCH_MS,
  });

  const undo = useMutation({
    mutationFn: (id: number) => splitService.deleteSettlement(group.id, id),
    onSuccess: () => {
      void invalidateGroup(qc, group.id);
      toast.success('Payment removed');
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not remove the payment')),
  });

  if (!balances) return <div className="skeleton h-48 rounded-2xl" />;

  const mine = balances.debts.filter((d) => d.fromMemberId === me || d.toMemberId === me);
  const others = balances.debts.filter((d) => d.fromMemberId !== me && d.toMemberId !== me);
  const totals = [...balances.members].sort((a, b) => Number(b.paid) - Number(a.paid));

  return (
    <div className="space-y-4">
      {/* Your own position, person by person */}
      <section className="card">
        <h3 className="px-4 pb-1 pt-4 text-sm font-semibold text-ink sm:px-5">You</h3>
        {mine.length === 0 ? (
          <div className="flex items-center gap-3 px-4 pb-5 pt-2 sm:px-5">
            <PartyPopper size={20} className="flex-shrink-0 text-income" />
            <p className="text-sm text-ink-muted">You are all settled up. You don't owe anyone, and nobody owes you.</p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {mine.map((d) => {
              const iOwe = d.fromMemberId === me;
              const other = iOwe ? d.toMemberId : d.fromMemberId;
              return (
                <li key={`${d.fromMemberId}-${d.toMemberId}`} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <button onClick={() => onPair(d.fromMemberId, d.toMemberId)} className="flex min-w-0 flex-1 items-center gap-3 text-left" title="See every bill and payment between you">
                    <MemberAvatar name={plainName(other)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-ink">
                        {iOwe ? <>You owe <span className="font-semibold">{plainName(other)}</span></> : <><span className="font-semibold">{plainName(other)}</span> owes you</>}
                      </span>
                      <span className={cn('block text-base font-semibold tabular-nums', iOwe ? 'text-expense' : 'text-income')}>{formatCurrency(d.amount, currency)}</span>
                    </span>
                    <ChevronRight size={16} className="flex-shrink-0 text-gray-400" />
                  </button>
                  <Button variant={iOwe ? 'primary' : 'secondary'} size="sm" onClick={() => onSettle(d.fromMemberId, d.toMemberId, Number(d.amount))} className="flex-shrink-0">
                    {iOwe ? 'Settle up' : 'Got paid'}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {others.length > 0 && (
        <section className="card">
          <h3 className="px-4 pb-1 pt-4 text-sm font-semibold text-ink sm:px-5">Between the others</h3>
          <ul className="divide-y divide-line">
            {others.map((d) => (
              <li key={`${d.fromMemberId}-${d.toMemberId}`}>
                <button onClick={() => onPair(d.fromMemberId, d.toMemberId)} className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm hover:bg-gray-50 sm:px-5">
                  <span className="min-w-0 flex-1 truncate text-ink">
                    <span className="font-medium">{plainName(d.fromMemberId)}</span> owes <span className="font-medium">{plainName(d.toMemberId)}</span>
                  </span>
                  <span className="flex-shrink-0 font-semibold tabular-nums text-ink">{formatCurrency(d.amount, currency)}</span>
                  <ChevronRight size={16} className="flex-shrink-0 text-gray-400" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {totals.length > 0 && (
        <section className="card">
          <div className="flex items-baseline justify-between px-4 pb-2 pt-4 sm:px-5">
            <h3 className="text-sm font-semibold text-ink">What everyone spent</h3>
            <span className="text-xs text-ink-muted">Total {formatCurrency(balances.totalSpent, currency)}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-ink-muted">
                  <th scope="col" className="px-4 py-1.5 text-left font-medium sm:px-5">Person</th>
                  <th scope="col" className="px-2 py-1.5 text-right font-medium">Paid</th>
                  <th scope="col" className="px-4 py-1.5 text-right font-medium sm:px-5">Their cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line border-t border-line">
                {totals.map((t) => (
                  <tr key={t.memberId}>
                    <th scope="row" className={cn('px-4 py-2.5 text-left font-normal text-ink sm:px-5', t.memberId === me && 'font-semibold')}>{name(t.memberId)}</th>
                    <td className="px-2 py-2.5 text-right tabular-nums text-ink">{formatCurrency(t.paid, currency)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-ink sm:px-5">{formatCurrency(t.share, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card">
        <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4 sm:px-5">
          <h3 className="text-sm font-semibold text-ink">Payments</h3>
          <Button variant="secondary" size="sm" onClick={() => onSettle()}>
            <Banknote size={14} /> Record a payment
          </Button>
        </div>
        {!payments?.length ? (
          <p className="px-4 pb-5 text-sm text-ink-muted sm:px-5">No payments recorded yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {payments.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-sm text-ink">
                    <span className="truncate font-medium">{plainName(p.fromMemberId)}</span>
                    <ArrowRight size={13} className="flex-shrink-0 text-ink-muted" />
                    <span className="truncate font-medium">{plainName(p.toMemberId)}</span>
                  </span>
                  <span className="block truncate text-xs text-ink-muted">
                    {dayLabel(p.date)}
                    {p.note && ` · ${p.note}`}
                  </span>
                </span>
                <span className="flex-shrink-0 text-sm font-semibold tabular-nums text-income">{formatCurrency(p.amount, currency)}</span>
                {(p.createdByMemberId === me || isAdmin) && (
                  <button
                    onClick={() => undo.mutate(p.id)}
                    disabled={undo.isPending}
                    className="flex-shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-ink-muted hover:bg-gray-100 hover:text-expense disabled:opacity-50"
                  >
                    Undo
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
