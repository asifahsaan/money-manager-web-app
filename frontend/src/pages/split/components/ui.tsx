import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SplitRole } from '@/types/split';

export const CURRENCIES = ['Rs.', '$', '€', '£', '₹', '¥', 'AED', 'SAR'];

export const fieldClass =
  'h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-gray-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30';
export const labelClass = 'mb-1.5 block text-xs font-medium text-ink-muted';

export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '?'
  );
}

/** Round badge with the person's initials; dashed when they haven't joined yet. */
export function MemberAvatar({ name, me = false, pending = false, size = 40 }: { name: string; me?: boolean; pending?: boolean; size?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      className={cn(
        'flex flex-shrink-0 items-center justify-center rounded-full font-semibold',
        me ? 'bg-primary text-white' : 'bg-primary-100 text-primary-700',
        pending && 'border border-dashed border-gray-300 bg-transparent text-ink-muted',
      )}
    >
      {initials(name)}
    </span>
  );
}

export const GROUP_ICONS = ['🏡', '✈️', '🍕', '🛍️', '🎉', '💼', '🏖️', '🚗', '🎓'];

/** A group's emoji on a soft tile, or its initials when it has none. */
export function GroupAvatar({ name, icon, size = 48 }: { name: string; icon: string | null; size?: number }) {
  if (!icon) return <MemberAvatar name={name} size={size} />;
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.5 }}
      className="flex flex-shrink-0 items-center justify-center rounded-2xl bg-primary-50"
    >
      {icon}
    </span>
  );
}

export function RoleBadge({ role }: { role: SplitRole }) {
  if (role === 'MEMBER') return null;
  return (
    <span
      className={cn(
        'rounded-full px-2 py-0.5 text-[11px] font-semibold',
        role === 'OWNER' ? 'bg-primary-100 text-primary-700' : 'bg-gray-100 text-ink-muted',
      )}
    >
      {role === 'OWNER' ? 'Owner' : 'Admin'}
    </span>
  );
}

/** Bottom sheet on phones, centred dialog on larger screens. */
export function Sheet({ title, subtitle, onClose, busy = false, children, footer }: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  /** While saving, the sheet can't be dismissed */
  busy?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/50" onClick={() => !busy && onClose()} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-surface-raised shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-ink">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-ink-muted">{subtitle}</p>}
          </div>
          <button onClick={onClose} disabled={busy} aria-label="Close" className="rounded-full p-1 hover:bg-gray-100">
            <X size={18} className="text-ink-muted" />
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div
            className="flex gap-2 border-t border-line px-5 py-3"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
