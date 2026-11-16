import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SplitGroupMember } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SplitAccessService, outranks } from './split-access.service';
import { SplitActivityService } from './split-activity.service';
import { SplitLedgerService, money } from './split-ledger.service';
import { equalSplit, fromMinor, toMinor, type Amount, type Minor } from './split-math';
import { SaveSplitExpenseDto } from './dto/split-bill.dto';

const TX = { timeout: 20000 };
const dateOnly = (d: Date) => d.toISOString().slice(0, 10);
const asDate = (ymd: string) => new Date(`${ymd}T00:00:00.000Z`);
const sum = (xs: Amount[]) => xs.reduce((t, x) => t + x.amount, 0);

const WITH_PARTS = { payers: true, items: { include: { shares: true }, orderBy: { sortOrder: 'asc' as const } } };
type ExpenseRow = Prisma.SplitExpenseGetPayload<{ include: typeof WITH_PARTS }>;

interface CleanItem {
  name: string;
  amount: Minor;
  splitType: 'EQUAL' | 'EXACT';
  shares: Amount[];
}
interface CleanBill {
  title: string;
  date: string;
  time: string | null;
  category: string | null;
  note: string | null;
  total: Minor;
  items: CleanItem[];
  payers: Amount[];
}

function view(e: ExpenseRow) {
  return {
    id: e.id,
    title: e.title,
    totalAmount: fromMinor(toMinor(e.totalAmount)),
    date: dateOnly(e.date),
    time: e.time,
    category: e.category,
    note: e.note,
    createdByMemberId: e.createdByMemberId,
    updatedByMemberId: e.updatedByMemberId,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
    deleted: e.deletedAt !== null,
    payers: e.payers.map((p) => ({ memberId: p.memberId, amount: fromMinor(toMinor(p.amount)) })),
    items: e.items.map((i) => ({
      id: i.id,
      name: i.name,
      amount: fromMinor(toMinor(i.amount)),
      splitType: i.splitType,
      shares: i.shares.map((s) => ({ memberId: s.memberId, amount: fromMinor(toMinor(s.amount)) })),
    })),
  };
}

/** The stored bill in the same shape as a cleaned request, so the two can be compared. */
function stored(e: ExpenseRow): CleanBill {
  return {
    title: e.title,
    date: dateOnly(e.date),
    time: e.time,
    category: e.category,
    note: e.note,
    total: toMinor(e.totalAmount),
    items: e.items.map((i) => ({
      name: i.name,
      amount: toMinor(i.amount),
      splitType: i.splitType,
      shares: i.shares.map((s) => ({ memberId: s.memberId, amount: toMinor(s.amount) })),
    })),
    payers: e.payers.map((p) => ({ memberId: p.memberId, amount: toMinor(p.amount) })),
  };
}

const byMember = (xs: Amount[]) => [...xs].sort((a, b) => a.memberId - b.memberId).map((x) => `${x.memberId}:${x.amount}`).join(',');
const splitKey = (b: CleanBill) => b.items.map((i) => `${i.amount}[${byMember(i.shares)}]`).join(';');

