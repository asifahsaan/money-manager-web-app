import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { SplitSettlement } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SplitAccessService, outranks } from './split-access.service';
import { SplitActivityService } from './split-activity.service';
import { SplitLedgerService, money } from './split-ledger.service';
import { fromMinor, toMinor } from './split-math';
import { CreateSplitSettlementDto } from './dto/split-bill.dto';

const TX = { timeout: 20000 };

function view(s: SplitSettlement) {
  return {
    id: s.id,
    fromMemberId: s.fromMemberId,
    toMemberId: s.toMemberId,
    amount: fromMinor(toMinor(s.amount)),
    date: s.date.toISOString().slice(0, 10),
    note: s.note,
    createdByMemberId: s.createdByMemberId,
    createdAt: s.createdAt,
  };
}

// Money one member actually handed another to settle up. It only ever changes
// the position between those two people.
@Injectable()
export class SplitSettlementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: SplitAccessService,
    private readonly ledger: SplitLedgerService,
    private readonly activity: SplitActivityService,
  ) {}

  async list(groupId: number, userId: number) {
    await this.access.member(groupId, userId);
    const rows = await this.prisma.splitSettlement.findMany({
      where: { groupId, deletedAt: null },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(view);
  }

  async create(groupId: number, userId: number, dto: CreateSplitSettlementDto) {
    const me = await this.access.member(groupId, userId);
    if (dto.fromMemberId === dto.toMemberId) throw new BadRequestException('A payment needs two different people');
    // You can record your own payments; an admin can record anyone's
    if (me.id !== dto.fromMemberId && me.id !== dto.toMemberId && !outranks(me.role, 'ADMIN')) {
      throw new ForbiddenException('You can only record a payment you made or received');
    }

    const group = await this.prisma.splitGroup.findUnique({ where: { id: groupId }, include: { members: true } });
    if (!group) throw new NotFoundException('Group not found');
    const names = new Map(group.members.map((m) => [m.id, m.displayName]));
    // People who have left can still be paid, or pay, what is outstanding
    if (!names.has(dto.fromMemberId) || !names.has(dto.toMemberId)) throw new BadRequestException('Both people must be in this group');

    const amount = toMinor(dto.amount);
    const created = await this.prisma.$transaction(async (tx) => {
      const before = await this.ledger.pairs(tx, groupId);
      // Money can only settle a debt that exists, and no more than it
      const owed = this.ledger.owed(before, dto.fromMemberId, dto.toMemberId);
      const [payer, payee] = [names.get(dto.fromMemberId), names.get(dto.toMemberId)];
      if (owed <= 0) throw new BadRequestException(`${payer} doesn't owe ${payee} anything right now`);
      if (amount > owed) {
        throw new BadRequestException(`${payer} owes ${payee} ${money(owed, group.currency)}, so a payment can't be more than that`);
      }
      const row = await tx.splitSettlement.create({
        data: {
          groupId,
          fromMemberId: dto.fromMemberId,
          toMemberId: dto.toMemberId,
          amount: fromMinor(amount),
          date: new Date(`${dto.date}T00:00:00.000Z`),
          note: dto.note ?? null,
          createdByMemberId: me.id,
        },
      });
      const after = await this.ledger.pairs(tx, groupId);
      await this.activity.log(tx, {
        groupId,
        actorMemberId: me.id,
        entity: 'SETTLEMENT',
        entityId: row.id,
        action: 'CREATED',
        summary: `${names.get(dto.fromMemberId)} paid ${names.get(dto.toMemberId)} ${money(amount, group.currency)}${dto.note ? ` · ${dto.note}` : ''}`,
        balanceNote: this.ledger.describeChanges(before, after, names, group.currency),
      });
      return row;
    }, TX);
    return view(created);
  }

  async remove(groupId: number, settlementId: number, userId: number): Promise<void> {
    const me = await this.access.member(groupId, userId);
    const old = await this.prisma.splitSettlement.findFirst({ where: { id: settlementId, groupId, deletedAt: null } });
    if (!old) throw new NotFoundException('Payment not found');
    if (old.createdByMemberId !== me.id && !outranks(me.role, 'ADMIN')) {
      throw new ForbiddenException('Only the person who recorded this payment, or a group admin, can undo it');
    }

    const group = await this.prisma.splitGroup.findUnique({ where: { id: groupId }, include: { members: true } });
    if (!group) throw new NotFoundException('Group not found');
    const names = new Map(group.members.map((m) => [m.id, m.displayName]));

    await this.prisma.$transaction(async (tx) => {
      const before = await this.ledger.pairs(tx, groupId);
      await tx.splitSettlement.update({ where: { id: settlementId }, data: { deletedAt: new Date(), deletedByMemberId: me.id } });
      const after = await this.ledger.pairs(tx, groupId);
      await this.activity.log(tx, {
        groupId,
        actorMemberId: me.id,
        entity: 'SETTLEMENT',
        entityId: settlementId,
        action: 'DELETED',
        summary: `removed the payment of ${money(toMinor(old.amount), group.currency)} from ${names.get(old.fromMemberId)} to ${names.get(old.toMemberId)}`,
        balanceNote: this.ledger.describeChanges(before, after, names, group.currency),
      });
    }, TX);
  }
}
