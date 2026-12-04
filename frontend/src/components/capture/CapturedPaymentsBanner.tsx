import { useState } from 'react';
import { BellRing, ChevronRight } from 'lucide-react';
import { useCapturedPayments } from '@/lib/payment-capture/use-captured-payments';
import { CapturedPaymentsSheet } from './CapturedPaymentsSheet';

/** "3 payments detected — Review" strip; Android app only, hidden when nothing is waiting. */
export function CapturedPaymentsBanner({ accountId, currency }: { accountId: number; currency: string }) {
  const { drafts, done } = useCapturedPayments();
  const [open, setOpen] = useState(false);

  if (drafts.length === 0) return null;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 border-b border-primary-200 bg-primary-50 px-4 py-2.5 text-left lg:px-6"
      >
        <BellRing size={17} className="flex-shrink-0 text-primary-600" />
        <span className="min-w-0 flex-1 text-sm text-primary-800">
          <span className="font-semibold">
            {drafts.length} payment{drafts.length === 1 ? '' : 's'} detected
          </span>{' '}
          from your notifications
        </span>
        <span className="flex items-center gap-0.5 text-sm font-semibold text-primary-700">
          Review <ChevronRight size={16} />
        </span>
      </button>
      {open && (
        <CapturedPaymentsSheet
          drafts={drafts}
          accountId={accountId}
          currency={currency}
          onDone={done}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