@Injectable()
export class SplitExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: SplitAccessService,
    private readonly ledger: SplitLedgerService,
    private readonly activity: SplitActivityService,
  ) {}

  async list(groupId: number, userId: number) {
    await this.access.member(groupId, userId);
    const rows = await this.prisma.splitExpense.findMany({ where: { groupId, deletedAt: null }, include: WITH_PARTS });
    rows.sort(
      (a, b) =>
        b.date.getTime() - a.date.getTime() ||
        (b.time ?? '').localeCompare(a.time ?? '') ||
        b.createdAt.getTime() - a.createdAt.getTime(),
    );
    return rows.map(view);
  }

  /** One bill with its full history. Deleted bills still open, so the activity log's links keep working. */
  async detail(groupId: number, expenseId: number, userId: number) {
    await this.access.member(groupId, userId);
    const row = await this.find(groupId, expenseId, true);
    const history = await this.activity.forEntity(this.prisma, 'EXPENSE', expenseId);
    return {
      ...view(row),
      history: history.map((h) => ({
        id: h.id,
        actorMemberId: h.actorMemberId,
        action: h.action,
        summary: h.summary,
        balanceNote: h.balanceNote,
        createdAt: h.createdAt,
      })),
    };
  }

  async create(groupId: number, userId: number, dto: SaveSplitExpenseDto) {
    const me = await this.access.member(groupId, userId);
    const { group, members, names } = await this.groupContext(groupId);
    const bill = this.clean(dto, members, new Set());

    const id = await this.prisma.$transaction(async (tx) => {
      const before = await this.ledger.pairs(tx, groupId);
      const created = await tx.splitExpense.create({
        data: { groupId, createdByMemberId: me.id, ...this.columns(bill), ...this.parts(bill) },
      });
      const after = await this.ledger.pairs(tx, groupId);
      await this.activity.log(tx, {
        groupId,
        actorMemberId: me.id,
        entity: 'EXPENSE',
        entityId: created.id,
        action: 'CREATED',
        summary: `added "${bill.title}" · ${money(bill.total, group.currency)} · paid by ${this.payersLabel(bill.payers, names, group.currency)}`,
        balanceNote: this.ledger.describeChanges(before, after, names, group.currency),
      });
      return created.id;
    }, TX);

    return view(await this.find(groupId, id));
  }

  /** Anyone in the group may correct any bill; the change is logged for everyone to see. */
  async update(groupId: number, expenseId: number, userId: number, dto: SaveSplitExpenseDto) {
    const me = await this.access.member(groupId, userId);
    const old = await this.find(groupId, expenseId);
    const { group, members, names } = await this.groupContext(groupId);
    const was = stored(old);
    // People already on the bill may stay on it even if they have since left the group
    const alreadyOn = new Set([...was.payers, ...was.items.flatMap((i) => i.shares)].map((x) => x.memberId));
    const bill = this.clean(dto, members, alreadyOn);

    const changes = this.describeEdit(was, bill, names, group.currency);
    if (!changes.length) return view(old);

    await this.prisma.$transaction(async (tx) => {
      const before = await this.ledger.pairs(tx, groupId);
      await tx.splitExpenseItem.deleteMany({ where: { expenseId } });
      await tx.splitExpensePayer.deleteMany({ where: { expenseId } });
      await tx.splitExpense.update({
        where: { id: expenseId },
        data: { updatedByMemberId: me.id, ...this.columns(bill), ...this.parts(bill) },
      });
      const after = await this.ledger.pairs(tx, groupId);
      await this.activity.log(tx, {
        groupId,
        actorMemberId: me.id,
        entity: 'EXPENSE',
        entityId: expenseId,
        action: 'EDITED',
        summary: `edited "${was.title}" · ${changes.join(' · ')}`,
        balanceNote: this.ledger.describeChanges(before, after, names, group.currency),
      });
    }, TX);

    return view(await this.find(groupId, expenseId));
  }

  async remove(groupId: number, expenseId: number, userId: number): Promise<void> {
    const me = await this.access.member(groupId, userId);
    const old = await this.find(groupId, expenseId);
    if (old.createdByMemberId !== me.id && !outranks(me.role, 'ADMIN')) {
      throw new ForbiddenException('Only the person who added this bill, or a group admin, can delete it');
    }
    const { group, names } = await this.groupContext(groupId);

    await this.prisma.$transaction(async (tx) => {
      const before = await this.ledger.pairs(tx, groupId);
      await tx.splitExpense.update({ where: { id: expenseId }, data: { deletedAt: new Date(), deletedByMemberId: me.id } });
      const after = await this.ledger.pairs(tx, groupId);
      await this.activity.log(tx, {
        groupId,
        actorMemberId: me.id,
        entity: 'EXPENSE',
        entityId: expenseId,
        action: 'DELETED',
        summary: `deleted "${old.title}" · ${money(toMinor(old.totalAmount), group.currency)}`,
        balanceNote: this.ledger.describeChanges(before, after, names, group.currency),
      });
    }, TX);
  }

  // ── helpers ───────────────────────────────────────────────────────────

  private async find(groupId: number, expenseId: number, includeDeleted = false): Promise<ExpenseRow> {
    const row = await this.prisma.splitExpense.findFirst({
      where: { id: expenseId, groupId, ...(!includeDeleted && { deletedAt: null }) },
      include: WITH_PARTS,
    });
    if (!row) throw new NotFoundException('Bill not found');
    return row;
  }

  private async groupContext(groupId: number) {
    const group = await this.prisma.splitGroup.findUnique({ where: { id: groupId }, include: { members: true } });
    if (!group) throw new NotFoundException('Group not found');
    const members = new Map(group.members.map((m) => [m.id, m]));
    const names = new Map(group.members.map((m) => [m.id, m.displayName]));
    return { group, members, names };
  }

  /**
   * Checks a request and turns it into exact amounts: every item's shares add
   * up to the item, and the payers add up to the bill. Nothing is saved unless
   * all of it balances.
   */
  private clean(dto: SaveSplitExpenseDto, members: Map<number, SplitGroupMember>, alreadyOn: Set<number>): CleanBill {
    const check = (memberId: number) => {
      const m = members.get(memberId);
      if (!m) throw new BadRequestException('Someone on this bill is not in the group');
      if (m.status !== 'ACTIVE' && !alreadyOn.has(memberId)) throw new BadRequestException(`${m.displayName} is no longer in the group`);
    };

    const items = dto.items.map((item): CleanItem => {
      const amount = toMinor(item.amount);
      let shares: Amount[];
      if (item.splitType === 'EQUAL') {
        const ids = item.memberIds ?? [];
        if (!ids.length) throw new BadRequestException(`Choose who "${item.name}" is split between`);
        shares = [...equalSplit(amount, ids).entries()].map(([memberId, share]) => ({ memberId, amount: share }));
      } else {
        const given = (item.shares ?? []).map((s) => ({ memberId: s.memberId, amount: toMinor(s.amount) }));
        if (new Set(given.map((s) => s.memberId)).size !== given.length) throw new BadRequestException(`"${item.name}" lists the same person twice`);
        shares = given.filter((s) => s.amount > 0);
        if (sum(shares) !== amount) {
          throw new BadRequestException(`The amounts for "${item.name}" add up to ${fromMinor(sum(shares))}, but it costs ${fromMinor(amount)}`);
        }
      }
      shares.forEach((s) => check(s.memberId));
      // Paisa left over from an equal split can leave someone on 0: they owe nothing, so they are not listed
      return { name: item.name, amount, splitType: item.splitType, shares: shares.filter((s) => s.amount > 0) };
    });

    const payers = dto.payers.map((p) => ({ memberId: p.memberId, amount: toMinor(p.amount) }));
    if (new Set(payers.map((p) => p.memberId)).size !== payers.length) throw new BadRequestException('The same person is listed twice under "paid by"');
    payers.forEach((p) => check(p.memberId));

    const total = items.reduce((t, i) => t + i.amount, 0);
    if (sum(payers) !== total) {
      throw new BadRequestException(`The paid amounts add up to ${fromMinor(sum(payers))}, but the bill is ${fromMinor(total)}`);
    }

    return {
      title: dto.title,
      date: dto.date,
      time: dto.time ?? null,
      category: dto.category ?? null,
      note: dto.note ?? null,
      total,
      items,
      payers,
    };
  }

  private columns(bill: CleanBill) {
    return {
      title: bill.title,
      totalAmount: fromMinor(bill.total),
      date: asDate(bill.date),
      time: bill.time,
      category: bill.category,
      note: bill.note,
    };
  }

  private parts(bill: CleanBill) {
    return {
      payers: { create: bill.payers.map((p) => ({ memberId: p.memberId, amount: fromMinor(p.amount) })) },
      items: {
        create: bill.items.map((item, sortOrder) => ({
          name: item.name,
          amount: fromMinor(item.amount),
          splitType: item.splitType,
          sortOrder,
          shares: { create: item.shares.map((s) => ({ memberId: s.memberId, amount: fromMinor(s.amount) })) },
        })),
      },
    };
  }

  private payersLabel(payers: Amount[], names: Map<number, string>, currency: string): string {
    const name = (id: number) => names.get(id) ?? 'Someone';
    if (payers.length === 1) return name(payers[0].memberId);
    return [...payers]
      .sort((a, b) => b.amount - a.amount)
      .map((p) => `${name(p.memberId)} (${money(p.amount, currency)})`)
      .join(', ');
  }

  /** What an edit changed, in words. Empty when the bill was saved without changes. */
  private describeEdit(was: CleanBill, now: CleanBill, names: Map<number, string>, currency: string): string[] {
    const parts: string[] = [];
    if (was.title !== now.title) parts.push(`renamed to "${now.title}"`);
    if (was.total !== now.total) parts.push(`amount ${money(was.total, currency)} → ${money(now.total, currency)}`);
    // Who paid, in words. One payer of a bill whose amount changed is still the same payer.
    const [paidBefore, paidNow] = [this.payersLabel(was.payers, names, currency), this.payersLabel(now.payers, names, currency)];
    if (paidBefore !== paidNow) parts.push(`paid by ${paidBefore} → ${paidNow}`);

    const people = (b: CleanBill) =>
      [...new Set(b.items.flatMap((i) => i.shares.map((s) => s.memberId)))]
        .map((id) => names.get(id) ?? 'Someone')
        .sort()
        .join(', ');
    if (people(was) !== people(now)) parts.push(`split between ${people(was)} → ${people(now)}`);
    // Shares always move with the amount; say so only when the amount stayed and the shares still changed
    else if (was.total === now.total && splitKey(was) !== splitKey(now)) parts.push('shares changed');
    // A one-item bill carries its title as the item name, so only itemised bills report this
    const itemNames = (b: CleanBill) => b.items.map((i) => i.name).join('|');
    if (itemNames(was) !== itemNames(now) && (was.items.length > 1 || now.items.length > 1)) parts.push('items changed');
    if (was.date !== now.date) parts.push(`date ${was.date} → ${now.date}`);
    if (was.time !== now.time) parts.push(`time ${was.time ?? 'none'} → ${now.time ?? 'none'}`);
    if (was.category !== now.category) parts.push(`category ${was.category ?? 'none'} → ${now.category ?? 'none'}`);
    if (was.note !== now.note) parts.push('note changed');
    return parts;
  }
}
