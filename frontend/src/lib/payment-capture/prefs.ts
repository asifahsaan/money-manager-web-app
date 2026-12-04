// What the app learns while the user reviews captured payments, kept on this
// device only: which wallet each app's payments go to, which category each
// merchant usually gets, and apps the user chose to ignore.

const KEY = 'mm_capture_prefs';

interface CapturePrefs {
  ignoredApps: { pkg: string; app: string }[];
  /** `${accountId}:${pkg}` → walletId */
  appWallet: Record<string, number>;
  /** `${accountId}:${type}:${merchant lowercased}` → categoryId */
  merchantCategory: Record<string, number>;
}

function read(): CapturePrefs {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<CapturePrefs>;
    return { ignoredApps: p.ignoredApps ?? [], appWallet: p.appWallet ?? {}, merchantCategory: p.merchantCategory ?? {} };
  } catch {
    return { ignoredApps: [], appWallet: {}, merchantCategory: {} };
  }
}

function write(p: CapturePrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // storage unavailable — the app just won't remember
  }
}

const merchantKey = (accountId: number, type: string, merchant: string) =>
  `${accountId}:${type}:${merchant.trim().toLowerCase()}`;

export const capturePrefs = {
  ignoredApps: () => read().ignoredApps,
  isIgnored: (pkg: string) => read().ignoredApps.some((a) => a.pkg === pkg),
  ignoreApp(pkg: string, app: string) {
    const p = read();
    if (!p.ignoredApps.some((a) => a.pkg === pkg)) p.ignoredApps.push({ pkg, app });
    write(p);
  },
  unignoreApp(pkg: string) {
    const p = read();
    p.ignoredApps = p.ignoredApps.filter((a) => a.pkg !== pkg);
    write(p);
  },

  walletFor: (accountId: number, pkg: string): number | undefined => read().appWallet[`${accountId}:${pkg}`],
  rememberWallet(accountId: number, pkg: string, walletId: number) {
    const p = read();
    p.appWallet[`${accountId}:${pkg}`] = walletId;
    write(p);
  },

  categoryFor: (accountId: number, type: string, merchant: string | null): number | undefined =>
    merchant ? read().merchantCategory[merchantKey(accountId, type, merchant)] : undefined,
  rememberCategory(accountId: number, type: string, merchant: string | null, categoryId: number | undefined) {
    if (!merchant || !categoryId) return;
    const p = read();
    p.merchantCategory[merchantKey(accountId, type, merchant)] = categoryId;
    write(p);
  },

  /** Forget wallet and category choices (Settings → Auto-capture → Reset). */
  forgetLearned() {
    const p = read();
    write({ ...p, appWallet: {}, merchantCategory: {} });
  },
};
