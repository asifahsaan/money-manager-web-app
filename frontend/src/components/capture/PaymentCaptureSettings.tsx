import { useCallback, useEffect, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import toast from 'react-hot-toast';
import { BellRing, CheckCircle2, ExternalLink, Smartphone } from 'lucide-react';
import { captureSupported, paymentCapture } from '@/lib/payment-capture/native';
import { capturePrefs } from '@/lib/payment-capture/prefs';
import { cn } from '@/lib/utils';

const card = 'bg-white rounded-xl border border-gray-200 p-4';

export function PaymentCaptureSettings() {
  const [status, setStatus] = useState<{ granted: boolean; enabled: boolean } | null>(null);
  const [ignored, setIgnored] = useState(() => capturePrefs.ignoredApps());
  const [showHelp, setShowHelp] = useState(false);

  const load = useCallback(() => {
    paymentCapture.status().then(setStatus).catch(() => setStatus(null));
  }, []);

  // The user grants access in Android settings, then comes back
  useEffect(() => {
    if (!captureSupported) return;
    load();
    const sub = CapacitorApp.addListener('appStateChange', ({ isActive }) => isActive && load());
    return () => void sub.then((h) => h.remove());
  }, [load]);

  const header = (
    <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
      <BellRing size={16} /> Auto-capture payments
    </div>
  );

  if (!captureSupported) {
    return (
      <section className={card}>
        {header}
        <p className="mt-1 text-xs text-gray-500">
          In the Android app, Money Manager can read payment notifications from Google Wallet, JazzCash,
          Easypaisa and bank apps and turn them into transactions for you to confirm.
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-gray-600">
          <Smartphone size={14} /> Available in the Android app only.
        </p>
      </section>
    );
  }

  const granted = !!status?.granted;
  const enabled = status?.enabled ?? true;

  return (
    <section className={cn(card, 'space-y-3')}>
      <div className="flex items-start justify-between gap-3">
        <div>
          {header}
          <p className="mt-1 text-xs text-gray-500">
            Reads payment notifications (Google Wallet, JazzCash, Easypaisa, banks) on this phone and asks you
            to confirm each one. Notifications never leave your phone unless you save them.
          </p>
        </div>
        {granted && (
          <label className="flex flex-shrink-0 cursor-pointer items-center gap-2 text-xs font-medium text-gray-600">
            <input
              type="checkbox"
              checked={enabled}
              onChange={async (e) => {
                await paymentCapture.setEnabled(e.target.checked);
                load();
                toast.success(e.target.checked ? 'Auto-capture on' : 'Auto-capture paused');
              }}
              className="h-4 w-4 accent-primary-600"
            />
            On
          </label>
        )}
      </div>

      {granted ? (
        <p className="flex items-center gap-1.5 text-xs font-medium text-income">
          <CheckCircle2 size={14} /> Notification access is on{enabled ? '' : ' — capturing is paused'}.
        </p>
      ) : (
        <div className="space-y-2">
          <button
            onClick={() => void paymentCapture.openSettings()}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2.5 text-sm font-semibold text-white"
          >
            Turn on notification access <ExternalLink size={14} />
          </button>
          <p className="text-xs text-gray-500">
            In the list that opens, find <b>Money Manager</b> and switch it on.
          </p>
          <button onClick={() => setShowHelp((v) => !v)} className="text-xs font-semibold text-primary-600">
            {showHelp ? 'Hide help' : 'Switch is greyed out?'}
          </button>
          {showHelp && (
            <ol className="list-decimal space-y-1 rounded-lg bg-gray-50 p-3 pl-7 text-xs text-gray-600">
              <li>Android 13 and newer blocks this for apps installed from an APK file.</li>
              <li>Open phone <b>Settings → Apps → Money Manager</b>.</li>
              <li>Tap <b>⋮</b> (top right) → <b>Allow restricted settings</b>, and confirm.</li>
              <li>Come back here and tap “Turn on notification access” again.</li>
            </ol>
          )}
        </div>
      )}

      {ignored.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium text-gray-600">Ignored apps</p>
          <ul className="space-y-1">
            {ignored.map((a) => (
              <li key={a.pkg} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-1.5 text-xs">
                <span className="truncate text-gray-700">{a.app}</span>
                <button
                  onClick={() => {
                    capturePrefs.unignoreApp(a.pkg);
                    setIgnored(capturePrefs.ignoredApps());
                  }}
                  className="font-semibold text-primary-600"
                >
                  Capture again
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-gray-100 pt-2">
        <button
          onClick={() => {
            capturePrefs.forgetLearned();
            toast.success('Saved wallet and category choices cleared');
          }}
          className="text-xs font-medium text-gray-500 hover:text-gray-700"
        >
          Forget learned wallets & categories
        </button>
        {granted && (
          <button
            onClick={() => void paymentCapture.openSettings()}
            className="text-xs font-medium text-gray-500 hover:text-gray-700"
          >
            Turn off notification access
          </button>
        )}
      </div>
    </section>
  );
}
