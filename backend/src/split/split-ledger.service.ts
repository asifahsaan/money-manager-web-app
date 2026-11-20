import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SplitAccessService } from './split-access.service';
import {
  billDebts, debtsFromPairs, diffPairs, fromMinor, memberTotals, pairBalances, toMinor,
  type Amount, type BillInput, type Minor, type SettlementInput,
} from './split-math';

export type Db = PrismaClient | Prisma.TransactionClient;

const dateOnly = (d: Date) => d.toISOString().slice(0, 10);

/** "Rs. 5,000" — the same shape the app shows everywhere. */
export function money(minor: Minor, currency: string): string {
  return `${currency} ${(minor / 100).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

interface Books {
  bills: (BillInput & { title: string; date: Date; createdAt: Date })[];
  settlements: (SettlementInput & { date: Date; note: string | null; createdAt: Date })[];
}

// Reads a group's live bills and payments and turns them into balances.
// Balances are worked out on every read from the stored shares: a household
// group has a few hundred rows, and nothing can drift out of step this way.
@Injectable()
export class SplitLedgerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: SplitAccessService,
  ) {}

  async books(db: Db, groupId: number): Promise<Books> {
    const [expenses, settlements] = await Promise.all([
      db.splitExpense.findMany({
        where: { groupId, deletedAt: null },
        include: { payers: true, items: { include: { shares: true } } },
      }),
      db.splitSettlement.findMany({ where: { groupId, deletedAt: null } }),
    ]);
    return {
      bills: expenses.map((e) => ({
        id: e.id,
        title: e.title,
        date: e.date,
        createdAt: e.createdAt,
        payers: e.payers.map((p): Amount => ({ memberId: p.memberId, amount: toMinor(p.amount) })),
        shares: e.items.flatMap((i) => i.shares.map((s): Amount => ({ memberId: s.memberId, amount: toMinor(s.amount) }))),
      })),
      settlements: settlements.map((s) => ({
        id: s.id,
        fromMemberId: s.fromMemberId,
        toMemberId: s.toMemberId,
        amount: toMinor(s.amount),
        date: s.date,
        note: s.note,
        createdAt: s.createdAt,
      })),
    };
  }

  async pairs(db: Db, groupId: number): Promise<Map<string, Minor>> {
    const { bills, settlements } = await this.books(db, groupId);
    return pairBalances(bills, settlements);
  }

  /**
   * One line per pair of members whose position changed, e.g.
   * "Bilal owes Asif Rs. 5,000 (was: settled up)". Null when nothing moved.
   */
  describeChanges(before: Map<string, Minor>, after: Map<string, Minor>, names: Map<number, string>, currency: string): string | null {
    const name = (id: number) => names.get(id) ?? 'Someone';
    const say = (a: number, b: number, value: Minor) =>
      value === 0 ? 'settled up' : value > 0 ? `${name(a)} owes ${name(b)} ${money(value, currency)}` : `${name(b)} owes ${name(a)} ${money(-value, currency)}`;
    const lines = diffPairs(before, after).map((c) => {
      const now = c.after === 0 ? `${name(c.a)} and ${name(c.b)} are settled up` : say(c.a, c.b, c.after);
      return `${now} (was: ${say(c.a, c.b, c.before)})`;
    });
    return lines.length ? lines.join('\n') : null;
  }

  /** What `from` currently owes `to`; zero or less means nothing. */
  owed(pairs: Map<string, Minor>, from: number, to: number): Minor {
    const value = pairs.get(from < to ? `${from}|${to}` : `${to}|${from}`) ?? 0;
    return from < to ? value : -value;
  }

  /** What one member owes in total and is owed in total, across their pairs. */
  position(pairs: Map<string, Minor>, memberId: number): { youOwe: Minor; owedToYou: Minor } {
    let youOwe = 0;
    let owedToYou = 0;
    for (const d of debtsFromPairs(pairs)) {
      if (d.fromMemberId === memberId) youOwe += d.amount;
      if (d.toMemberId === memberId) owedToYou += d.amount;
    }
    return { youOwe, owedToYou };
  }

  /** A member's net position; zero means they can leave without leaving a debt behind. */
  async netOf(db: Db, groupId: number, memberId: number): Promise<Minor> {
    const { bills, settlements } = await this.books(db, groupId);
    return memberTotals(bills, settlements).get(memberId)?.net ?? 0;
  }

  async hasHistory(db: Db, memberId: number): Promise<boolean> {
    const [paid, shares, settled] = await Promise.all([
      db.splitExpensePayer.count({ where: { memberId } }),
      db.splitShare.count({ where: { memberId } }),
      db.splitSettlement.count({ where: { OR: [{ fromMemberId: memberId }, { toMemberId: memberId }] } }),
    ]);
    return paid + shares + settled > 0;
  }

  // ── API ───────────────────────────────────────────────────────────────

  async balances(groupId: number, userId: number) {
    const me = await this.access.member(groupId, userId);
    const { bills, settlements } = await this.books(this.prisma, groupId);
    const pairs = pairBalances(bills, settlements);
    const totals = memberTotals(bills, settlements);
    const mine = totals.get(me.id) ?? { paid: 0, share: 0, net: 0 };
    const { youOwe, owedToYou } = this.position(pairs, me.id);

    return {
      totalSpent: fromMinor(bills.reduce((t, b) => t + b.payers.reduce((s, p) => s + p.amount, 0), 0)),
      me: {
        memberId: me.id,
        youOwe: fromMinor(youOwe),
        owedToYou: fromMinor(owedToYou),
        paid: fromMinor(mine.paid),
        share: fromMinor(mine.share),
      },
      members: [...totals.entries()].map(([memberId, t]) => ({
        memberId,
        paid: fromMinor(t.paid),
        share: fromMinor(t.share),
        net: fromMinor(t.net),
      })),
      debts: debtsFromPairs(pairs).map((d) => ({ ...d, amount: fromMinor(d.amount) })),
    };
  }

  /**
   * Everything between two members, newest first. Amounts are signed from a's
   * side: positive raised what a owes b, negative lowered it. They add up to `net`.
   */
  async pairLedger(groupId: number, userId: number, a: number, b: number) {
    await this.access.member(groupId, userId);
    if (a === b) throw new BadRequestException('Pick two different members');
    const members = await this.prisma.splitGroupMember.count({ where: { groupId, id: { in: [a, b] } } });
    if (members !== 2) throw new NotFoundException('Member not found');

    const { bills, settlements } = await this.books(this.prisma, groupId);
    type Entry = { type: 'EXPENSE' | 'SETTLEMENT'; id: number; title: string; date: Date; createdAt: Date; amount: Minor };
    const entries: Entry[] = [];

    for (const bill of bills) {
      let amount = 0;
      for (const d of billDebts(bill)) {
        if (d.fromMemberId === a && d.toMemberId === b) amount += d.amount;
        if (d.fromMemberId === b && d.toMemberId === a) amount -= d.amount;
      }
      if (amount !== 0) entries.push({ type: 'EXPENSE', id: bill.id, title: bill.title, date: bill.date, createdAt: bill.createdAt, amount });
    }
    for (const s of settlements) {
      const between = (s.fromMemberId === a && s.toMemberId === b) || (s.fromMemberId === b && s.toMemberId === a);
      if (!between) continue;
      // a paying b lowers what a owes b
      entries.push({ type: 'SETTLEMENT', id: s.id, title: s.note ?? 'Payment', date: s.date, createdAt: s.createdAt, amount: s.fromMemberId === a ? -s.amount : s.amount });
    }

    entries.sort((x, y) => y.date.getTime() - x.date.getTime() || y.createdAt.getTime() - x.createdAt.getTime());
    return {
      a,
      b,
      net: fromMinor(entries.reduce((t, e) => t + e.amount, 0)),
      entries: entries.map((e) => ({ type: e.type, id: e.id, title: e.title, date: dateOnly(e.date), amount: fromMinor(e.amount) })),
    };
  }
}
