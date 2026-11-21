#!/usr/bin/env node
// Demo data for showing Money Manager to clients without showing real data.
//
// Everything here is invented: a made-up person (Adeel Rauf), his made-up
// family and friends, made-up banks balances and bills. Nothing is read from
// any real account.
//
// It fills the app THROUGH ITS OWN API (not straight into the database), so
// wallet balances, debts, the activity log and the split ledger are produced
// by the app's real rules and always add up.
//
//   node scripts/demo/seed-demo.mjs --api http://localhost:3001/api
//
// Run it only against an EMPTY demo backend/database (a local one, or a
// separate demo deployment). It refuses the real production host, and any
// non-local host needs --allow-remote.

import { parseArgs } from 'node:util';
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CREDENTIALS_FILE = join(HERE, '..', '..', 'demo-credentials.txt'); // *.txt is git-ignored

const { values: opts } = parseArgs({
  options: {
    api: { type: 'string', default: 'http://localhost:3001/api' },
    password: { type: 'string' },
    'allow-remote': { type: 'boolean', default: false },
    help: { type: 'boolean', default: false },
  },
});

const die = (message) => {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
};

if (opts.help) {
  console.log('Usage: node scripts/demo/seed-demo.mjs [--api URL] [--password TEXT] [--allow-remote]');
  process.exit(0);
}

// ── Safety: never fill the real application ─────────────────────────────────
const PRODUCTION_HOSTS = ['money-manager-backend-6wce.onrender.com'];
const BASE = opts.api.replace(/\/$/, '');
let host;
try {
  host = new URL(BASE).hostname;
} catch {
  die(`"${opts.api}" is not a valid URL`);
}
if (PRODUCTION_HOSTS.includes(host)) die(`${host} is the real application. The demo data must never be added there.`);
if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host) && !opts['allow-remote']) {
  die(`${host} is not a local address. If it is a separate DEMO backend with its own empty database, run again with --allow-remote.`);
}

// ── HTTP, paced to stay under the API's 300-requests-a-minute limit ─────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastCall = 0;
async function http(method, path, { token, body, form } = {}) {
  for (let attempt = 0; ; attempt++) {
    const wait = Math.max(0, lastCall + 230 - Date.now());
    if (wait) await sleep(wait);
    lastCall = Date.now();

    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let payload;
    if (form) payload = form;
    else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(BASE + path, { method, headers, body: payload });
    let json = null;
    try {
      json = await res.json();
    } catch {
      /* no body */
    }
    if (res.status === 429) {
      if (path.startsWith('/auth/')) die('The server limits sign-ups to 5 an hour and logins to 10 per 15 minutes. Restart the backend, or wait, then run again.');
      if (attempt < 6) {
        console.log('  … server asked us to slow down, waiting 20s');
        await sleep(20_000);
        continue;
      }
    }
    if (!res.ok) {
      const message = Array.isArray(json?.message) ? json.message.join('; ') : json?.message;
      const error = new Error(`${method} ${path} → ${res.status} ${message ?? ''}`.trim());
      error.status = res.status;
      throw error;
    }
    return json?.data;
  }
}
const get = (path, token) => http('GET', path, { token });
const post = (path, body, token) => http('POST', path, { token, body: body ?? {} });
const patch = (path, body, token) => http('PATCH', path, { token, body });
const del = (path, token) => http('DELETE', path, { token });

// ── Dates (all relative to today, so the demo always looks current) ─────────
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TODAY = new Date();
TODAY.setHours(12, 0, 0, 0);
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const daysAgo = (n) => ymd(addDays(TODAY, -n));
const inDays = (n) => ymd(addDays(TODAY, n));
/** Day `day` of the month that is `back` months ago (negative = future months). */
function monthDay(back, day) {
  const first = new Date(TODAY.getFullYear(), TODAY.getMonth() - back, 1, 12);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(day, last), 12);
}
const monthRange = (back) => [ymd(monthDay(back, 1)), ymd(monthDay(back, 31))];

// ── A repeatable pseudo-random source, so every run tells the same story ────
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261121);
const between = (lo, hi, step = 50) => Math.round((lo + rand() * (hi - lo)) / step) * step;
const pick = (list) => list[Math.floor(rand() * list.length)];
const randomTime = () => `${pad(8 + Math.floor(rand() * 14))}:${pad(Math.floor(rand() * 12) * 5)}`;

// ── Problems are reported, not fatal: the rest of the demo still gets built ─
const problems = [];
async function safe(label, fn) {
  try {
    return await fn();
  } catch (err) {
    problems.push(`${label}: ${err.message}`);
    console.log(`  ✖ ${label}: ${err.message}`);
    return undefined;
  }
}
const step = (text) => console.log(`\n▸ ${text}`);

