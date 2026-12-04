import { detectBrand } from '../wallet-brands';
import type { CapturedNotification } from './native';

// Decides whether a captured notification is a real payment and pulls out the
// amount, direction and the other party. Plain rules, no AI, nothing sent
// anywhere. Kept free of '@/' imports so scripts/test-payment-parse.ts can run it.

export type CaptureDirection = 'EXPENSE' | 'INCOME';

export interface ParsedPayment {
  amount: number;
  type: CaptureDirection;
  /** Merchant or person, when the text names one */
  counterparty: string | null;
  /** Bank/wallet brand from wallet-brands, matched on the app name or the text */
  brandId: string | null;
}

export const GOOGLE_WALLET_PKG = 'com.google.android.apps.walletnfcrel';

const AMOUNT =
  /(?:\b(?:rs\.?|pkr)\s?([\d,]+(?:\.\d{1,2})?))|(?:\b([\d,]+(?:\.\d{1,2})?)\s?(?:rs|pkr)\b)/gi;
const HAS_AMOUNT = new RegExp(AMOUNT.source, 'i');

// One-time codes, adverts, reminders and failures mention rupees but are not payments
const NOT_A_PAYMENT =
  /\b(otp|one[\s-]?time|verification code|passcode|pin code|offer|win|won|lucky|chance|discount|% off|up\s?to|hurry|limited time|apply now|pre[\s-]?approved|eligible|reward points?|due date|minimum due|bill is due|is due on|will be (?:debited|charged)|request(?:ed)? (?:money|payment)|failed|declined|unsuccessful|reversed)\b/i;

// Strong words decide the direction; when both appear, the earlier one wins.
const CREDIT =
  /\b(received|receive|credited|deposited|you got|refund(?:ed)?|cash\s?back|incoming|added to your|money in|sent you|to your (?:account|a\/c|wallet))\b/i;
const DEBIT = /\b(paid|spent|sent|debited|deducted|purchased?|withdrawn|withdrawal|charged|bought|cash out)\b/i;
// Weak words only count when no strong word is present ("Payment received" is income)
const WEAK_DEBIT = /\b(payment|pay|transferred|transfer)\b/i;

// Amounts right after these words are balances or limits, not the payment
const BALANCE_BEFORE = /(balance|bal\.?|avl\.?|available|limit|remaining)[\s:is]*$/i;

const PARTY = // global: every candidate is tried in order
  /\b(?:at|to|from|by)\s+([A-Za-z0-9][A-Za-z0-9&.'\- ]{1,40}?)(?=\s+(?:on|via|using|with|from|ref|for|at|is|was|has|of|and|in|your|a\/c|account|thru|through)\b|\s*[.,;:(]|\s*\d|\s*$)/gi;

function amounts(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(AMOUNT)) {
    const value = Number((m[1] ?? m[2] ?? '').replace(/,/g, ''));
    if (!Number.isFinite(value) || value <= 0) continue;
    const before = text.slice(Math.max(0, (m.index ?? 0) - 25), m.index);
    if (BALANCE_BEFORE.test(before)) continue;
    out.push(value);
  }
  return out;
}

function firstIndex(re: RegExp, text: string) {
  const m = re.exec(text);
  return m ? m.index : -1;
}

function cleanParty(raw: string): string | null {
  const s = raw.replace(/\s+/g, ' ').trim().replace(/[.\-]+$/, '');
  if (s.length < 2 || /^(your|you|the|a|an|account|a\/c|wallet|card|mobile|number)$/i.test(s)) return null;
  // Masked account, card or phone numbers are not a useful name
  if (/^[x*•\d\s-]+$/i.test(s)) return null;
  return s;
}

export function parsePaymentNotification(
  n: Pick<CapturedNotification, 'pkg' | 'app' | 'title' | 'text'>,
): ParsedPayment | null {
  const text = `${n.title}. ${n.text}`.replace(/\s+/g, ' ').trim();
  if (NOT_A_PAYMENT.test(text)) return null;

  const found = amounts(text);
  if (!found.length) return null;

  const credit = firstIndex(CREDIT, text);
  const debit = firstIndex(DEBIT, text);
  const isGoogleWallet = n.pkg === GOOGLE_WALLET_PKG;

  let type: CaptureDirection;
  if (credit >= 0 && (debit < 0 || credit <= debit)) type = 'INCOME';
  else if (debit >= 0 || WEAK_DEBIT.test(text)) type = 'EXPENSE';
  // Google Wallet tap-to-pay alerts name the shop and the amount with no verb
  else if (isGoogleWallet) type = 'EXPENSE';
  else return null; // a bare amount (e.g. a balance update) is not enough

  let counterparty: string | null = null;
  if (isGoogleWallet && n.title && !HAS_AMOUNT.test(n.title)) counterparty = n.title.trim();
  // First "at/to/from/by <name>" that is a real name ("to your A/C" is skipped)
  for (const m of counterparty ? [] : text.matchAll(PARTY)) {
    counterparty = cleanParty(m[1]);
    if (counterparty) break;
  }

  const brand = detectBrand(n.app) ?? detectBrand(n.title) ?? detectBrand(n.text);

  return { amount: found[0], type, counterparty, brandId: brand?.id ?? null };
}
