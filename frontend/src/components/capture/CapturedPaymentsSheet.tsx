import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { AlertTriangle, BellRing, Check, EyeOff, X } from 'lucide-react';
import type { Category, Wallet } from '@/types';
import { walletService } from '@/services/wallet.service';
import { categoryService } from '@/services/category.service';
import { transactionService } from '@/services/transaction.service';
import { walletBrand } from '@/lib/wallet-brands';
import { invalidateMoneyQueries } from '@/lib/queries';
import { apiErrorMessage } from '@/lib/api-error';
import { cn, formatCurrency } from '@/lib/utils';
import { capturePrefs } from '@/lib/payment-capture/prefs';
import type { CapturedDraft } from '@/lib/payment-capture/use-captured-payments';
import type { CaptureDirection } from '@/lib/payment-capture/parse';

interface Props {
  drafts: CapturedDraft[];
  accountId: number;
  currency: string;
  onDone: (ids: string[]) => Promise<void>;
  onClose: () => void;
}

const inputCls =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-primary-500 focus:outline-none';

/** Parent and subcategories in one list: "Food", "Food › Groceries" */
function flatten(categories: Category[]) {
  return categories.flatMap((c) => [
    { id: c.id, label: c.name },
    ...(c.children ?? []).map((ch) => ({ id: ch.id, label: `${c.name} › ${ch.name}` })),
  ]);
}

function suggestWallet(accountId: number, d: CapturedDraft, wallets: Wallet[]): number | undefined {
  const remembered = capturePrefs.walletFor(accountId, d.notification.pkg);
  if (remembered && wallets.some((w) => w.id === remembered)) return remembered;
  if (d.parsed.brandId) return wallets.find((w) => walletBrand(w)?.id === d.parsed.brandId)?.id;
  return undefined;
}

