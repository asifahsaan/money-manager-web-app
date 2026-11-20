import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Plus, Trash2 } from 'lucide-react';
import { splitService } from '@/services/split.service';
import { apiErrorMessage } from '@/lib/api-error';
import { cn, formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import type { SplitExpense, SplitExpenseInput, SplitGroupDetail, SplitMember } from '@/types/split';
import { SPLIT_CATEGORIES, invalidateGroup, nowTime, paisa, parseAmount, todayLocal } from '../lib';
import { Sheet, fieldClass, labelClass } from './ui';

interface ItemRow {
  name: string;
  amount: string;
  memberIds: number[];
}

/** Section heading with its step number: what, who paid, how to split. */
function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2.5 flex items-baseline gap-2">
        <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-primary-100 text-[11px] font-bold text-primary-700">{n}</span>
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        {hint && <span className="ml-auto text-xs tabular-nums text-ink-muted">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="grid gap-1 rounded-xl bg-gray-100 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          aria-pressed={value === key}
          className={cn('h-8 rounded-lg text-xs font-semibold transition-colors', value === key ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink')}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Tappable name chips for choosing people. */
function PeopleChips({ people, selected, onToggle }: { people: SplitMember[]; selected: number[]; onToggle: (id: number) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {people.map((m) => {
        const on = selected.includes(m.id);
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => onToggle(m.id)}
            aria-pressed={on}
            className={cn(
              'h-8 rounded-full border px-3 text-xs font-medium transition-colors',
              on ? 'border-primary bg-primary text-white' : 'border-line bg-surface text-ink-muted hover:text-ink',
            )}
          >
            {m.isMe ? 'You' : m.displayName}
          </button>
        );
      })}
    </div>
  );
}

/** "Paid Rs. 4,000 · Short by Rs. 1,000": says at once whether the amounts add up. */
function BalanceBar({ label, have, total, currency }: { label: string; have: number; total: number; currency: string }) {
  if (!(total > 0)) return null;
  const diff = paisa(have) - paisa(total);
  return (
    <div className="mt-2.5 flex items-center justify-between gap-3 rounded-lg bg-canvas px-3 py-2 text-xs">
      <span className="text-ink-muted">
        {label} <b className="tabular-nums text-ink">{formatCurrency(have, currency)}</b>
      </span>
      <span className={cn('font-semibold', diff === 0 ? 'text-income' : 'text-expense')}>
        {diff === 0 ? '✓ Balanced' : diff < 0 ? `Short by ${formatCurrency(-diff / 100, currency)}` : `Over by ${formatCurrency(diff / 100, currency)}`}
      </span>
    </div>
  );
}

const toggle = (list: number[], id: number) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/**
 * Add or edit a bill in three steps on one sheet: what it was, who paid, how
 * it is split. Save stays off until every total matches, and a failed save
 * keeps the sheet open with everything typed.
 */
export function BillSheet({ group, expense, onClose }: { group: SplitGroupDetail; expense?: SplitExpense; onClose: () => void }) {
  const qc = useQueryClient();
  const currency = group.currency;

  // People who can be on this bill: current members, plus anyone already on it who has since left
  const people = useMemo(() => {
    const onBill = new Set(expense ? [...expense.payers, ...expense.items.flatMap((i) => i.shares)].map((x) => x.memberId) : []);
    return [...group.members, ...group.formerMembers.filter((m) => onBill.has(m.id))];
  }, [group, expense]);
  const everyone = group.members.map((m) => m.id);
  const first = expense?.items[0];
  const itemised = !!expense && expense.items.length > 1;

  const [title, setTitle] = useState(expense?.title ?? '');
  const [date, setDate] = useState(expense?.date ?? todayLocal());
  const [time, setTime] = useState(expense ? expense.time ?? '' : nowTime());
  const [category, setCategory] = useState(expense?.category ?? '');
  const [note, setNote] = useState(expense?.note ?? '');

  const [mode, setMode] = useState<'simple' | 'items'>(itemised ? 'items' : 'simple');
  const [amount, setAmount] = useState(expense && !itemised ? String(Number(expense.totalAmount)) : '');
  const [items, setItems] = useState<ItemRow[]>(
    itemised
      ? expense.items.map((i) => ({ name: i.name, amount: String(Number(i.amount)), memberIds: i.shares.map((s) => s.memberId) }))
      : [{ name: '', amount: '', memberIds: everyone }, { name: '', amount: '', memberIds: everyone }],
  );

  const [multiPayer, setMultiPayer] = useState(!!expense && expense.payers.length > 1);
  const [payerId, setPayerId] = useState(expense?.payers[0]?.memberId ?? group.myMemberId);
  const [paid, setPaid] = useState<Record<number, string>>(
    Object.fromEntries((expense?.payers ?? []).map((p) => [p.memberId, String(Number(p.amount))])),
  );

  const [splitMode, setSplitMode] = useState<'EQUAL' | 'EXACT'>(!itemised && first?.splitType === 'EXACT' ? 'EXACT' : 'EQUAL');
  const [among, setAmong] = useState<number[]>(!itemised && first ? first.shares.map((s) => s.memberId) : everyone);
  const [exact, setExact] = useState<Record<number, string>>(
    !itemised && first?.splitType === 'EXACT' ? Object.fromEntries(first.shares.map((s) => [s.memberId, String(Number(s.amount))])) : {},
  );

  const filledItems = items.filter((i) => i.name.trim() || parseAmount(i.amount) > 0);
  const total = mode === 'simple' ? parseAmount(amount) : filledItems.reduce((t, i) => t + parseAmount(i.amount), 0);
  const paidTotal = people.reduce((t, m) => t + parseAmount(paid[m.id] ?? ''), 0);
  const exactTotal = people.reduce((t, m) => t + parseAmount(exact[m.id] ?? ''), 0);

  /** The first thing still wrong, in words; null when the bill can be saved. */
  const problem = ((): string | null => {
    if (!title.trim()) return 'Give the bill a name.';
    if (mode === 'simple') {
      if (!(total > 0)) return 'Enter the amount.';
    } else {
      if (!filledItems.length) return 'Add at least one item.';
      for (const i of filledItems) {
        if (!i.name.trim()) return 'Every item needs a name.';
        if (!(parseAmount(i.amount) > 0)) return `Enter the amount for "${i.name.trim()}".`;
        if (!i.memberIds.length) return `Choose who "${i.name.trim()}" is split between.`;
      }
    }
    if (multiPayer) {
      if (paisa(paidTotal) !== paisa(total)) {
        const gap = paidTotal - total;
        return gap < 0
          ? `Paid amounts are ${formatCurrency(-gap, currency)} short of the bill.`
          : `Paid amounts are ${formatCurrency(gap, currency)} more than the bill.`;
      }
    }
    if (mode === 'simple') {
      if (splitMode === 'EQUAL' && !among.length) return 'Choose who it is split between.';
      if (splitMode === 'EXACT' && paisa(exactTotal) !== paisa(total)) {
        const gap = exactTotal - total;
        return gap < 0
          ? `The shares are ${formatCurrency(-gap, currency)} short of the bill.`
          : `The shares are ${formatCurrency(gap, currency)} more than the bill.`;
      }
    }
    return null;
  })();

  const save = useMutation({
    mutationFn: () => {
      const body: SplitExpenseInput = {
        title: title.trim(),
        date,
        time: time || undefined,
        category: category || undefined,
        note: note.trim() || undefined,
        items:
          mode === 'simple'
            ? [
                splitMode === 'EQUAL'
                  ? { name: title.trim(), amount: total, splitType: 'EQUAL', memberIds: among }
                  : {
                      name: title.trim(),
                      amount: total,
                      splitType: 'EXACT',
                      shares: people.map((m) => ({ memberId: m.id, amount: parseAmount(exact[m.id] ?? '') })).filter((s) => s.amount > 0),
                    },
              ]
            : filledItems.map((i) => ({ name: i.name.trim(), amount: parseAmount(i.amount), splitType: 'EQUAL', memberIds: i.memberIds })),
        payers: multiPayer
          ? people.map((m) => ({ memberId: m.id, amount: parseAmount(paid[m.id] ?? '') })).filter((p) => p.amount > 0)
          : [{ memberId: payerId, amount: total }],
      };
      return expense ? splitService.updateExpense(group.id, expense.id, body) : splitService.createExpense(group.id, body);
    },
    onSuccess: () => {
      void invalidateGroup(qc, group.id);
      toast.success(expense ? 'Bill updated' : 'Bill added');
      onClose();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not save the bill. Nothing was lost — try again.'), { duration: 6000 }),
  });

  const setItem = (index: number, patch: Partial<ItemRow>) => setItems((rows) => rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const each = splitMode === 'EQUAL' && among.length && total > 0 ? total / among.length : 0;

  return (
    <Sheet
      title={expense ? 'Edit bill' : 'Add a bill'}
      subtitle={expense ? 'Everyone in the group will see what you changed.' : undefined}
      onClose={onClose}
      busy={save.isPending}
      footer={
        <div className="w-full">
          {problem && <p className="mb-2 text-xs text-ink-muted">{problem}</p>}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose} disabled={save.isPending} className="flex-1">Cancel</Button>
            <Button onClick={() => save.mutate()} disabled={!!problem} loading={save.isPending} className="flex-1">
              {expense ? 'Save changes' : 'Add bill'}
            </Button>
          </div>
        </div>
      }
    >
      <Step n={1} title="What was it?" hint={total > 0 ? formatCurrency(total, currency) : undefined}>
        <div className="space-y-3">
          <div>
            <label htmlFor="bill-title" className={labelClass}>Name</label>
            <input id="bill-title" autoFocus={!expense} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} placeholder="e.g. Bijli ka bill, Grocery" className={fieldClass} />
          </div>

          <Segmented value={mode} onChange={setMode} options={[['simple', 'One amount'], ['items', 'Item by item']]} />

          {mode === 'simple' ? (
            <div>
              <label htmlFor="bill-amount" className={labelClass}>Amount ({currency})</label>
              <input id="bill-amount" type="number" inputMode="decimal" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className={cn(fieldClass, 'text-base font-semibold tabular-nums')} />
            </div>
          ) : (
            <div className="space-y-2.5">
              {items.map((item, i) => (
                <div key={i} className="rounded-xl border border-line p-2.5">
                  <div className="flex gap-2">
                    <input aria-label={`Item ${i + 1} name`} value={item.name} onChange={(e) => setItem(i, { name: e.target.value })} maxLength={150} placeholder={`Item ${i + 1}`} className={cn(fieldClass, 'h-10 min-w-0 flex-1')} />
                    <input aria-label={`Item ${i + 1} amount`} type="number" inputMode="decimal" min="0" step="0.01" value={item.amount} onChange={(e) => setItem(i, { amount: e.target.value })} placeholder="0" className={cn(fieldClass, 'h-10 w-24 tabular-nums')} />
                    {items.length > 1 && (
                      <button type="button" onClick={() => setItems((rows) => rows.filter((_, x) => x !== i))} aria-label={`Remove item ${i + 1}`} className="flex h-10 w-9 flex-shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-gray-100 hover:text-expense">
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                  <p className="mb-1.5 mt-2 text-[11px] font-medium text-ink-muted">Split between</p>
                  <PeopleChips people={people} selected={item.memberIds} onToggle={(id) => setItem(i, { memberIds: toggle(item.memberIds, id) })} />
                </div>
              ))}
              <button type="button" onClick={() => setItems((rows) => [...rows, { name: '', amount: '', memberIds: everyone }])} className="flex items-center gap-1.5 text-xs font-semibold text-primary-600 hover:underline">
                <Plus size={14} /> Add another item
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="bill-date" className={labelClass}>Date</label>
              <input id="bill-date" type="date" value={date} max={todayLocal()} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
            </div>
            <div>
              <label htmlFor="bill-time" className={labelClass}>Time (optional)</label>
              <input id="bill-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={fieldClass} />
            </div>
          </div>

          <div>
            <p className={labelClass}>Category (optional)</p>
            <div className="flex flex-wrap gap-1.5">
              {SPLIT_CATEGORIES.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCategory(category === key ? '' : key)}
                  aria-pressed={category === key}
                  className={cn(
                    'flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors',
                    category === key ? 'border-primary bg-primary-50 text-primary-700' : 'border-line text-ink-muted hover:text-ink',
                  )}
                >
                  <Icon size={13} /> {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Step>

      <Step n={2} title="Who paid?">
        {!multiPayer ? (
          <PeopleChips people={people} selected={[payerId]} onToggle={setPayerId} />
        ) : (
          <div className="space-y-2">
            {people.map((m) => (
              <div key={m.id} className="flex items-center gap-3">
                <label htmlFor={`paid-${m.id}`} className="min-w-0 flex-1 truncate text-sm text-ink">{m.isMe ? 'You' : m.displayName}</label>
                <input id={`paid-${m.id}`} type="number" inputMode="decimal" min="0" step="0.01" value={paid[m.id] ?? ''} onChange={(e) => setPaid((p) => ({ ...p, [m.id]: e.target.value }))} placeholder="0" className={cn(fieldClass, 'h-10 w-32 tabular-nums')} />
              </div>
            ))}
          </div>
        )}
        {multiPayer && <BalanceBar label="Paid" have={paidTotal} total={total} currency={currency} />}
        <button type="button" onClick={() => setMultiPayer((v) => !v)} className="mt-2.5 text-xs font-semibold text-primary-600 hover:underline">
          {multiPayer ? 'Only one person paid' : 'More than one person paid'}
        </button>
      </Step>

      {mode === 'simple' && (
        <Step
          n={3}
          title="How is it split?"
          hint={splitMode === 'EQUAL' && each > 0 ? `${formatCurrency(Math.round(each * 100) / 100, currency)} each` : undefined}
        >
          <div className="space-y-3">
            <Segmented value={splitMode} onChange={setSplitMode} options={[['EQUAL', 'Equally'], ['EXACT', 'Exact amounts']]} />
            {splitMode === 'EQUAL' ? (
              <>
                <PeopleChips people={people} selected={among} onToggle={(id) => setAmong((a) => toggle(a, id))} />
                <button type="button" onClick={() => setAmong(among.length === people.length ? [] : people.map((m) => m.id))} className="text-xs font-semibold text-primary-600 hover:underline">
                  {among.length === people.length ? 'Clear all' : 'Select everyone'}
                </button>
              </>
            ) : (
              <div className="space-y-2">
                {people.map((m) => (
                  <div key={m.id} className="flex items-center gap-3">
                    <label htmlFor={`share-${m.id}`} className="min-w-0 flex-1 truncate text-sm text-ink">{m.isMe ? 'You' : m.displayName}</label>
                    <input id={`share-${m.id}`} type="number" inputMode="decimal" min="0" step="0.01" value={exact[m.id] ?? ''} onChange={(e) => setExact((x) => ({ ...x, [m.id]: e.target.value }))} placeholder="0" className={cn(fieldClass, 'h-10 w-32 tabular-nums')} />
                  </div>
                ))}
              </div>
            )}
            {splitMode === 'EXACT' && <BalanceBar label="Allocated" have={exactTotal} total={total} currency={currency} />}
          </div>
        </Step>
      )}

      <div>
        <label htmlFor="bill-note" className={labelClass}>Note (optional)</label>
        <input id="bill-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="Anything the others should know" className={fieldClass} />
      </div>
    </Sheet>
  );
}
