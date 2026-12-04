import { useCallback, useEffect, useMemo, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { captureSupported, paymentCapture, type CapturedNotification } from './native';
import { parsePaymentNotification, type ParsedPayment } from './parse';
import { capturePrefs } from './prefs';

export interface CapturedDraft {
  notification: CapturedNotification;
  parsed: ParsedPayment;
}

/**
 * Payments waiting for review in the Android app. Reads the on-device queue
 * when the app opens or comes back to the front, and live while it is open.
 * Notifications that turn out not to be payments, or come from apps the user
 * ignores, are dropped from the queue straight away.
 */
export function useCapturedPayments() {
  const [items, setItems] = useState<CapturedNotification[]>([]);

  const refresh = useCallback(async () => {
    if (!captureSupported) return;
    try {
      const pending = await paymentCapture.pending();
      const junk = pending.filter((n) => capturePrefs.isIgnored(n.pkg) || !parsePaymentNotification(n));
      if (junk.length) await paymentCapture.remove(junk.map((n) => n.id));
      const junkIds = new Set(junk.map((n) => n.id));
      setItems(pending.filter((n) => !junkIds.has(n.id)));
    } catch {
      // Plugin missing in an older APK build — nothing to show
    }
  }, []);

  useEffect(() => {
    if (!captureSupported) return;
    void refresh();
    const offCaptured = paymentCapture.onCaptured(() => void refresh());
    const resume = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) void refresh();
    });
    return () => {
      offCaptured();
      void resume.then((h) => h.remove());
    };
  }, [refresh]);

  const drafts = useMemo<CapturedDraft[]>(
    () =>
      items
        .map((notification) => ({ notification, parsed: parsePaymentNotification(notification) }))
        .filter((d): d is CapturedDraft => d.parsed !== null)
        .sort((a, b) => b.notification.postedAt - a.notification.postedAt),
    [items],
  );

  /** Remove from the queue after saving or dismissing. */
  const done = useCallback(async (ids: string[]) => {
    setItems((prev) => prev.filter((n) => !ids.includes(n.id)));
    await paymentCapture.remove(ids);
  }, []);

  return { drafts, refresh, done };
}
