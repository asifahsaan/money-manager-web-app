import { Capacitor } from '@capacitor/core';
import { userService, type HomeScreen } from '@/services/user.service';

// Where a signed-in user lands. The choice lives on the server (it follows the
// user to every device); this is the copy the router reads without waiting.
const HOME_KEY = 'mm_home';
// An invite link opened before signing in: remembered across login/register.
const INVITE_KEY = 'mm_pending_invite';

const PUBLIC_URL = 'https://money-manager-web-app.vercel.app';

export function cachedHome(): HomeScreen {
  return localStorage.getItem(HOME_KEY) === 'split' ? 'split' : 'overview';
}

export function cacheHome(home: HomeScreen): void {
  localStorage.setItem(HOME_KEY, home);
}

export function homePath(): string {
  return cachedHome() === 'split' ? '/split' : '/overview';
}

/** Refreshes the cached choice from the server; keeps the old one if that fails. */
export async function loadHomePreference(token?: string): Promise<void> {
  try {
    cacheHome((await userService.getPreferences(token)).homeScreen);
  } catch {
    // offline or server asleep: the cached value still applies
  }
}

export async function saveHomePreference(home: HomeScreen): Promise<void> {
  await userService.updatePreferences({ homeScreen: home });
  cacheHome(home);
}

export function pendingInvite(): string | null {
  return localStorage.getItem(INVITE_KEY);
}

export function setPendingInvite(code: string): void {
  localStorage.setItem(INVITE_KEY, code);
}

export function clearPendingInvite(): void {
  localStorage.removeItem(INVITE_KEY);
}

/** Right after signing in: finish joining a group if that is why they came, else their start screen. */
export function postAuthPath(): string {
  const code = pendingInvite();
  return code ? `/join/${encodeURIComponent(code)}` : homePath();
}

/** A link others can open. Inside the Android app the page origin is not a real address. */
export function inviteUrl(code: string): string {
  const origin = Capacitor.isNativePlatform() ? PUBLIC_URL : window.location.origin;
  return `${origin}/join/${encodeURIComponent(code)}`;
}
