// Checks the payment-notification parser against sample alerts.
// Run: npm run test:capture
// The samples are written to look like typical Pakistani bank/wallet alerts;
// add a real (anonymised) one here whenever a notification is read wrongly.
import { parsePaymentNotification, GOOGLE_WALLET_PKG } from '../src/lib/payment-capture/parse';

interface Case {
  name: string;
  pkg?: string;
  app: string;
  title: string;
  text: string;
  expect: null | { amount: number; type: 'EXPENSE' | 'INCOME'; counterparty?: string | null; brandId?: string | null };
}

const CASES: Case[] = [
  {
    name: 'Google Wallet tap to pay',
    pkg: GOOGLE_WALLET_PKG,
    app: 'Google Wallet',
    title: 'Imtiaz Super Market',
    text: 'PKR 1,250.00 with Visa •••• 4321',
    expect: { amount: 1250, type: 'EXPENSE', counterparty: 'Imtiaz Super Market' },
  },
  {
    name: 'Google Wallet refund',
    pkg: GOOGLE_WALLET_PKG,
    app: 'Google Wallet',
    title: 'Refund from Daraz',
    text: 'Rs 899 refunded to Mastercard •••• 1111',
    expect: { amount: 899, type: 'INCOME' },
  },
  {
    name: 'JazzCash money sent',
    pkg: 'com.techlogix.mobilinkcustomer',
    app: 'JazzCash',
    title: 'Money Sent',
    text: 'Rs. 500 sent to ALI KHAN 0300xxxx123 successfully. TID 1234567890',
    expect: { amount: 500, type: 'EXPENSE', counterparty: 'ALI KHAN', brandId: 'jazzcash' },
  },
  {
    name: 'Easypaisa money received',
    pkg: 'pk.com.telenor.phoenix',
    app: 'Easypaisa',
    title: 'Money Received',
    text: 'You have received Rs. 2,000.00 from SARA AHMED. Your new balance is Rs. 5,430.00',
    expect: { amount: 2000, type: 'INCOME', counterparty: 'SARA AHMED', brandId: 'easypaisa' },
  },
  {
    name: 'Bank debit with balance after it',
    pkg: 'com.example.bank',
    app: 'Meezan Bank',
    title: 'Transaction Alert',
    text: 'Your A/C 01xx1234 debited PKR 2,500.00 on 05-Dec at KFC GULBERG. Avl Bal PKR 45,000.00',
    expect: { amount: 2500, type: 'EXPENSE', counterparty: 'KFC GULBERG', brandId: 'meezan' },
  },
  {
    name: 'Salary credited',
    pkg: 'com.example.bank',
    app: 'HBL Mobile',
    title: 'Credit Alert',
    text: 'PKR 185,000 credited to your A/C xx5678 from ACME PVT LTD on 01-Dec.',
    expect: { amount: 185000, type: 'INCOME', counterparty: 'ACME PVT LTD', brandId: 'hbl' },
  },
  {
    name: '"Payment received" is income',
    app: 'SadaPay',
    title: 'Payment received',
    text: 'Rs 1,200 from Usman for dinner',
    expect: { amount: 1200, type: 'INCOME', counterparty: 'Usman', brandId: 'sadapay' },
  },
  {
    name: 'Bill payment (weak word only)',
    app: 'JazzCash',
    title: 'Bill Payment',
    text: 'K-Electric bill payment of Rs. 6,400 successful.',
    expect: { amount: 6400, type: 'EXPENSE' },
  },
  {
    name: 'Amount after the currency word',
    app: 'NayaPay',
    title: 'You paid',
    text: '350 PKR at Cafe Aylanto',
    expect: { amount: 350, type: 'EXPENSE', counterparty: 'Cafe Aylanto' },
  },
  // ── Must be ignored ──
  { name: 'OTP', app: 'HBL Mobile', title: 'OTP', text: 'Your OTP for payment of Rs 5,000 is 482913. Do not share.', expect: null },
  { name: 'Offer', app: 'JazzCash', title: 'Special offer!', text: 'Get Rs 100 cashback on your next bill payment. Limited time!', expect: null },
  { name: 'Balance only', app: 'Meezan Bank', title: 'Balance', text: 'Your available balance is PKR 45,000.00', expect: null },
  { name: 'Failed payment', app: 'Easypaisa', title: 'Transaction failed', text: 'Your payment of Rs. 700 failed. Please try again.', expect: null },
  { name: 'Bill reminder', app: 'K-Electric', title: 'Reminder', text: 'Your bill of Rs 6,400 is due on 10-Dec.', expect: null },
  { name: 'Chat message with a number', app: 'WhatsApp', title: 'Ali', text: 'bhai 500 rs bhej do kal tak', expect: null },
];

let failed = 0;
for (const c of CASES) {
  const got = parsePaymentNotification({ pkg: c.pkg ?? 'com.example.app', app: c.app, title: c.title, text: c.text });
  const problems: string[] = [];
  if (c.expect === null) {
    if (got) problems.push(`expected to be ignored, got ${JSON.stringify(got)}`);
  } else if (!got) {
    problems.push('expected a payment, got null');
  } else {
    if (got.amount !== c.expect.amount) problems.push(`amount ${got.amount} ≠ ${c.expect.amount}`);
    if (got.type !== c.expect.type) problems.push(`type ${got.type} ≠ ${c.expect.type}`);
    if (c.expect.counterparty !== undefined && got.counterparty !== c.expect.counterparty)
      problems.push(`counterparty ${JSON.stringify(got.counterparty)} ≠ ${JSON.stringify(c.expect.counterparty)}`);
    if (c.expect.brandId !== undefined && got.brandId !== c.expect.brandId)
      problems.push(`brand ${got.brandId} ≠ ${c.expect.brandId}`);
  }
  if (problems.length) failed++;
  console.log(`${problems.length ? 'FAIL' : 'PASS'}  ${c.name}${problems.length ? '  — ' + problems.join('; ') : ''}`);
}
console.log(`\n${CASES.length - failed}/${CASES.length} passed`);
process.exitCode = failed ? 1 : 0;
