import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ChevronRight, Plus, Users } from 'lucide-react';
import { splitService } from '@/services/split.service';
import { useAuthStore } from '@/stores/auth.store';
import { apiErrorMessage } from '@/lib/api-error';
import { cn, formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import type { SplitGroupSummary } from '@/types/split';
import { CURRENCIES, GROUP_ICONS, GroupAvatar, RoleBadge, Sheet, fieldClass, labelClass } from './components/ui';
import { SPLIT_REFETCH_MS } from './constants';

/** Totals kept apart by currency: Rs. and AED must never be added together. */
function totalsByCurrency(groups: SplitGroupSummary[], key: 'owedToYou' | 'youOwe') {
  const totals = new Map<string, number>();
  for (const g of groups) {
    const value = Number(g[key]);
    if (value > 0) totals.set(g.currency, Math.round(((totals.get(g.currency) ?? 0) + value) * 100) / 100);
  }
  return [...totals.entries()];
}

function SummaryCard({ label, lines, tone, fallback }: { label: string; lines: [string, number][]; tone: string; fallback: string }) {
  return (
    <div className="card px-4 py-3.5">
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      {lines.length === 0 ? (
        <p className="mt-1 text-xl font-semibold tabular-nums tracking-tight text-ink">{fallback}</p>
      ) : (
        lines.map(([currency, value]) => (
          <p key={currency} className={cn('mt-1 text-xl font-semibold tabular-nums tracking-tight', tone)}>
            {formatCurrency(value, currency)}
          </p>
        ))
      )}
    </div>
  );
}

export function SplitGroupsPage() {
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const { data: groups, isLoading } = useQuery({
    queryKey: ['split-groups'],
    queryFn: splitService.listGroups,
    refetchInterval: SPLIT_REFETCH_MS,
  });

  const owed = useMemo(() => totalsByCurrency(groups ?? [], 'owedToYou'), [groups]);
  const owe = useMemo(() => totalsByCurrency(groups ?? [], 'youOwe'), [groups]);

  // One group: go straight to its bill form. Several: ask which one first.
  const addBill = () => {
    if (groups?.length === 1) navigate(`/split/${groups[0].id}?add=1`);
    else setChoosing(true);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">Split</h2>
          <p className="text-sm text-ink-muted">Share bills with family or friends and see who owes whom.</p>
        </div>
        {!!groups?.length && (
          <div className="flex gap-2">
            <Button onClick={addBill}>
              <Plus size={16} strokeWidth={2.5} /> Add bill
            </Button>
            <Button variant="secondary" onClick={() => setCreating(true)}>New group</Button>
          </div>
        )}
      </div>

      {!!groups?.length && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <SummaryCard label="You are owed" lines={owed} tone="text-income" fallback={formatCurrency(0, groups[0].currency)} />
          <SummaryCard label="You owe" lines={owe} tone="text-expense" fallback={formatCurrency(0, groups[0].currency)} />
          <div className="card col-span-2 px-4 py-3.5 sm:col-span-1">
            <p className="text-xs font-medium text-ink-muted">Your groups</p>
            <p className="mt-1 text-xl font-semibold tabular-nums tracking-tight text-ink">{groups.length}</p>
          </div>
        </div>
      )}

      {isLoading && (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="skeleton h-[76px] rounded-2xl" />
          ))}
        </div>
      )}

      {groups?.length === 0 && (
        <div className="card flex flex-col items-center px-6 py-12 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
            <Users size={26} />
          </span>
          <h3 className="mt-4 text-base font-semibold text-ink">No groups yet</h3>
          <p className="mt-1 max-w-xs text-sm leading-relaxed text-ink-muted">
            Make a group for your home or a trip, add the people in it, and split what you spend together.
          </p>
          <Button onClick={() => setCreating(true)} size="lg" className="mt-5">
            <Plus size={16} strokeWidth={2.5} /> Create a group
          </Button>
        </div>
      )}

      {!!groups?.length && (
        <ul className="space-y-3">
          {groups.map((g) => (
            <li key={g.id}>
              <Link to={`/split/${g.id}`} className="card flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:border-primary-300">
                <GroupAvatar name={g.name} icon={g.icon} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[15px] font-semibold text-ink">{g.name}</span>
                    <RoleBadge role={g.myRole} />
                  </span>
                  <span className="mt-0.5 block text-xs text-ink-muted">
                    {g.memberCount} {g.memberCount === 1 ? 'member' : 'members'} · {g.currency}
                    {g.unread > 0 && <span className="font-semibold text-primary-600"> · {g.unread} new</span>}
                  </span>
                </span>
                <GroupBalance youOwe={Number(g.youOwe)} owedToYou={Number(g.owedToYou)} currency={g.currency} />
                <ChevronRight size={18} className="flex-shrink-0 text-gray-400" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {creating && <CreateGroupSheet onClose={() => setCreating(false)} />}
      {choosing && groups && (
        <Sheet title="Which group is this bill for?" onClose={() => setChoosing(false)}>
          <ul className="-mx-2 space-y-1">
            {groups.map((g) => (
              <li key={g.id}>
                <button
                  onClick={() => navigate(`/split/${g.id}?add=1`)}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-gray-100"
                >
                  <GroupAvatar name={g.name} icon={g.icon} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{g.name}</span>
                    <span className="block text-xs text-ink-muted">{g.memberCount} members · {g.currency}</span>
                  </span>
                  <ChevronRight size={16} className="text-gray-400" />
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </div>
  );
}

/** The one number that matters on a group card, with a word saying which way it goes. */
function GroupBalance({ youOwe, owedToYou, currency }: { youOwe: number; owedToYou: number; currency: string }) {
  if (youOwe === 0 && owedToYou === 0) {
    return <span className="flex-shrink-0 rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-semibold text-ink-muted">Settled ✓</span>;
  }
  const lines = [
    youOwe > 0 && { label: 'You owe', value: youOwe, tone: 'text-expense' },
    owedToYou > 0 && { label: 'You are owed', value: owedToYou, tone: 'text-income' },
  ].filter((x): x is { label: string; value: number; tone: string } => !!x);
  return (
    <span className="flex-shrink-0 text-right">
      {lines.map((l) => (
        <span key={l.label} className="block leading-tight">
          <span className="block text-[11px] text-ink-muted">{l.label}</span>
          <span className={cn('block text-sm font-semibold tabular-nums', l.tone)}>{formatCurrency(l.value, currency)}</span>
        </span>
      ))}
    </span>
  );
}

function CreateGroupSheet({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState(GROUP_ICONS[0]);
  const [currency, setCurrency] = useState(user?.defaultCurrency ?? 'Rs.');
  const [displayName, setDisplayName] = useState(user?.name ?? '');

  const create = useMutation({
    mutationFn: () => splitService.createGroup({ name: name.trim(), currency, icon, displayName: displayName.trim() || undefined }),
    onSuccess: (group) => {
      void qc.invalidateQueries({ queryKey: ['split-groups'] });
      toast.success(`${group.name} created`);
      navigate(`/split/${group.id}`);
    },
    // The sheet stays open with what was typed, so nothing is lost on a failed save
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not create the group')),
  });

  const ready = name.trim().length > 0 && !create.isPending;

  return (
    <Sheet
      title="New group"
      subtitle="You can add people after it is created."
      onClose={onClose}
      busy={create.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={create.isPending} className="flex-1">
            Cancel
          </Button>
          <Button onClick={() => create.mutate()} disabled={!ready} loading={create.isPending} className="flex-1">
            Create group
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) create.mutate();
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="split-group-name" className={labelClass}>Group name</label>
          <input
            id="split-group-name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            placeholder="e.g. Ghar, Umrah trip"
            className={fieldClass}
          />
        </div>
        <div>
          <p className={labelClass}>Icon</p>
          <div className="flex flex-wrap gap-1.5">
            {GROUP_ICONS.map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIcon(i)}
                aria-pressed={icon === i}
                aria-label={`Icon ${i}`}
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-xl border text-xl transition-colors',
                  icon === i ? 'border-primary bg-primary-50' : 'border-line hover:bg-gray-100',
                )}
              >
                {i}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <div>
            <label htmlFor="split-my-name" className={labelClass}>Your name in this group</label>
            <input
              id="split-my-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={100}
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="split-currency" className={labelClass}>Currency</label>
            <select id="split-currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className={fieldClass}>
              {(CURRENCIES.includes(currency) ? CURRENCIES : [currency, ...CURRENCIES]).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        {/* Lets Enter submit the form */}
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  );
}
