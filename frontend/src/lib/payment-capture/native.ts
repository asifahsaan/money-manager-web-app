import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

// Bridge to the Android plugin in
// android/app/src/main/java/com/asifahsaan/moneymanager/capture/.

export interface CapturedNotification {
  id: string;
  pkg: string; // package of the app that posted it, e.g. com.google.android.apps.walletnfcrel
  app: string; // its display name, e.g. "Google Wallet"
  title: string;
  text: string;
  postedAt: number; // ms since epoch
}

interface PaymentNotificationsPlugin {
  getStatus(): Promise<{ granted: boolean; enabled: boolean }>;
  openSettings(): Promise<void>;
  setEnabled(opts: { enabled: boolean }): Promise<void>;
  getPending(): Promise<{ items: CapturedNotification[] }>;
  remove(opts: { ids: string[] }): Promise<void>;
  clear(): Promise<void>;
  addListener(event: 'captured', fn: (item: CapturedNotification) => void): Promise<PluginListenerHandle>;
}

const plugin = registerPlugin<PaymentNotificationsPlugin>('PaymentNotifications');

// Dev only: localStorage.mm_capture_demo = '1' fakes a queue in the browser so
// the review screen can be tried without a phone. Stripped from production builds.
const demo = import.meta.env.DEV && typeof localStorage !== 'undefined' && localStorage.getItem('mm_capture_demo') === '1';
let demoQueue: CapturedNotification[] = demo
  ? [
      { id: 'd1', pkg: 'com.google.android.apps.walletnfcrel', app: 'Google Wallet', title: 'Imtiaz Super Market', text: 'PKR 1,250.00 with Visa •••• 4321', postedAt: Date.now() - 20 * 60e3 },
      { id: 'd2', pkg: 'com.techlogix.mobilinkcustomer', app: 'JazzCash', title: 'Money Sent', text: 'Rs. 500 sent to ALI KHAN 0300xxxx123 successfully.', postedAt: Date.now() - 3 * 3600e3 },
      { id: 'd3', pkg: 'pk.com.telenor.phoenix', app: 'Easypaisa', title: 'Money Received', text: 'You have received Rs. 2,000.00 from SARA AHMED.', postedAt: Date.now() - 26 * 3600e3 },
      { id: 'd4', pkg: 'com.example.promo', app: 'Daraz', title: 'Big offer!', text: 'Get Rs 500 off, limited time', postedAt: Date.now() - 60e3 },
    ]
  : [];

/** Only the Android app can read notifications; the website never sees this. */
export const captureSupported = Capacitor.getPlatform() === 'android' || demo;

const demoCapture = {
  status: async () => ({ granted: true, enabled: true }),
  openSettings: async () => undefined,
  setEnabled: async () => undefined,
  pending: async () => demoQueue,
  remove: async (ids: string[]) => { demoQueue = demoQueue.filter((n) => !ids.includes(n.id)); },
  clear: async () => { demoQueue = []; },
  onCaptured: () => () => undefined,
};

export const paymentCapture = demo ? demoCapture : {
  async status() {
    if (!captureSupported) return { granted: false, enabled: false };
    return plugin.getStatus();
  },
  openSettings: () => (captureSupported ? plugin.openSettings() : Promise.resolve()),
  setEnabled: (enabled: boolean) => (captureSupported ? plugin.setEnabled({ enabled }) : Promise.resolve()),
  async pending(): Promise<CapturedNotification[]> {
    if (!captureSupported) return [];
    return (await plugin.getPending()).items ?? [];
  },
  remove: (ids: string[]) => (captureSupported && ids.length ? plugin.remove({ ids }) : Promise.resolve()),
  clear: () => (captureSupported ? plugin.clear() : Promise.resolve()),
  onCaptured(fn: (item: CapturedNotification) => void): () => void {
    if (!captureSupported) return () => undefined;
    const handle = plugin.addListener('captured', fn);
    return () => void handle.then((h) => h.remove());
  },
};
