import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowRight, Banknote, Pencil, Trash2, Zap } from 'lucide-react';
import { splitService } from '@/services/split.service';
import { apiErrorMessage } from '@/lib/api-error';
import { cn, formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import type { SplitExpense, SplitGroupDetail, SplitHistoryEntry } from '@/types/split';
import { categoryOf, dayLabel, invalidateGroup, paisa, parseAmount, stampLabel, timeLabel, todayLocal, useMembers } from '../lib';
import { Sheet, fieldClass, labelClass } from './ui';

/** "⚡ how this moved the balances", one line per pair of people. */
export function BalanceNote({ note }: { note: string | null }) {
  if (!note) return null;
  return (
    <div className="mt-1.5 flex gap-2 rounded-lg bg-primary-50 px-2.5 py-2 text-xs leading-relaxed text-primary-700">
      <Zap size={13} className="mt-0.5 flex-shrink-0" />
      <span className="whitespace-pre-line">{note}</span>
    </div>
  );
}

const ACTION_WORD = { CREATED: 'added this', EDITED: 'edited this', DELETED: 'deleted this' } as const;

/** Who did what to one bill, oldest first. */
function History({ entries, name }: { entries: SplitHistoryEntry[]; name: (id: number) => string }) {
  return (
    <ol className="space-y-3">
      {entries.map((h) => (
        <li key={h.id} className="text-sm">
          <p className="text-ink">
            <span className="font-semibold">{name(h.actorMemberId)}</span> {ACTION_WORD[h.action]}
            <span className="text-ink-muted"> · {stampLabel(h.createdAt)}</span>
          </p>
          {h.action === 'EDITED' && <p className="mt-0.5 text-xs text-ink-muted">{h.summary.replace(/^edited "[^"]*" · /, '')}</p>}
          <BalanceNote note={h.balanceNote} />
        </li>
      ))}
    </ol>
  );
}

/** Everything about one bill: who paid, each person's share, and its history. */
export function BillDetailSheet({ group, expenseId, onEdit, onClose }: {
  group: SplitGroupDetail;
  expenseId: number;
  onEdit: (expense: SplitExpense) => void;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { name } = useMembers(group);
  const [confirming, setConfirming] = useState(false);
  const { data: bill, isLoading } = useQuery({
    queryKey: ['split-expense', group.id, expenseId],
    queryFn: () => splitService.getExpense(group.id, expenseId),
  });

  const remove = useMutation({
    mutationFn: () => splitService.deleteExpense(group.id, expenseId),
    onSuccess: () => {
      void invalidateGroup(qc, group.id);
      toast.success('Bill deleted');
      onClose();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not delete the bill')),
  });

  if (isLoading || !bill) {
    return (
      <Sheet title="Bill" onClose={onClose}>
        <div className="skeleton h-40" />
      </Sheet>
    );
  }

  const currency = group.currency;
  const canDelete = !bill.deleted && (bill.createdByMemberId === group.myMemberId || group.myRole !== 'MEMBER');
  // Each person's total share across the bill's items
  const shares = new Map<number, number>();
  for (const item of bill.items) for (const s of item.shares) shares.set(s.memberId, (shares.get(s.memberId) ?? 0) + Number(s.amount));
  const { label: categoryLabel } = categoryOf(bill.category);

  return (
    <Sheet
      title={bill.title}
      subtitle={`${dayLabel(bill.date)}${bill.time ? ` · ${timeLabel(bill.time)}` : ''}${bill.category ? ` · ${categoryLabel}` : ''}`}
      onClose={onClose}
      busy={remove.isPending}
      footer={
        bill.deleted ? undefined : confirming ? (
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={remove.isPending} className="flex-1">Keep it</Button>
            <Button variant="danger" onClick={() => remove.mutate()} loading={remove.isPending} className="flex-1">Yes, delete</Button>
          </>
        ) : (
          <>
            {canDelete && (
              <Button variant="secondary" onClick={() => setConfirming(true)} className="text-expense">
                <Trash2 size={15} /> Delete
              </Button>
            )}
            <Button onClick={() => onEdit(bill)} className="flex-1">
              <Pencil size={15} /> Edit bill
            </Button>
          </>
        )
      }
    >
      {bill.deleted && <p className="rounded-lg bg-expense-light px-3 py-2 text-sm font-medium text-expense">This bill was deleted. It no longer counts in anyone's balance.</p>}
      {confirming && <p className="rounded-lg bg-expense-light px-3 py-2 text-sm text-expense">Delete this bill for everyone? Balances will change, and the group will see that you deleted it.</p>}

      <div className="flex items-baseline justify-between">
        <span className="text-sm text-ink-muted">Total</span>
        <span className="text-2xl font-semibold tabular-nums tracking-tight text-ink">{formatCurrency(bill.totalAmount, currency)}</span>
      </div>

      <section>
        <h3 className={labelClass}>Paid by</h3>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {bill.payers.map((p) => (
            <li key={p.memberId} className="flex items-center justify-between px-3 py-2 text-sm">
              <span className="text-ink">{name(p.memberId)}</span>
              <span className="font-medium tabular-nums text-ink">{formatCurrency(p.amount, currency)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className={labelClass}>Each person's share</h3>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {[...shares.entries()].map(([memberId, amount]) => (
            <li key={memberId} className="flex items-center justify-between px-3 py-2 text-sm">
              <span className={cn('text-ink', memberId === group.myMemberId && 'font-semibold')}>{name(memberId)}</span>
              <span className="font-medium tabular-nums text-ink">{formatCurrency(amount, currency)}</span>
            </li>
          ))}
        </ul>
      </section>

      {bill.items.length > 1 && (
        <section>
          <h3 className={labelClass}>Items</h3>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {bill.items.map((item) => (
              <li key={item.id} className="px-3 py-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-ink">{item.name}</span>
                  <span className="font-medium tabular-nums text-ink">{formatCurrency(item.amount, currency)}</span>
                </div>
                <p className="mt-0.5 text-xs text-ink-muted">{item.shares.map((s) => name(s.memberId)).join(', ')}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {bill.note && (
        <section>
          <h3 className={labelClass}>Note</h3>
          <p className="text-sm text-ink">{bill.note}</p>
        </section>
      )}

      <section>
        <h3 className={labelClass}>History</h3>
        <History entries={bill.history} name={name} />
      </section>
    </Sheet>
  );
}

/** Record money one person actually gave another. It can settle what is owed, but not more than that. */
export function SettleSheet({ group, from, to, amount, onClose }: {
  group: SplitGroupDetail;
  from?: number;
  to?: number;
  /** What is currently owed in that direction, offered as the amount */
  amount?: number;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { plainName } = useMembers(group);
  const isAdmin = group.myRole !== 'MEMBER';
  const people = [...group.members, ...group.formerMembers];
  const { data: balances } = useQuery({
    queryKey: ['split-balances', group.id],
    queryFn: () => splitService.getBalances(group.id),
  });
  const [fromId, setFromId] = useState<number | ''>(from ?? group.myMemberId);
  const [toId, setToId] = useState<number | ''>(to ?? '');
  const [value, setValue] = useState(amount ? String(amount) : '');
  const [date, setDate] = useState(todayLocal());
  const [note, setNote] = useState('');

  const currency = group.currency;
  const owedBetween = (f: number | '', t: number | '') =>
    f && t && balances ? Number(balances.debts.find((d) => d.fromMemberId === f && d.toMemberId === t)?.amount ?? 0) : 0;
  const owed = owedBetween(fromId, toId);

  // Choosing a different pair offers what that pair actually owes
  const choose = (f: number | '', t: number | '') => {
    setFromId(f);
    setToId(t);
    const next = owedBetween(f, t);
    if (next > 0) setValue(String(next));
  };

  const sum = parseAmount(value);
  const mine = fromId === group.myMemberId || toId === group.myMemberId;
  const problem = !fromId || !toId
    ? 'Choose who paid and who received.'
    : fromId === toId
    ? 'Choose two different people.'
    : !mine && !isAdmin
    ? 'You can only record a payment you made or received.'
    : !balances
    ? 'Checking what is owed…'
    : owed <= 0
    ? `${plainName(fromId)} doesn't owe ${plainName(toId)} anything right now.`
    : !(sum > 0)
    ? 'Enter the amount.'
    : paisa(sum) > paisa(owed)
    ? `That is more than the ${formatCurrency(owed, currency)} owed.`
    : null;

  const save = useMutation({
    mutationFn: () =>
      splitService.createSettlement(group.id, { fromMemberId: Number(fromId), toMemberId: Number(toId), amount: sum, date, note: note.trim() || undefined }),
    onSuccess: () => {
      void invalidateGroup(qc, group.id);
      toast.success('Payment recorded');
      onClose();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not record the payment. Nothing was lost — try again.'), { duration: 6000 }),
  });

  const options = people.map((m) => (
    <option key={m.id} value={m.id}>{m.isMe ? `${m.displayName} (you)` : m.displayName}</option>
  ));

  return (
    <Sheet
      title="Record a payment"
      subtitle="Use this when money actually changed hands. The app does not move any money."
      onClose={onClose}
      busy={save.isPending}
      footer={
        <div className="w-full">
          {problem && <p className="mb-2 text-xs text-ink-muted">{problem}</p>}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose} disabled={save.isPending} className="flex-1">Cancel</Button>
            <Button onClick={() => save.mutate()} disabled={!!problem} loading={save.isPending} className="flex-1">Record payment</Button>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
        <div>
          <label htmlFor="settle-from" className={labelClass}>Paid by</label>
          <select id="settle-from" value={fromId} onChange={(e) => choose(e.target.value ? Number(e.target.value) : '', toId)} className={fieldClass}>
            <option value="">Choose…</option>
            {options}
          </select>
        </div>
        <ArrowRight size={16} className="mb-3.5 text-ink-muted" />
        <div>
          <label htmlFor="settle-to" className={labelClass}>Paid to</label>
          <select id="settle-to" value={toId} onChange={(e) => choose(fromId, e.target.value ? Number(e.target.value) : '')} className={fieldClass}>
            <option value="">Choose…</option>
            {options}
          </select>
        </div>
      </div>
      {owed > 0 && (
        <p className="rounded-lg bg-primary-50 px-3 py-2 text-xs text-primary-700">
          {plainName(Number(fromId))} currently owes {plainName(Number(toId))} <b className="tabular-nums">{formatCurrency(owed, currency)}</b>.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="settle-amount" className={labelClass}>Amount ({currency})</label>
          <input id="settle-amount" type="number" inputMode="decimal" min="0" step="0.01" autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder="0" className={cn(fieldClass, 'text-base font-semibold tabular-nums')} />
        </div>
        <div>
          <label htmlFor="settle-date" className={labelClass}>Date</label>
          <input id="settle-date" type="date" value={date} max={todayLocal()} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
        </div>
      </div>
      <div>
        <label htmlFor="settle-note" className={labelClass}>Note (optional)</label>
        <input id="settle-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} placeholder="e.g. cash, JazzCash" className={fieldClass} />
      </div>
    </Sheet>
  );
}

/** Everything between two people: which bill raised the debt, which payment lowered it. */
export function PairSheet({ group, a, b, onOpenBill, onSettle, onClose }: {
  group: SplitGroupDetail;
  a: number;
  b: number;
  onOpenBill: (expenseId: number) => void;
  onSettle: (from: number, to: number, amount: number) => void;
  onClose: () => void;
}) {
  const { name, plainName } = useMembers(group);
  const { data, isLoading } = useQuery({
    queryKey: ['split-pair', group.id, a, b],
    queryFn: () => splitService.getPairLedger(group.id, a, b),
  });
  const currency = group.currency;
  const net = Number(data?.net ?? 0);
  const [debtor, creditor] = net >= 0 ? [a, b] : [b, a];
  const verb = (id: number) => (id === group.myMemberId ? 'owe' : 'owes');

  return (
    <Sheet
      title={`${plainName(a)} and ${plainName(b)}`}
      subtitle="Every bill and payment between them, newest first."
      onClose={onClose}
      footer={
        net !== 0 ? (
          <Button onClick={() => onSettle(debtor, creditor, Math.abs(net))} className="flex-1">
            <Banknote size={15} /> Record a payment
          </Button>
        ) : undefined
      }
    >
      {isLoading || !data ? (
        <div className="skeleton h-32" />
      ) : (
        <>
          <div className="rounded-xl bg-canvas px-4 py-3 text-center">
            {net === 0 ? (
              <p className="text-sm font-semibold text-ink">All settled up</p>
            ) : (
              <>
                <p className="text-xs text-ink-muted">{name(debtor)} {verb(debtor)} {name(creditor)}</p>
                <p className="mt-0.5 text-2xl font-semibold tabular-nums tracking-tight text-ink">{formatCurrency(Math.abs(net), currency)}</p>
              </>
            )}
          </div>

          {data.entries.length === 0 ? (
            <p className="text-center text-sm text-ink-muted">Nothing between them yet.</p>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {data.entries.map((e) => {
                const amount = Number(e.amount);
                // Positive raised what a owes b
                const [from, to] = amount >= 0 ? [a, b] : [b, a];
                const isBill = e.type === 'EXPENSE';
                const body = (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{isBill ? e.title : `Payment${e.title !== 'Payment' ? ` · ${e.title}` : ''}`}</span>
                      <span className="block text-xs text-ink-muted">
                        {dayLabel(e.date)} · {isBill ? `${name(from)} ${verb(from)} ${name(to)}` : `${name(to)} paid ${name(from)}`}
                      </span>
                    </span>
                    <span className={cn('flex-shrink-0 text-sm font-semibold tabular-nums', isBill ? 'text-ink' : 'text-income')}>
                      {formatCurrency(Math.abs(amount), currency)}
                    </span>
                  </>
                );
                return (
                  <li key={`${e.type}-${e.id}`}>
                    {isBill ? (
                      <button onClick={() => onOpenBill(e.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-gray-50">{body}</button>
                    ) : (
                      <div className="flex items-center gap-3 px-3 py-2.5">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </Sheet>
  );
}