export function CapturedPaymentsSheet({ drafts, accountId, currency, onDone, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Close once everything has been handled
  useEffect(() => {
    if (drafts.length === 0) onClose();
  }, [drafts.length, onClose]);

  const { data: wallets = [] } = useQuery({
    queryKey: ['wallets', accountId],
    queryFn: () => walletService.list(accountId),
  });

  // Same-day, same-amount transactions already in the app: likely added by hand
  const dates = drafts.map((d) => format(d.notification.postedAt, 'yyyy-MM-dd')).sort();
  const { data: existing } = useQuery({
    queryKey: ['transactions', accountId, 'capture-dupes', dates[0], dates[dates.length - 1]],
    queryFn: () =>
      transactionService.list({ accountId, startDate: dates[0], endDate: dates[dates.length - 1], limit: 1000 }),
    enabled: drafts.length > 0,
  });

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="capture-title"
        className="relative flex max-h-[90vh] w-full flex-col rounded-t-2xl bg-surface-raised shadow-2xl sm:mx-4 sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
            <BellRing size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="capture-title" className="text-base font-semibold text-ink">Detected payments</h2>
            <p className="text-xs text-ink-muted">From your notifications. Check each one, then save or dismiss.</p>
          </div>
          <button onClick={onClose} className="rounded-full p-1.5 hover:bg-gray-100" aria-label="Close">
            <X size={18} className="text-ink-muted" />
          </button>
        </div>

        <ul className="space-y-3 overflow-y-auto px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {drafts.map((d) => (
            <DraftCard
              key={d.notification.id}
              draft={d}
              accountId={accountId}
              currency={currency}
              wallets={wallets.filter((w) => !w.archived)}
              duplicate={(existing?.data ?? []).some(
                (t) =>
                  t.type === d.parsed.type &&
                  Number(t.amount) === d.parsed.amount &&
                  t.date.slice(0, 10) === format(d.notification.postedAt, 'yyyy-MM-dd'),
              )}
              onDone={onDone}
              onIgnoreApp={async () => {
                capturePrefs.ignoreApp(d.notification.pkg, d.notification.app);
                await onDone(drafts.filter((x) => x.notification.pkg === d.notification.pkg).map((x) => x.notification.id));
                toast.success(`Payments from ${d.notification.app} will be ignored`);
              }}
            />
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}

function DraftCard({
  draft, accountId, currency, wallets, duplicate, onDone, onIgnoreApp,
}: {
  draft: CapturedDraft;
  accountId: number;
  currency: string;
  wallets: Wallet[];
  duplicate: boolean;
  onDone: (ids: string[]) => Promise<void>;
  onIgnoreApp: () => void;
}) {
  const qc = useQueryClient();
  const { notification: n, parsed } = draft;
  const [type, setType] = useState<CaptureDirection>(parsed.type);
  const [amount, setAmount] = useState(String(parsed.amount));
  const [description, setDescription] = useState(parsed.counterparty ?? n.app);
  const [walletId, setWalletId] = useState<number | undefined>(undefined);
  const [categoryId, setCategoryId] = useState<number | undefined>(() =>
    capturePrefs.categoryFor(accountId, parsed.type, parsed.counterparty),
  );
  const [saving, setSaving] = useState(false);

  // Wallets load after the card first renders
  useEffect(() => {
    if (walletId === undefined && wallets.length) setWalletId(suggestWallet(accountId, draft, wallets));
  }, [wallets, walletId, accountId, draft]);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories', accountId, type],
    queryFn: () => categoryService.list(accountId, type),
  });
  const categoryOptions = useMemo(() => flatten(categories), [categories]);

  const value = Number(amount);
  const canSave = !saving && walletId !== undefined && Number.isFinite(value) && value > 0;

  const save = async () => {
    if (!canSave || walletId === undefined) return;
    setSaving(true);
    try {
      await transactionService.create({
        accountId,
        type,
        amount: value,
        date: format(n.postedAt, 'yyyy-MM-dd'),
        time: format(n.postedAt, 'HH:mm'),
        description: description.trim() || undefined,
        memo: `Auto-captured from ${n.app}`,
        walletId,
        categoryId,
      });
      capturePrefs.rememberWallet(accountId, n.pkg, walletId);
      capturePrefs.rememberCategory(accountId, type, parsed.counterparty, categoryId);
      await onDone([n.id]);
      void invalidateMoneyQueries(qc);
      toast.success('Transaction saved');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not save. Please try again.'));
      setSaving(false);
    }
  };

  return (
    <li className="rounded-xl border border-line bg-surface p-4">
      {/* Where it came from */}
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-ink-muted">
            {n.app} · {format(n.postedAt, 'd MMM, h:mm a')}
          </p>
          <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted/80">{n.title ? `${n.title} — ${n.text}` : n.text}</p>
        </div>
        <p className={cn('flex-shrink-0 text-base font-bold tabular-nums', type === 'INCOME' ? 'text-income' : 'text-expense')}>
          {type === 'INCOME' ? '+' : '−'}
          {formatCurrency(Number.isFinite(value) ? value : 0, currency)}
        </p>
      </div>

      {duplicate && (
        <p className="mb-3 flex items-center gap-1.5 rounded-lg bg-orange-50 px-2.5 py-1.5 text-xs font-medium text-orange-700">
          <AlertTriangle size={14} /> {type === 'INCOME' ? 'An income' : 'An expense'} of this amount is already saved for this day.
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2 flex rounded-lg bg-gray-100 p-0.5" role="radiogroup" aria-label="Type">
          {(['EXPENSE', 'INCOME'] as const).map((t) => (
            <button
              key={t}
              role="radio"
              aria-checked={type === t}
              onClick={() => {
                setType(t);
                setCategoryId(capturePrefs.categoryFor(accountId, t, parsed.counterparty));
              }}
              className={cn(
                'flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors',
                type === t ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted',
              )}
            >
              {t === 'EXPENSE' ? 'Expense' : 'Income'}
            </button>
          ))}
        </div>

        <label className="col-span-1">
          <span className="mb-1 block text-[11px] font-medium text-ink-muted">Amount</span>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} />
        </label>
        <label className="col-span-1">
          <span className="mb-1 block text-[11px] font-medium text-ink-muted">Wallet</span>
          <select
            value={walletId ?? ''}
            onChange={(e) => setWalletId(e.target.value ? Number(e.target.value) : undefined)}
            className={cn(inputCls, walletId === undefined && 'border-expense/60')}
          >
            <option value="">Choose…</option>
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
        </label>
        <label className="col-span-2">
          <span className="mb-1 block text-[11px] font-medium text-ink-muted">Description</span>
          <input value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
        </label>
        <label className="col-span-2">
          <span className="mb-1 block text-[11px] font-medium text-ink-muted">Category</span>
          <select
            value={categoryId ?? ''}
            onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : undefined)}
            className={inputCls}
          >
            <option value="">No category</option>
            {categoryOptions.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <button
          onClick={onIgnoreApp}
          title={`Stop capturing from ${n.app}`}
          className="flex items-center gap-1 rounded-lg px-2 py-2 text-xs font-medium text-ink-muted hover:bg-gray-100"
        >
          <EyeOff size={14} /> Ignore app
        </button>
        <div className="flex-1" />
        <button
          onClick={() => void onDone([n.id])}
          className="rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:bg-gray-100"
        >
          Dismiss
        </button>
        <button
          onClick={() => void save()}
          disabled={!canSave}
          className="flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          <Check size={15} /> {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </li>
  );
}
