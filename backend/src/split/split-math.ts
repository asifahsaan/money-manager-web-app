// The arithmetic of splitting bills. Pure functions, no database.
//
// Everything is in minor units (paisa) as whole numbers, so nothing is ever
// rounded twice and every total adds up exactly: what the payers paid equals
// what the members owe, and all balances sum to zero.

export type Minor = number;

export function toMinor(amount: { toString(): string } | number | string): Minor {
  return Math.round(Number(amount.toString()) * 100);
}

export function fromMinor(minor: Minor): string {
  return (minor / 100).toFixed(2);
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/**
 * Splits a total equally. When it doesn't divide, the leftover paisa go one
 * each to the first members by id, so the same bill always splits the same way.
 */
export function equalSplit(total: Minor, memberIds: number[]): Map<number, Minor> {
  const ids = [...new Set(memberIds)].sort((a, b) => a - b);
  const out = new Map<number, Minor>();
  if (!ids.length) return out;
  const base = Math.floor(total / ids.length);
  let extra = total - base * ids.length;
  for (const id of ids) {
    out.set(id, base + (extra > 0 ? 1 : 0));
    if (extra > 0) extra--;
  }
  return out;
}

/**
 * Shares out who owes whom in whole paisa: cell [i][j] is what row i gives
 * column j, in proportion to the column sizes. Every row adds up to its row
 * total and every column to its column total (both sides must sum the same).
 */
export function allocate(rows: Minor[], cols: Minor[]): Minor[][] {
  const total = sum(rows);
  if (total !== sum(cols)) throw new Error('allocate: rows and columns must add up to the same total');
  const cells = rows.map(() => cols.map(() => 0));
  if (total === 0) return cells;

  const rowLeft = [...rows];
  const colLeft = [...cols];
  const fractions: { i: number; j: number; rem: bigint }[] = [];
  const T = BigInt(total);

  rows.forEach((r, i) =>
    cols.forEach((c, j) => {
      // BigInt: r * c can exceed what a double holds exactly
      const product = BigInt(r) * BigInt(c);
      const whole = Number(product / T);
      cells[i][j] = whole;
      rowLeft[i] -= whole;
      colLeft[j] -= whole;
      fractions.push({ i, j, rem: product % T });
    }),
  );

  // Hand the leftover paisa to the cells that lost the most to rounding down
  fractions.sort((a, b) => (a.rem === b.rem ? a.i - b.i || a.j - b.j : a.rem > b.rem ? -1 : 1));
  for (const { i, j, rem } of fractions) {
    if (rem > 0n && rowLeft[i] > 0 && colLeft[j] > 0) {
      cells[i][j]++;
      rowLeft[i]--;
      colLeft[j]--;
    }
  }
  // Anything still unplaced goes wherever a row and a column both have room
  for (let i = 0; i < rows.length; i++) {
    for (let j = 0; j < cols.length && rowLeft[i] > 0; j++) {
      const give = Math.min(rowLeft[i], colLeft[j]);
      cells[i][j] += give;
      rowLeft[i] -= give;
      colLeft[j] -= give;
    }
  }
  return cells;
}

export interface Amount {
  memberId: number;
  amount: Minor;
}

export interface BillInput {
  id: number;
  /** Who handed over the money */
  payers: Amount[];
  /** What each person owes for the bill (all its items together) */
  shares: Amount[];
}

export interface SettlementInput {
  id: number;
  fromMemberId: number;
  toMemberId: number;
  amount: Minor;
}

export interface Debt {
  fromMemberId: number;
  toMemberId: number;
  amount: Minor;
}

function totals(list: Amount[]): Map<number, Minor> {
  const map = new Map<number, Minor>();
  for (const { memberId, amount } of list) map.set(memberId, (map.get(memberId) ?? 0) + amount);
  return map;
}

/**
 * Who owes whom because of one bill. Each person's position is what they paid
 * minus their share; those who are short owe those who paid extra, in
 * proportion to how much extra each of them paid.
 */
export function billDebts(bill: BillInput): Debt[] {
  const paid = totals(bill.payers);
  const share = totals(bill.shares);
  const ids = [...new Set([...paid.keys(), ...share.keys()])].sort((a, b) => a - b);

  const short: Amount[] = [];
  const extra: Amount[] = [];
  for (const id of ids) {
    const net = (paid.get(id) ?? 0) - (share.get(id) ?? 0);
    if (net < 0) short.push({ memberId: id, amount: -net });
    else if (net > 0) extra.push({ memberId: id, amount: net });
  }
  if (!short.length || !extra.length) return [];

  const cells = allocate(short.map((s) => s.amount), extra.map((e) => e.amount));
  const debts: Debt[] = [];
  short.forEach((s, i) =>
    extra.forEach((e, j) => {
      if (cells[i][j] > 0) debts.push({ fromMemberId: s.memberId, toMemberId: e.memberId, amount: cells[i][j] });
    }),
  );
  return debts;
}

const pairKey = (a: number, b: number) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * The running position between every two members. The value is signed from
 * the lower member id's side: positive = the lower id owes the higher id.
 */
export function pairBalances(bills: BillInput[], settlements: SettlementInput[]): Map<string, Minor> {
  const pairs = new Map<string, Minor>();
  const owe = (from: number, to: number, amount: Minor) => {
    if (from === to || amount === 0) return;
    const key = pairKey(from, to);
    pairs.set(key, (pairs.get(key) ?? 0) + (from < to ? amount : -amount));
  };
  for (const bill of bills) for (const d of billDebts(bill)) owe(d.fromMemberId, d.toMemberId, d.amount);
  // Paying someone lowers what you owe them — the same as them owing you that much
  for (const s of settlements) owe(s.toMemberId, s.fromMemberId, s.amount);
  return pairs;
}

/** The pairs that still owe something, largest first. */
export function debtsFromPairs(pairs: Map<string, Minor>): Debt[] {
  const debts: Debt[] = [];
  for (const [key, value] of pairs) {
    if (value === 0) continue;
    const [low, high] = key.split('|').map(Number);
    debts.push(value > 0 ? { fromMemberId: low, toMemberId: high, amount: value } : { fromMemberId: high, toMemberId: low, amount: -value });
  }
  return debts.sort((a, b) => b.amount - a.amount || a.fromMemberId - b.fromMemberId || a.toMemberId - b.toMemberId);
}

export interface MemberTotals {
  /** Money this person handed over for bills */
  paid: Minor;
  /** What the bills actually cost this person */
  share: Minor;
  /** Positive = others owe them, negative = they owe others */
  net: Minor;
}

export function memberTotals(bills: BillInput[], settlements: SettlementInput[]): Map<number, MemberTotals> {
  const out = new Map<number, MemberTotals>();
  const at = (id: number) => {
    let t = out.get(id);
    if (!t) out.set(id, (t = { paid: 0, share: 0, net: 0 }));
    return t;
  };
  for (const bill of bills) {
    for (const p of bill.payers) {
      at(p.memberId).paid += p.amount;
      at(p.memberId).net += p.amount;
    }
    for (const s of bill.shares) {
      at(s.memberId).share += s.amount;
      at(s.memberId).net -= s.amount;
    }
  }
  for (const s of settlements) {
    at(s.fromMemberId).net += s.amount;
    at(s.toMemberId).net -= s.amount;
  }
  return out;
}

export interface PairChange {
  /** Lower member id */
  a: number;
  /** Higher member id */
  b: number;
  /** Positive = a owes b */
  before: Minor;
  after: Minor;
}

/** The pairs whose position is different after a change. */
export function diffPairs(before: Map<string, Minor>, after: Map<string, Minor>): PairChange[] {
  const changes: PairChange[] = [];
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const was = before.get(key) ?? 0;
    const now = after.get(key) ?? 0;
    if (was === now) continue;
    const [a, b] = key.split('|').map(Number);
    changes.push({ a, b, before: was, after: now });
  }
  return changes.sort((x, y) => x.a - y.a || x.b - y.b);
}