// ── A believable receipt photo, drawn in code (no image files needed) ───────
function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function receiptPng(accent) {
  const W = 260;
  const H = 340;
  const rows = [];
  const paper = [250, 248, 242];
  const draw = Array.from({ length: H }, () => Array.from({ length: W }, () => paper));
  const rect = (x, y, w, h, color) => {
    for (let j = y; j < Math.min(H, y + h); j++) for (let i = x; i < Math.min(W, x + w); i++) draw[j][i] = color;
  };
  rect(0, 0, W, 36, accent);
  rect(90, 12, 80, 8, [255, 255, 255]);
  for (let y = 52; y < H - 90; y += 14) {
    rect(18, y, 40 + Math.floor(rand() * 120), 5, [150, 150, 150]);
    rect(W - 18 - 34, y, 34, 5, [110, 110, 110]);
  }
  rect(18, H - 70, W - 36, 2, [90, 90, 90]);
  rect(18, H - 54, 70, 8, [60, 60, 60]);
  rect(W - 18 - 70, H - 54, 70, 8, accent);
  for (const row of draw) rows.push(Buffer.concat([Buffer.from([0]), Buffer.from(row.flat())]));
  const header = Buffer.alloc(13);
  header.writeUInt32BE(W, 0);
  header.writeUInt32BE(H, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(Buffer.concat(rows))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ── The people ──────────────────────────────────────────────────────────────
const PASSWORD = opts.password ?? `Demo-${randomBytes(4).toString('hex')}!`;
const PEOPLE = {
  adeel: { name: 'Adeel Rauf', email: 'adeel.rauf@example.com' },
  danish: { name: 'Danish Rauf', email: 'danish.rauf@example.com' },
  bilal: { name: 'Bilal Rauf', email: 'bilal.rauf@example.com' },
  asad: { name: 'Asad Rauf', email: 'asad.rauf@example.com' },
  hamza: { name: 'Hamza Sheikh', email: 'hamza.sheikh@example.com' },
};

async function signUpEveryone() {
  step('Creating the demo people');
  for (const person of Object.values(PEOPLE)) {
    try {
      const res = await http('POST', '/auth/register', { body: { name: person.name, email: person.email, password: PASSWORD } });
      person.token = res.token;
      person.fresh = true;
    } catch (err) {
      if (err.status !== 409) throw err;
      try {
        person.token = (await http('POST', '/auth/login', { body: { email: person.email, password: PASSWORD } })).token;
      } catch {
        die(`${person.email} already exists with a different password. Use a fresh database, or pass the password it was created with via --password.`);
      }
    }
    console.log(`  ${person.fresh ? '+' : '='} ${person.name}`);
  }
}

// ═════════════════════════════════════════════════════════════════════════════
//  PERSONAL FINANCE
// ═════════════════════════════════════════════════════════════════════════════

const flatten = (list) => list.flatMap((c) => [c, ...flatten(c.children ?? [])]);

async function seedPersonal(token) {
  const [account] = await get('/accounts', token);
  const accountId = account.id;
  await patch(`/accounts/${accountId}`, { name: 'Personal', currency: 'Rs.' }, token);

  // ── Wallets ──
  step('Personal · wallets');
  const W = {};
  const existing = await get(`/wallets?accountId=${accountId}`, token);
  if (existing.length > 1) die('The demo person already has wallets. Run this only against an empty demo database.');
  W.cash = await patch(`/wallets/${existing[0].id}`, { name: 'Cash in Hand', initialBalance: 18500, color: '#10B981' }, token);
  const wallet = async (key, body) => {
    W[key] = await post('/wallets', { accountId, ...body }, token);
  };
  await wallet('meezan', { name: 'Meezan Bank', type: 'BANK', icon: 'brand:meezan', color: '#8B5CF6', initialBalance: 240000 });
  await wallet('ubl', { name: 'UBL Savings', type: 'BANK', icon: 'brand:ubl', color: '#3B82F6', initialBalance: 500000 });
  await wallet('jazz', { name: 'JazzCash', type: 'E_WALLET', icon: 'brand:jazzcash', color: '#EF4444', initialBalance: 6500 });
  await wallet('easy', { name: 'Easypaisa', type: 'E_WALLET', icon: 'brand:easypaisa', color: '#10B981', initialBalance: 3200 });
  await wallet('card', { name: 'Alfalah Credit Card', type: 'CARD', icon: 'brand:alfalah', color: '#EF4444', initialBalance: 0 });
  await wallet('zakat', { name: 'Zakat Fund', type: 'OTHER', icon: 'brand:none', color: '#F59E0B', initialBalance: 35000, includedInTotal: false });
  await wallet('old', { name: 'Old HabibMetro Account', type: 'OTHER', icon: 'brand:habibmetro', color: '#6B7280', initialBalance: 1200 });
  await patch(`/wallets/${W.old.id}`, { archived: true }, token);
  console.log(`  ${Object.keys(W).length} wallets (one archived, one left out of the total, one credit card)`);

  // ── Categories ──
  step('Personal · categories');
  const category = async (type, name, icon, color, parent) =>
    post('/categories', { accountId, name, type, icon, color, ...(parent && { parentCategoryId: parent.id }) }, token);
  const known = flatten(await get(`/categories?accountId=${accountId}`, token));
  const C = {};
  for (const c of known) C[`${c.type === 'INCOME' ? 'I' : 'E'}:${c.name}`] = c;
  const add = async (key, ...args) => {
    C[key] = await category(...args);
  };
  await add('I:Freelance', 'INCOME', 'Freelance', 'camera', '#0EA5E9');
  await add('I:Rental income', 'INCOME', 'Rental income', 'home', '#14B8A6');
  await add('E:Groceries', 'EXPENSE', 'Groceries', 'shopping-cart', '#EAB308', C['E:Food']);
  await add('E:Restaurants', 'EXPENSE', 'Restaurants', 'pizza', '#F59E0B', C['E:Food']);
  await add('E:Chai & snacks', 'EXPENSE', 'Chai & snacks', 'coffee', '#D97706', C['E:Food']);
  await add('E:Fuel', 'EXPENSE', 'Fuel', 'car', '#F97316', C['E:Transportation']);
  await add('E:Ride-hailing', 'EXPENSE', 'Ride-hailing', 'bus', '#FB923C', C['E:Transportation']);
  await add('E:Electricity', 'EXPENSE', 'Electricity', 'zap', '#3B82F6', C['E:Bills/Net payment']);
  await add('E:Internet', 'EXPENSE', 'Internet', 'wifi', '#2563EB', C['E:Bills/Net payment']);
  await add('E:Mobile', 'EXPENSE', 'Mobile', 'phone', '#1D4ED8', C['E:Bills/Net payment']);
  await add('E:Gas', 'EXPENSE', 'Gas bill', 'home', '#60A5FA', C['E:Bills/Net payment']);
  await add('E:Domestic help', 'EXPENSE', 'Domestic help', 'home', '#10B981', C['E:Home expenses']);
  await add('E:Zakat & Charity', 'EXPENSE', 'Zakat & Charity', 'hand-coins', '#10B981');
  await add('E:Subscriptions', 'EXPENSE', 'Subscriptions', 'tv', '#EC4899');
  console.log('  2 income + 11 expense categories added (7 of them sub-categories)');

  // ── Transactions: four months of ordinary life ──
  step('Personal · transactions');
  const queue = [];
  const income = (date, wallet, cat, amount, desc, extra = {}) => queue.push({ date, type: 'INCOME', wallet, cat, amount, desc, ...extra });
  const expense = (date, wallet, cat, amount, desc, extra = {}) => queue.push({ date, type: 'EXPENSE', wallet, cat, amount, desc, ...extra });
  const transfer = (date, from, to, amount, desc, extra = {}) => queue.push({ date, type: 'TRANSFER', from, to, amount, desc, ...extra });

  const FREELANCE = [
    [45000, 12, 'meezan', 'Freelance – Logo design, Brightwave'],
    [62000, 9, 'jazz', 'Freelance – Landing page, Nuqta Studio'],
    [38500, 16, 'meezan', 'Freelance – Mobile UI, FreshCart'],
    [70000, 14, 'meezan', 'Freelance – Dashboard UI, Orbit Labs'],
  ];
  for (const back of [3, 2, 1, 0]) {
    const on = (day, fn) => {
      const d = monthDay(back, day);
      if (d <= TODAY) fn(ymd(d));
    };
    const spread = (count, fn) => {
      const days = Array.from({ length: count }, () => 1 + Math.floor(rand() * 28)).sort((a, b) => a - b);
      days.forEach((day) => on(day, fn));
    };

    // Money coming in
    on(1, (d) => income(d, 'meezan', 'I:Salary', 235000, 'Salary – Orbit Technologies', { time: '09:05', memo: 'Net salary after tax' }));
    const [fAmount, fDay, fWallet, fDesc] = FREELANCE[3 - back];
    on(fDay, (d) => income(d, fWallet, 'I:Freelance', fAmount, fDesc, { memo: 'Paid through Payoneer, converted' }));
    on(5, (d) => income(d, 'easy', 'I:Rental income', 25000, 'Room rent – Johar Town', { time: '16:20' }));
    on(8, (d) => transfer(d, 'easy', 'meezan', 20000, 'Move rent to bank', { time: '10:00' }));
    if (back === 3 || back === 1) on(15, (d) => income(d, 'ubl', 'I:Dividend', 4200, 'Mutual fund dividend', { memo: 'Meezan Islamic Income Fund' }));
    if (back === 2) on(20, (d) => income(d, 'meezan', 'I:Bonus', 50000, 'Eid bonus', { time: '11:30' }));
    if (back === 1) on(22, (d) => income(d, 'ubl', 'I:Investment', 7800, 'Investment profit – Islamic certificate'));
    if (back === 0) on(10, (d) => income(d, 'cash', 'I:Tips', 2000, 'Tip from client'));

    // Money moving between wallets
    on(2, (d) => transfer(d, 'meezan', 'cash', 40000, 'Cash withdrawal – ATM', { fee: 25, time: '12:40' }));
    on(16, (d) => transfer(d, 'meezan', 'cash', 20000, 'Cash withdrawal – ATM', { fee: 25, time: '17:05' }));
    on(3, (d) => transfer(d, 'meezan', 'jazz', 12000, 'JazzCash top-up', { time: '10:15' }));
    on(5, (d) => transfer(d, 'meezan', 'ubl', 50000, 'Monthly savings', { time: '11:00' }));
    on(20, (d) => transfer(d, 'meezan', 'card', 65000, 'Credit card payment', { time: '14:30' }));

    // Fixed bills
    on(2, (d) => expense(d, 'card', 'E:Fitness', 8000, "Gold's Gym – monthly membership", { time: '18:10' }));
    on(3, (d) => expense(d, 'cash', 'E:Domestic help', 12000, 'Maid salary', { time: '19:00' }));
    on(4, (d) => expense(d, 'card', 'E:Subscriptions', 1500, 'Netflix Premium', { time: '03:12' }));
    on(6, (d) => expense(d, 'jazz', 'E:Mobile', 3000, 'Jazz postpaid bill'));
    on(7, (d) => expense(d, 'meezan', 'E:Loan', 42000, 'Car instalment – Meezan Auto Finance', { memo: 'Auto-finance instalment' }));
    on(10, (d) => expense(d, 'meezan', 'E:Electricity', between(18000, 27000, 100), 'LESCO electricity bill', { receipt: true }));
    on(12, (d) => expense(d, 'meezan', 'E:Internet', 5200, 'Nayatel fibre – monthly'));
    on(14, (d) => expense(d, 'meezan', 'E:Gas', between(1800, 3500, 50), 'SNGPL gas bill'));
    if (back !== 2) on(18, (d) => expense(d, 'cash', 'E:Zakat & Charity', between(2000, 5000, 500), 'Sadqa – masjid fund'));

    // Everyday spending
    [4, 11, 18, 25].forEach((day) =>
      on(day, (d) => expense(d, pick(['cash', 'cash', 'cash', 'card']), 'E:Groceries', between(6000, 11000), pick(['Imtiaz Super Market', 'Carrefour Emporium', 'Al-Fatah Store', 'Metro Cash & Carry']), { time: randomTime() })),
    );
    [6, 19].forEach((day) => on(day, (d) => expense(d, pick(['cash', 'meezan']), 'E:Fuel', between(6000, 8500), pick(['PSO petrol pump', 'Shell – Gulberg', 'Total Parco']), { time: randomTime() })));
    spread(6, (d) => expense(d, pick(['cash', 'jazz', 'card']), 'E:Restaurants', between(1200, 6500), pick(['Cheezious', 'KFC Gulberg', 'Savour Foods', 'Haveli Restaurant', 'Butt Karahi', 'Broadway Pizza']), { time: randomTime() }));
    spread(5, (d) => expense(d, pick(['cash', 'jazz']), 'E:Chai & snacks', between(300, 900), pick(['Chai at Tea Spot', 'Karak Chai Co.', 'Bakery snacks']), { time: randomTime() }));
    spread(3, (d) => expense(d, pick(['jazz', 'cash']), 'E:Ride-hailing', between(350, 1400), pick(['Careem ride', 'inDrive ride']), { time: randomTime() }));
    spread(2, (d) => expense(d, 'card', 'E:Shopping', between(3000, 18000), pick(['Daraz order', 'Sapphire', 'Outfitters', 'Khaadi']), { time: randomTime() }));
    on(13 + back, (d) => expense(d, 'card', 'E:Clothing', between(5000, 14000), pick(['Eid clothes – Gul Ahmed', 'Shoes – Bata', 'Polo shirts – Breakout']), { receipt: back !== 0 }));
    on(9 + back, (d) => expense(d, 'cash', 'E:Health', between(1000, 2800), pick(['Pharmacy – Clinix', 'Pharmacy – D. Watson']), { time: randomTime() }));
    on(21 - back, (d) => expense(d, 'jazz', 'E:Entertainment', between(2200, 3500), pick(['Cinema – Cinepax', 'Cricket match tickets', 'Gaming top-up']), { time: '20:15' }));

    // Things that happened once
    if (back === 3) on(17, (d) => expense(d, 'card', 'E:Furniture', 28000, 'Study desk – Interwood', { receipt: true, memo: 'Delivered in 5 days' }));
    if (back === 3 || back === 1) on(11, (d) => expense(d, 'card', 'E:Education', 6500, 'Udemy – System Design course', { memo: 'Bought for the team lead exam' }));
    if (back === 2) on(23, (d) => expense(d, 'card', 'E:Gifts', 15000, 'Birthday gift for Ammi', { receipt: true }));
    if (back === 1) on(4, (d) => expense(d, 'meezan', 'E:Health', 3500, 'Doctor consultation – Shaukat Khanum clinic', { memo: 'Follow-up in 2 weeks' }));
    if (back === 0) on(15, (d) => expense(d, 'card', 'E:Health', 8800, 'Lab tests – Chughtai Lab', { receipt: true }));
  }
  queue.sort((a, b) => a.date.localeCompare(b.date));

  const receiptIds = [];
  const used = new Set();
  const unique = (q) => {
    let amount = q.amount;
    while (used.has(`${q.date}|${q.type}|${q.wallet ?? q.from}|${q.cat ?? q.to}|${amount}`)) amount += 10;
    used.add(`${q.date}|${q.type}|${q.wallet ?? q.from}|${q.cat ?? q.to}|${amount}`);
    return amount;
  };
  let count = 0;
  for (const q of queue) {
    const body = {
      accountId,
      type: q.type,
      amount: Number(unique(q).toFixed(2)),
      date: q.date,
      time: q.time ?? randomTime(),
      description: q.desc,
      ...(q.memo && { memo: q.memo }),
    };
    if (q.type === 'TRANSFER') {
      body.fromWalletId = W[q.from].id;
      body.toWalletId = W[q.to].id;
      body.feeAmount = q.fee ?? 0;
    } else {
      body.walletId = W[q.wallet].id;
      body.categoryId = C[q.cat]?.id;
    }
    const created = await safe(`transaction "${q.desc}"`, () => post('/transactions', body, token));
    if (created?.id && q.receipt) receiptIds.push(created.id);
    if (++count % 40 === 0) console.log(`  … ${count}/${queue.length}`);
  }
  console.log(`  ${count} transactions (income, expenses and transfers between wallets)`);

  step('Personal · receipt photos');
  const colors = [[59, 130, 246], [16, 185, 129], [239, 68, 68], [139, 92, 246], [245, 158, 11]];
  for (const [i, id] of receiptIds.entries()) {
    await safe(`receipt for transaction ${id}`, () => {
      const form = new FormData();
      form.append('file', new Blob([receiptPng(colors[i % colors.length])], { type: 'image/png' }), `receipt-${i + 1}.png`);
      return http('POST', `/transactions/${id}/attachments`, { token, form });
    });
  }
  console.log(`  ${receiptIds.length} receipts attached`);

  // ── Budgets ──
  step('Personal · budgets');
  const BUDGETS = [
    ['E:Food', 45000],
    ['E:Transportation', 22000, [1, 2, 3, 4, 5]],
    ['E:Bills/Net payment', 60000],
    ['E:Shopping', 25000],
    ['E:Entertainment', 8000],
    ['E:Fitness', 9000],
    ['E:Health', 10000],
    ['E:Home expenses', 15000],
  ];
  let budgets = 0;
  const [start, end] = monthRange(0);
  for (const [key, amount, weekdays] of BUDGETS) {
    await safe(`budget ${key}`, () =>
      post('/budgets', { accountId, categoryId: C[key].id, amount, periodType: 'MONTHLY', startDate: start, endDate: end, ...(weekdays && { activeWeekdays: weekdays }) }, token),
    );
    budgets++;
  }
  await safe('custom budget', () =>
    post('/budgets', { accountId, categoryId: C['E:Gifts'].id, amount: 10000, periodType: 'CUSTOM', startDate: daysAgo(14), endDate: inDays(14) }, token),
  );
  console.log(`  ${budgets + 1} budgets (some over, some close, one on weekdays only, one custom period)`);

  // ── Goals ──
  step('Personal · goals');
  const goal = async (name, target, goalDate, walletKey, color, entries) => {
    const g = await safe(`goal ${name}`, () => post('/goals', { accountId, name, targetAmount: target, goalDate, walletId: W[walletKey].id, color }, token));
    if (!g) return;
    for (const [kind, amount, date, note, from] of entries) {
      await safe(`${kind} ${name}`, () => post(`/goals/${g.id}/${kind}`, { amount, walletId: W[from ?? walletKey].id, date, note }, token));
    }
  };
  await goal('Emergency Fund', 600000, inDays(240), 'ubl', '#10B981', [
    ['deposit', 120000, daysAgo(80), 'Started the fund'],
    ['deposit', 100000, daysAgo(50), 'From the Eid bonus'],
    ['withdraw', 20000, daysAgo(20), 'Dental treatment'],
    ['deposit', 80000, daysAgo(24), 'Freelance project money'],
  ]);
  await goal('MacBook Pro', 220000, inDays(60), 'meezan', '#3B82F6', [
    ['deposit', 60000, daysAgo(55)],
    ['deposit', 50000, daysAgo(33)],
    ['deposit', 40000, daysAgo(24), 'Almost there'],
  ]);
  await goal('Umrah 2027', 450000, inDays(300), 'ubl', '#8B5CF6', [
    ['deposit', 45000, daysAgo(30)],
    ['deposit', 45000, daysAgo(3)],
  ]);
  await goal('Bike Down Payment', 120000, daysAgo(10), 'ubl', '#F59E0B', [
    ['deposit', 60000, daysAgo(85)],
    ['deposit', 60000, daysAgo(30), 'Goal reached'],
  ]);
  await goal("Cousin's Wedding Gift", 80000, daysAgo(5), 'meezan', '#EC4899', [['deposit', 35000, daysAgo(60), 'Behind schedule']]);
  console.log('  5 goals: on track, almost there, just started, completed, and one past its date');

  // ── Debts (udhaar) ──
  step('Personal · debts');
  const debt = async (body, payments = []) => {
    const d = await safe(`debt ${body.personName}`, () =>
      post('/debts', { accountId, ...body, ...(body.walletKey && { walletId: W[body.walletKey].id }), walletKey: undefined }, token),
    );
    if (!d) return;
    for (const [amount, date, walletKey, note] of payments) {
      await safe(`payment from ${body.personName}`, () => post(`/debts/${d.id}/pay`, { amount, walletId: W[walletKey].id, date, note }, token));
    }
  };
  await debt(
    { type: 'RECEIVABLE', personName: 'Usman Ali', description: 'Shop deposit, pays back in parts', totalAmount: 50000, walletKey: 'meezan', date: daysAgo(62), dueDate: daysAgo(8), color: '#EF4444', contactPhone: '0300-1234567', contactEmail: 'usman.ali@example.com' },
    [[20000, daysAgo(35), 'meezan', 'First part, bank transfer'], [5000, daysAgo(12), 'jazz', 'JazzCash']],
  );
  await debt({ type: 'RECEIVABLE', personName: 'Hamza Sheikh', description: 'Lent for a phone repair', totalAmount: 15000, walletKey: 'cash', date: daysAgo(9), dueDate: inDays(5), color: '#F59E0B', contactPhone: '0321-5550142' });
  await debt(
    { type: 'RECEIVABLE', personName: 'Sana Tariq', description: 'Course fee help', totalAmount: 8000, walletKey: 'jazz', date: daysAgo(45), dueDate: daysAgo(20), color: '#10B981', contactPhone: '0333-9988776' },
    [[5000, daysAgo(30), 'jazz', 'Half back'], [3000, daysAgo(18), 'jazz', 'Rest, thanks!']],
  );
  await debt(
    { type: 'RECEIVABLE', personName: 'Faizan Qureshi', description: 'Business loan, 3 months', totalAmount: 120000, walletKey: 'meezan', date: daysAgo(28), dueDate: inDays(32), color: '#3B82F6', contactEmail: 'faizan.q@example.com' },
    [[40000, daysAgo(6), 'meezan', 'First instalment']],
  );
  await debt({ type: 'RECEIVABLE', personName: 'Rubab', description: 'Informal, kept for reference', totalAmount: 5000, date: daysAgo(80), color: '#EC4899' });
  await debt(
    { type: 'PAYABLE', personName: 'Khalid Mehmood (Uncle)', description: 'Help with the car down payment', totalAmount: 100000, walletKey: 'meezan', date: daysAgo(50), dueDate: inDays(20), color: '#8B5CF6', contactPhone: '0302-4445566' },
    [[25000, daysAgo(15), 'meezan', 'First part']],
  );
  await debt(
    { type: 'PAYABLE', personName: 'Aamir Bhai', description: 'Borrowed for a car repair', totalAmount: 30000, walletKey: 'cash', date: daysAgo(70), dueDate: daysAgo(40), color: '#EF4444' },
    [[20000, daysAgo(52), 'meezan', 'Bank'], [10000, daysAgo(42), 'cash', 'Cash, settled']],
  );
  await debt({ type: 'PAYABLE', personName: 'Zubair Traders', description: 'Laptop repair, pay on collection', totalAmount: 18500, date: daysAgo(25), dueDate: daysAgo(3), color: '#F59E0B', contactPhone: '042-35761234' });
  console.log('  8 debts: lent and borrowed, part-paid, fully paid, overdue, due soon, with and without a wallet');

  // ── Recurring ──
  step('Personal · recurring');
  const next = (day) => ymd(monthDay(-1, day)); // that day next month: always in the future
  const recurring = async (body, pause) => {
    const r = await safe(`recurring ${body.description}`, () =>
      post('/recurrings', { accountId, ...body, ...(body.walletKey && { walletId: W[body.walletKey].id }), ...(body.fromKey && { fromWalletId: W[body.fromKey].id, toWalletId: W[body.toKey].id }), walletKey: undefined, fromKey: undefined, toKey: undefined, catKey: undefined, ...(body.catKey && { categoryId: C[body.catKey].id }) }, token),
    );
    if (r && pause) await patch(`/recurrings/${r.id}`, { isActive: false }, token);
  };
  await recurring({ transactionType: 'INCOME', amount: 235000, description: 'Salary – Orbit Technologies', walletKey: 'meezan', catKey: 'I:Salary', frequency: 'MONTHLY', startDate: next(1), time: '09:00' });
  await recurring({ transactionType: 'EXPENSE', amount: 8000, description: "Gold's Gym membership", walletKey: 'card', catKey: 'E:Fitness', frequency: 'MONTHLY', startDate: next(2) });
  await recurring({ transactionType: 'EXPENSE', amount: 1500, description: 'Netflix Premium', walletKey: 'card', catKey: 'E:Subscriptions', frequency: 'MONTHLY', startDate: next(4), time: '03:00' });
  await recurring({ transactionType: 'TRANSFER', amount: 50000, description: 'Monthly savings', fromKey: 'meezan', toKey: 'ubl', frequency: 'MONTHLY', startDate: next(5) });
  await recurring({ transactionType: 'EXPENSE', amount: 42000, description: 'Car instalment', walletKey: 'meezan', catKey: 'E:Loan', frequency: 'MONTHLY', startDate: next(7), endDate: ymd(monthDay(-30, 7)) });
  await recurring({ transactionType: 'EXPENSE', amount: 5200, description: 'Nayatel fibre', walletKey: 'meezan', catKey: 'E:Internet', frequency: 'MONTHLY', startDate: next(12) });
  await recurring({ transactionType: 'EXPENSE', amount: 9000, description: 'Weekend groceries', walletKey: 'cash', catKey: 'E:Groceries', frequency: 'WEEKLY', weekdays: [6], startDate: inDays(1) });
  await recurring({ transactionType: 'EXPENSE', amount: 800, description: 'Car wash', walletKey: 'cash', catKey: 'E:Fuel', frequency: 'WEEKLY', weekdays: [0], startDate: inDays(1) });
  await recurring({ transactionType: 'EXPENSE', amount: 150, description: 'Office chai', walletKey: 'jazz', catKey: 'E:Chai & snacks', frequency: 'DAILY', startDate: inDays(1), time: '16:00' });
  await recurring({ transactionType: 'EXPENSE', amount: 62000, description: 'Car insurance – annual', walletKey: 'meezan', catKey: 'E:Others', frequency: 'YEARLY', startDate: inDays(45) });
  await recurring({ transactionType: 'EXPENSE', amount: 6500, description: 'Udemy instalment', walletKey: 'card', catKey: 'E:Education', frequency: 'MONTHLY', startDate: next(11), endDate: ymd(monthDay(-3, 11)) });
  await recurring({ transactionType: 'EXPENSE', amount: 600, description: 'Newspaper subscription', walletKey: 'cash', catKey: 'E:Subscriptions', frequency: 'MONTHLY', startDate: next(1) }, true);
  console.log('  12 recurring items: monthly, weekly, daily, yearly, a transfer, one with an end date, one paused');

  return { accountId, W };
}

// ── A second account: freelance work, in dollars ────────────────────────────
async function seedFreelance(token) {
  step('Freelance Studio (dollar account)');
  const { id: accountId } = await post('/accounts', { name: 'Freelance Studio', currency: '$' }, token);
  const wallets = await get(`/wallets?accountId=${accountId}`, token);
  const petty = await patch(`/wallets/${wallets[0].id}`, { name: 'Petty cash', initialBalance: 150 }, token);
  const payoneer = await post('/wallets', { accountId, name: 'Payoneer', type: 'E_WALLET', icon: 'brand:payoneer', color: '#EF4444', initialBalance: 1200 }, token);
  const cats = flatten(await get(`/categories?accountId=${accountId}`, token));
  const byName = (type, name) => cats.find((c) => c.type === type && c.name === name);
  const clients = await post('/categories', { accountId, name: 'Client projects', type: 'INCOME', icon: 'camera', color: '#0EA5E9' }, token);
  const bills = byName('EXPENSE', 'Bills/Net payment');

  const jobs = [
    [3, 12, 450, 'Logo design – Brightwave'], [3, 24, 320, 'Brand guidelines – Brightwave'],
    [2, 8, 900, 'Website UI – Nuqta Studio'], [2, 21, 150, 'Revision rounds – Nuqta'],
    [1, 15, 1250, 'Mobile app design – FreshCart'], [0, 6, 600, 'Dashboard UI – Orbit Labs'],
  ];
  for (const [back, day, amount, desc] of jobs) {
    const d = monthDay(back, day);
    if (d <= TODAY) await safe(desc, () => post('/transactions', { accountId, type: 'INCOME', amount, date: ymd(d), time: randomTime(), description: desc, walletId: payoneer.id, categoryId: clients.id }, token));
  }
  for (const back of [3, 2, 1, 0]) {
    const on = (day, fn) => {
      const d = monthDay(back, day);
      if (d <= TODAY) return fn(ymd(d));
    };
    await on(3, (d) => safe('Adobe', () => post('/transactions', { accountId, type: 'EXPENSE', amount: 54.99, date: d, time: '04:10', description: 'Adobe Creative Cloud', walletId: payoneer.id, categoryId: bills.id }, token)));
    await on(3, (d) => safe('Figma', () => post('/transactions', { accountId, type: 'EXPENSE', amount: 15, date: d, time: '04:12', description: 'Figma Professional', walletId: payoneer.id, categoryId: bills.id }, token)));
    await on(10, (d) => safe('Coworking', () => post('/transactions', { accountId, type: 'EXPENSE', amount: 80, date: d, time: '09:30', description: 'Coworking desk', walletId: petty.id, categoryId: bills.id }, token)));
    await on(11, (d) => safe('Top-up', () => post('/transactions', { accountId, type: 'TRANSFER', amount: 100, date: d, time: '13:00', description: 'Cash for the month', fromWalletId: payoneer.id, toWalletId: petty.id, feeAmount: 1.5 }, token)));
  }
  const [start, end] = monthRange(0);
  await safe('studio budget', () => post('/budgets', { accountId, categoryId: bills.id, amount: 160, periodType: 'MONTHLY', startDate: start, endDate: end }, token));
  const imac = await safe('studio goal', () => post('/goals', { accountId, name: 'New iMac', targetAmount: 2500, goalDate: inDays(150), walletId: payoneer.id, color: '#8B5CF6' }, token));
  if (imac) {
    await safe('goal deposit', () => post(`/goals/${imac.id}/deposit`, { amount: 400, walletId: payoneer.id, date: daysAgo(30) }, token));
    await safe('goal deposit', () => post(`/goals/${imac.id}/deposit`, { amount: 200, walletId: payoneer.id, date: daysAgo(4), note: 'From the dashboard job' }, token));
  }
  const invoice = await safe('studio debt', () =>
    post('/debts', { accountId, type: 'RECEIVABLE', personName: 'Brightwave LLC', description: 'Invoice #1042, net 30', totalAmount: 800, date: daysAgo(20), dueDate: inDays(10), color: '#3B82F6', contactEmail: 'accounts@brightwave.example.com' }, token),
  );
  if (invoice) await safe('invoice payment', () => post(`/debts/${invoice.id}/pay`, { amount: 300, walletId: payoneer.id, date: daysAgo(5), note: 'Part payment' }, token));
  await safe('studio recurring', () =>
    post('/recurrings', { accountId, transactionType: 'EXPENSE', amount: 54.99, description: 'Adobe Creative Cloud', walletId: payoneer.id, categoryId: bills.id, frequency: 'MONTHLY', startDate: ymd(monthDay(-1, 3)) }, token),
  );
  console.log('  a second account in dollars: wallets, client income, subscriptions, a budget, a goal, an unpaid invoice');
}

// ═════════════════════════════════════════════════════════════════════════════
//  SPLIT
// ═════════════════════════════════════════════════════════════════════════════

async function seedSplit() {
  const T = (key) => PEOPLE[key].token;

  /** Creates a group, adds everyone by name, and lets the ones with accounts claim their name. */
  async function makeGroup(ownerKey, { name, currency, icon }, people) {
    const group = await post('/split/groups', { name, currency, icon, displayName: PEOPLE[ownerKey].name.split(' ')[0] }, T(ownerKey));
    const g = `/split/groups/${group.id}`;
    const M = { [PEOPLE[ownerKey].name.split(' ')[0]]: group.myMemberId };
    for (const person of people) {
      const label = person.label;
      const member = await post(`${g}/members`, { displayName: label }, T(ownerKey));
      M[label] = member.id;
      if (person.user) {
        const invite = await post(`${g}/invites`, { memberId: member.id }, T(ownerKey));
        await post(`/split/invites/${invite.code}/accept`, {}, T(person.user));
      }
      if (person.admin) await patch(`${g}/members/${member.id}`, { role: 'ADMIN' }, T(ownerKey));
    }
    return { id: group.id, g, M, owner: ownerKey };
  }

  const eq = (G, name, amount, who) => ({ name, amount, splitType: 'EQUAL', memberIds: who.map((n) => G.M[n]) });
  const exact = (G, name, amount, shares) => ({ name, amount, splitType: 'EXACT', shares: Object.entries(shares).map(([n, a]) => ({ memberId: G.M[n], amount: a })) });
  const paid = (G, who) => Object.entries(who).map(([n, a]) => ({ memberId: G.M[n], amount: a }));
  const total = (items) => items.reduce((t, i) => t + i.amount, 0);

  /** Runs bills and payments in date order, so each payment sees the debts it settles. */
  async function play(G, events) {
    events.sort((a, b) => a.date.localeCompare(b.date) || (a.order ?? 0) - (b.order ?? 0));
    const made = {};
    for (const ev of events) {
      await safe(`${ev.title ?? ev.kind}`, async () => {
        if (ev.kind === 'bill') {
          const bill = await post(`${G.g}/expenses`, { title: ev.title, date: ev.date, time: ev.time ?? randomTime(), category: ev.category, note: ev.note, items: ev.items, payers: ev.payers ?? paid(G, ev.paidBy) }, T(ev.by));
          if (ev.tag) made[ev.tag] = bill.id;
        } else if (ev.kind === 'edit') {
          await patch(`${G.g}/expenses/${made[ev.tag]}`, ev.body, T(ev.by));
        } else if (ev.kind === 'delete') {
          await del(`${G.g}/expenses/${made[ev.tag]}`, T(ev.by));
        } else if (ev.kind === 'pay') {
          // Pay what is really owed: never more
          const balances = await get(`${G.g}/balances`, T(ev.by));
          const owed = Number(balances.debts.find((d) => d.fromMemberId === G.M[ev.from] && d.toMemberId === G.M[ev.to])?.amount ?? 0);
          const amount = ev.amount === 'all' ? owed : Math.min(ev.amount, owed);
          if (amount > 0) {
            const row = await post(`${G.g}/settlements`, { fromMemberId: G.M[ev.from], toMemberId: G.M[ev.to], amount, date: ev.date, note: ev.note }, T(ev.by));
            if (ev.tag) made[ev.tag] = row.id;
          }
        } else if (ev.kind === 'undo') {
          await del(`${G.g}/settlements/${made[ev.tag]}`, T(ev.by));
        }
      });
    }
  }

  // ── Ghar: five people sharing a house ──
  step('Split · Ghar (family house, Rs.)');
  const ghar = await makeGroup('adeel', { name: 'Ghar – Family House', currency: 'Rs.', icon: '🏡' }, [
    { label: 'Danish', user: 'danish', admin: true },
    { label: 'Bilal', user: 'bilal' },
    { label: 'Asad', user: 'asad' },
    { label: 'Areeba' }, // our sister: added by name, has not joined yet
  ]);
  const ALL = ['Adeel', 'Danish', 'Bilal', 'Asad', 'Areeba'];
  const G = ghar;
  const events = [];
  const bill = (e) => events.push({ kind: 'bill', ...e });

  [[72, 24600], [41, 27900], [11, 21400]].forEach(([ago, amount], i) =>
    bill({ date: daysAgo(ago), by: 'danish', paidBy: { Danish: amount }, title: 'Electricity bill – LESCO', category: 'bills', note: i === 1 ? 'Summer slab, AC running' : undefined, items: [eq(G, 'LESCO bill', amount, ALL)], tag: `elec${i}` }),
  );
  [[70, 5200, 0], [40, 5200, 1], [10, 5200, 2]].forEach(([ago, amount, i]) =>
    bill({ date: daysAgo(ago), by: 'bilal', paidBy: { Bilal: amount }, title: 'Internet – Nayatel', category: 'bills', items: [eq(G, 'Nayatel', amount, ALL)], tag: `net${i}` }),
  );
  [[66, 2400], [36, 3100], [6, 1900]].forEach(([ago, amount]) =>
    bill({ date: daysAgo(ago), by: 'asad', paidBy: { Asad: amount }, title: 'Gas bill – SNGPL', category: 'bills', items: [eq(G, 'SNGPL', amount, ALL)] }),
  );
  [[68, 6200, 9800, 3400, 2100], [38, 6800, 10400, 3600, 0], [8, 5900, 9100, 3300, 2600]].forEach(([ago, veg, meat, dairy, bake], i) => {
    const items = [eq(G, 'Sabzi & fruit', veg, ALL), eq(G, 'Gosht – chicken & beef', meat, ALL), eq(G, 'Doodh & dahi', dairy, ALL)];
    if (bake) items.push(eq(G, "Areeba's baking supplies", bake, ['Areeba', 'Adeel']));
    bill({ date: daysAgo(ago), by: 'adeel', paidBy: { Adeel: total(items) }, title: 'Monthly grocery', category: 'groceries', note: i === 2 ? 'Bulk offer at Imtiaz' : undefined, items, tag: `groc${i}` });
  });
  [55, 20].forEach((ago) => bill({ date: daysAgo(ago), by: 'asad', paidBy: { Asad: 2500 }, title: 'Water tanker', category: 'bills', items: [eq(G, 'Water tanker', 2500, ALL)] }));
  [60, 30].forEach((ago) => bill({ date: daysAgo(ago), by: 'danish', paidBy: { Danish: 3000 }, title: 'Mali (gardener)', category: 'other', items: [eq(G, 'Mali', 3000, ALL)] }));
  bill({ date: daysAgo(30), time: '21:30', by: 'adeel', payers: paid(G, { Adeel: 6000, Bilal: 3400 }), title: 'Dinner at Spice House', category: 'food', note: 'Family dinner – two of us paid', items: [eq(G, 'Dinner', 9400, ALL)] });
  bill({ date: daysAgo(48), by: 'danish', paidBy: { Danish: 31000 }, title: 'Eid shopping', category: 'shopping', note: 'Everyone chose their own, so exact amounts', items: [exact(G, 'Eid shopping', 31000, { Adeel: 8500, Danish: 7000, Bilal: 6500, Asad: 5000, Areeba: 4000 })] });
  bill({ date: daysAgo(26), by: 'adeel', paidBy: { Adeel: 3200 }, title: "Birthday cake for Asad", category: 'food', note: 'A surprise, so Asad is not in the split', items: [eq(G, 'Cake', 3200, ['Adeel', 'Danish', 'Bilal', 'Areeba'])] });
  bill({ date: daysAgo(15), by: 'bilal', paidBy: { Bilal: 4500 }, title: 'Plumber – kitchen tap', category: 'other', note: 'Bilal paid but was away, so not in the split', items: [eq(G, 'Plumber', 4500, ['Adeel', 'Danish', 'Asad'])] });
  bill({ date: daysAgo(22), by: 'adeel', paidBy: { Adeel: 7500 }, title: 'Wi-Fi router replacement', category: 'other', items: [eq(G, 'Router', 7500, ['Adeel', 'Danish', 'Bilal', 'Asad'])] });
  bill({ date: daysAgo(12), by: 'asad', paidBy: { Asad: 6000 }, title: 'Pizza night', category: 'food', note: 'Entered twice by mistake', items: [eq(G, 'Pizza', 6000, ALL)], tag: 'pizza' });
  events.push({ kind: 'delete', date: daysAgo(12), order: 2, by: 'asad', tag: 'pizza' });
  // Corrections, so the activity log shows who changed what
  events.push({ kind: 'edit', date: daysAgo(9), by: 'danish', tag: 'net2', body: { title: 'Internet – Nayatel', date: daysAgo(10), time: '14:20', category: 'bills', note: 'Taxes went up this month', items: [eq(G, 'Nayatel', 5800, ALL)], payers: paid(G, { Bilal: 5800 }) } });
  events.push({ kind: 'edit', date: daysAgo(7), by: 'adeel', tag: 'groc2', body: { title: 'Monthly grocery', date: daysAgo(8), time: '17:40', category: 'groceries', note: 'Bulk offer at Imtiaz, receipt was Rs. 300 less', items: [eq(G, 'Sabzi & fruit', 5900, ALL), eq(G, 'Gosht – chicken & beef', 9100, ALL), eq(G, 'Doodh & dahi', 3000, ALL), eq(G, "Areeba's baking supplies", 2600, ['Areeba', 'Adeel'])], payers: paid(G, { Adeel: 20600 }) } });
  // Money actually changing hands
  events.push({ kind: 'pay', date: daysAgo(34), by: 'bilal', from: 'Bilal', to: 'Adeel', amount: 5000, note: 'Cash' });
  events.push({ kind: 'pay', date: daysAgo(33), by: 'danish', from: 'Danish', to: 'Adeel', amount: 8000, note: 'Bank transfer' });
  events.push({ kind: 'pay', date: daysAgo(25), by: 'asad', from: 'Asad', to: 'Bilal', amount: 2000, note: 'JazzCash' });
  events.push({ kind: 'pay', date: daysAgo(14), by: 'asad', from: 'Asad', to: 'Danish', amount: 1000, note: 'Recorded by mistake', tag: 'wrongpay' });
  events.push({ kind: 'undo', date: daysAgo(14), order: 2, by: 'danish', tag: 'wrongpay' });
  events.push({ kind: 'pay', date: daysAgo(5), by: 'bilal', from: 'Bilal', to: 'Danish', amount: 3000, note: 'Cash' });
  events.push({ kind: 'pay', date: daysAgo(18), by: 'asad', from: 'Asad', to: 'Adeel', amount: 6000, note: 'JazzCash' });
  events.push({ kind: 'pay', date: daysAgo(16), by: 'asad', from: 'Asad', to: 'Danish', amount: 12000, note: 'Bank transfer' });
  events.push({ kind: 'pay', date: daysAgo(10), by: 'bilal', from: 'Bilal', to: 'Danish', amount: 9000, note: 'Easypaisa' });
  events.push({ kind: 'pay', date: daysAgo(6), by: 'asad', from: 'Asad', to: 'Bilal', amount: 1500, note: 'Cash' });
  events.push({ kind: 'pay', date: daysAgo(4), by: 'danish', from: 'Danish', to: 'Adeel', amount: 5000, note: 'Bank transfer' });
  await play(G, events);
  // Adeel has now caught up. What others do from here on shows as "new" for him.
  await safe('Adeel reads Ghar', () => post(`${G.g}/activity/seen`, {}, T('adeel')));
  await play(G, [
    { kind: 'bill', date: daysAgo(1), by: 'bilal', paidBy: { Bilal: 1800 }, title: 'Iftar snacks – samosa & fruit chaat', category: 'food', time: '18:05', items: [eq(G, 'Samosa & chaat', 1800, ALL)] },
    { kind: 'bill', date: daysAgo(0), by: 'asad', paidBy: { Asad: 2500 }, title: 'Water tanker', category: 'bills', time: '09:20', items: [eq(G, 'Water tanker', 2500, ALL)] },
    { kind: 'pay', date: daysAgo(0), order: 2, by: 'bilal', from: 'Bilal', to: 'Adeel', amount: 3000, note: 'Cash' },
  ]);
  // An open invite link, one that gets turned off, and (at the end) a fresh one waiting for Areeba
  await post(`${G.g}/invites`, {}, T('adeel'));
  const stale = await post(`${G.g}/invites`, { memberId: G.M.Areeba }, T('adeel'));
  console.log('  5 members (one admin, one who has not joined), bills of every kind, payments, an undone payment, edits and a deletion');

  // ── Dubai Weekend: a trip in another currency ──
  step('Split · Dubai Weekend (trip, AED)');
  const dubai = await makeGroup('adeel', { name: 'Dubai Weekend', currency: 'AED', icon: '✈️' }, [
    { label: 'Hamza', user: 'hamza' },
    { label: 'Danish', user: 'danish' },
    { label: 'Sara' },
  ]);
  const D = dubai;
  const TRIP = ['Adeel', 'Hamza', 'Danish', 'Sara'];
  const tripEvents = [];
  const trip = (e) => tripEvents.push({ kind: 'bill', ...e });
  trip({ date: daysAgo(21), by: 'adeel', paidBy: { Adeel: 1200 }, title: 'Hotel – 2 nights', category: 'travel', time: '14:00', items: [eq(D, 'Hotel', 1200, TRIP)] });
  trip({ date: daysAgo(21), by: 'danish', paidBy: { Danish: 85 }, title: 'Taxi from the airport', category: 'transport', time: '12:10', items: [eq(D, 'Taxi', 85, TRIP)] });
  trip({ date: daysAgo(20), by: 'hamza', paidBy: { Hamza: 800 }, title: 'Desert safari', category: 'travel', time: '15:30', items: [eq(D, 'Safari', 800, TRIP)] });
  trip({ date: daysAgo(20), by: 'adeel', paidBy: { Adeel: 320 }, title: 'Dinner at Ravi', category: 'food', time: '21:15', items: [eq(D, 'Biryani & curry', 220, TRIP), eq(D, 'Karak chai', 40, ['Adeel', 'Hamza']), eq(D, 'Dessert', 60, ['Sara', 'Danish'])] });
  trip({ date: daysAgo(19), by: 'adeel', payers: paid(D, { Sara: 1050 }), title: 'Gold Souk shopping', category: 'shopping', time: '17:00', note: 'Sara paid on her card; everyone bought their own', items: [exact(D, 'Souk shopping', 1050, { Sara: 700, Hamza: 350 })] });
  trip({ date: daysAgo(19), by: 'hamza', payers: paid(D, { Hamza: 30, Danish: 30 }), title: 'Metro cards', category: 'transport', time: '09:40', items: [eq(D, 'Metro cards', 60, TRIP)] });
  tripEvents.push({ kind: 'pay', date: daysAgo(16), by: 'hamza', from: 'Hamza', to: 'Adeel', amount: 300, note: 'Cash in Dubai' });
  tripEvents.push({ kind: 'pay', date: daysAgo(15), by: 'danish', from: 'Danish', to: 'Adeel', amount: 200, note: 'Bank transfer' });
  await play(D, tripEvents);
  await safe('Adeel reads Dubai', () => post(`${D.g}/activity/seen`, {}, T('adeel')));
  await play(D, [
    { kind: 'bill', date: daysAgo(2), by: 'hamza', paidBy: { Hamza: 140 }, title: 'Souvenirs for the family', category: 'shopping', time: '19:40', items: [eq(D, 'Souvenirs', 140, TRIP)] },
    { kind: 'pay', date: daysAgo(1), by: 'hamza', from: 'Hamza', to: 'Adeel', amount: 'all', note: 'Settling up from Karachi' },
  ]);
  console.log('  4 people, one with no account (Sara); two payers, an item-by-item bill, a bill paid by someone with no account');

  // ── Office Lunch Club: fully settled, and a member who left ──
  step('Split · Office Lunch Club (settled, with a former member)');
  const lunch = await makeGroup('adeel', { name: 'Office Lunch Club', currency: 'Rs.', icon: '🍕' }, [
    { label: 'Hamza', user: 'hamza' },
    { label: 'Bilal', user: 'bilal' },
    { label: 'Mariam' },
  ]);
  const L = lunch;
  const crew = ['Adeel', 'Hamza', 'Bilal', 'Mariam'];
  const lunchEvents = [];
  [[35, 'Friday biryani', 4200, 'Hamza', 'hamza'], [28, 'Pizza Friday', 5600, 'Bilal', 'bilal'], [21, 'Karahi lunch', 4800, 'Adeel', 'adeel'], [14, 'Desi breakfast', 3100, 'Mariam', 'adeel'], [7, 'Burger day', 4400, 'Hamza', 'hamza']].forEach(([ago, title, amount, payer, by]) =>
    lunchEvents.push({ kind: 'bill', date: daysAgo(ago), by, paidBy: { [payer]: amount }, title, category: 'food', time: '13:15', items: [eq(L, title, amount, crew)] }),
  );
  await play(L, lunchEvents);
  // Settle every debt exactly, so the group reads "Settled" and Bilal can leave
  for (let round = 0; round < 4; round++) {
    const { debts } = await get(`${L.g}/balances`, T('adeel'));
    if (!debts.length) break;
    const byId = Object.fromEntries(Object.entries(L.M).map(([n, id]) => [id, n]));
    for (const d of debts) {
      const from = byId[d.fromMemberId];
      const recorder = { Adeel: 'adeel', Hamza: 'hamza', Bilal: 'bilal' }[from] ?? 'adeel'; // Mariam has no account: the owner records for her
      await safe(`settle ${from}`, () => post(`${L.g}/settlements`, { fromMemberId: d.fromMemberId, toMemberId: d.toMemberId, amount: Number(d.amount), date: daysAgo(2), note: 'End-of-month settle up' }, T(recorder)));
    }
  }
  await safe('Bilal leaves the lunch club', () => post(`${L.g}/leave`, {}, T('bilal')));
  console.log('  everything settled, then Bilal left: he stays on the old bills as a former member');

  // ── Eid Gifts: brand new, nothing in it yet ──
  step('Split · Eid Gifts (new, empty)');
  await makeGroup('adeel', { name: 'Eid Gifts', currency: 'Rs.', icon: '🎉' }, [{ label: 'Danish', user: 'danish' }, { label: 'Bilal', user: 'bilal' }]);

  await safe('revoke old invite', () => del(`${G.g}/invites/${stale.id}`, T('adeel')));
  await safe('new invite for Areeba', () => post(`${G.g}/invites`, { memberId: G.M.Areeba }, T('adeel')));
  // Adeel has read the lunch club and the empty group; Ghar and Dubai still show "new"
  await safe('mark lunch club read', () => post(`${L.g}/activity/seen`, {}, T('adeel')));
  const groups = await get('/split/groups', T('adeel'));
  const eid = groups.find((x) => x.name === 'Eid Gifts');
  if (eid) await safe('mark Eid Gifts read', () => post(`/split/groups/${eid.id}/activity/seen`, {}, T('adeel')));
  return { ghar, dubai, lunch };
}

// ═════════════════════════════════════════════════════════════════════════════
//  MAIN
// ═════════════════════════════════════════════════════════════════════════════

async function report(token, personal) {
  step('Checking the result');
  const money = (n) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const wallets = await get(`/wallets?accountId=${personal.accountId}`, token);
  console.log('  Wallets:');
  for (const w of wallets) console.log(`    ${w.name.padEnd(26)} ${money(w.currentBalance).padStart(14)}  ${w.archived ? '(archived)' : w.includedInTotal ? '' : '(not in total)'}`);
  const negatives = wallets.filter((w) => Number(w.currentBalance) < 0 && w.type !== 'CARD');
  if (negatives.length) problems.push(`wallets below zero: ${negatives.map((w) => w.name).join(', ')}`);
  const debts = await get(`/debts?accountId=${personal.accountId}`, token);
  console.log(`  Debts: ${debts.length} (${debts.filter((d) => d.status === 'CLOSED').length} closed, ${debts.filter((d) => d.status === 'PARTIAL').length} part-paid, ${debts.filter((d) => d.status === 'OPEN').length} open)`);
  const groups = await get('/split/groups', token);
  for (const g of groups) console.log(`  Split · ${g.name}: ${g.memberCount} members, owe ${g.youOwe}, owed ${g.owedToYou}, ${g.unread} new`);
}

async function main() {
  console.log(`Seeding demo data into ${BASE}`);
  await signUpEveryone();
  const personal = await seedPersonal(PEOPLE.adeel.token);
  await seedFreelance(PEOPLE.adeel.token);
  await seedSplit();
  await report(PEOPLE.adeel.token, personal);

  const lines = [
    'Money Manager — demo logins (made-up people, made-up data)',
    `Backend: ${BASE}`,
    `Password for every demo account: ${PASSWORD}`,
    '',
    ...Object.values(PEOPLE).map((p, i) => `${i === 0 ? 'MAIN DEMO ACCOUNT  ' : 'also in the groups  '}${p.name.padEnd(14)} ${p.email}`),
  ];
  writeFileSync(CREDENTIALS_FILE, lines.join('\n') + '\n');
  console.log(`\n✔ Done${problems.length ? ` — with ${problems.length} problem(s), listed below` : ''}.`);
  console.log(`  Log in as ${PEOPLE.adeel.email}. The password is saved in ${CREDENTIALS_FILE}`);
  if (problems.length) {
    console.log('\nProblems:');
    problems.forEach((p) => console.log(`  - ${p}`));
    process.exit(2);
  }
}

main().catch((err) => {
  console.error(`\n✖ ${err.stack ?? err}`);
  process.exit(1);
});
