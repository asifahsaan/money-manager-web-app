import { endOfYear, format, parseISO, startOfYear } from 'date-fns';
import { Budget } from '@/types';
import { formatCurrency } from '@/lib/utils';
import { resolveIcon } from '@/lib/category-icons';

const barColor = (pct: number) => (pct >= 100 ? '#EF4444' : pct >= 80 ? '#F59E0B' : '#10B981');
const day = (iso: string) => iso.substring(0, 10);

/** Budgets whose dates fall in the given year, even partly. */
export function budgetsInYear(budgets: Budget[], year: number): Budget[] {
  const first = format(startOfYear(new Date(year, 0, 1)), 'yyyy-MM-dd');
  const last = format(endOfYear(new Date(year, 0, 1)), 'yyyy-MM-dd');
  return budgets.filter((b) => day(b.startDate) <= last && day(b.endDate) >= first);
}

function Meter({ spent, limit, currency }: { spent: number; limit: number; currency: string }) {
  const pct = limit > 0 ? (spent / limit) * 100 : 0;
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-baseline justify-between gap-2 text-xs tabular-nums">
        <span className="text-ink">
          <b className="font-bold">{formatCurrency(spent, currency)}</b>
          <span className="text-ink-muted"> of {formatCurrency(limit, currency)}</span>
        </span>
        <span className="font-semibold" style={{ color: barColor(pct) }}>{pct.toFixed(2)}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
        <div className="h-1.5 rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: barColor(pct) }} />
      </div>
    </div>
  );
}

/**
 * The whole year's budgets at a glance: month by month, and category by
 * category. A budget counts in the month it starts (a custom period that
 * runs over several months is listed once, in its first month).
 */
export function BudgetYearView({ budgets, year, currency, onPickMonth }: {
  budgets: Budget[];
  /** Already limited to this year */
  year: number;
  currency: string;
  onPickMonth: (month: Date) => void;
}) {
  const yearStart = format(startOfYear(new Date(year, 0, 1)), 'yyyy-MM-dd');

  const months = Array.from({ length: 12 }, (_, m) => {
    const list = budgets.filter((b) => {
      const start = day(b.startDate) < yearStart ? yearStart : day(b.startDate);
      return parseISO(start).getMonth() === m;
    });
    return { m, list, limit: list.reduce((t, b) => t + Number(b.amount), 0), spent: list.reduce((t, b) => t + b.spent, 0) };
  }).filter((x) => x.list.length > 0);

  const categories = [...budgets.reduce((map, b) => {
    const row = map.get(b.categoryId) ?? { budget: b, count: 0, limit: 0, spent: 0 };
    row.count += 1;
    row.limit += Number(b.amount);
    row.spent += b.spent;
    return map.set(b.categoryId, row);
  }, new Map<number, { budget: Budget; count: number; limit: number; spent: number }>()).values()]
    .sort((a, b) => b.spent / (b.limit || 1) - a.spent / (a.limit || 1));

  return (
    <div className="space-y-4">
      <section>
        <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">Month by month</h3>
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-line bg-surface">
          {months.map(({ m, list, limit, spent }) => (
            <li key={m}>
              <button
                type="button"
                onClick={() => onPickMonth(new Date(year, m, 1))}
                title={`Open ${format(new Date(year, m, 1), 'MMMM yyyy')}`}
                className="grid w-full grid-cols-[88px_1fr] items-center gap-3 px-4 py-2.5 text-left hover:bg-primary-50/40 sm:grid-cols-[120px_1fr]"
              >
                <span>
                  <span className="block text-sm font-semibold text-ink">{format(new Date(year, m, 1), 'MMMM')}</span>
                  <span className="block text-[11px] text-ink-muted">{list.length} budget{list.length === 1 ? '' : 's'}</span>
                </span>
                <Meter spent={spent} limit={limit} currency={currency} />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">By category, whole year</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {categories.map(({ budget: b, count, limit, spent }) => {
            const Icon = resolveIcon(b.category.icon);
            return (
              <div key={b.categoryId} className="card flex flex-col gap-2.5 p-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: b.category.color ?? '#6366F1' }}>
                    <Icon size={15} color="white" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{b.category.name}</p>
                    <p className="text-[11px] text-ink-muted">{count} budget{count === 1 ? '' : 's'} in {year}</p>
                  </div>
                </div>
                <Meter spent={spent} limit={limit} currency={currency} />
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
