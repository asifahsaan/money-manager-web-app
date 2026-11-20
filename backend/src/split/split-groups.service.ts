import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SplitAccessService, memberView, outranks } from './split-access.service';
import { SplitLedgerService } from './split-ledger.service';
import { SplitActivityService } from './split-activity.service';
import { fromMinor } from './split-math';
import { AddSplitMemberDto, CreateSplitGroupDto, UpdateSplitGroupDto, UpdateSplitMemberDto } from './dto/split.dto';

type Db = PrismaClient | Prisma.TransactionClient;

export const MAX_GROUP_MEMBERS = 50;
const ROLE_ORDER = { OWNER: 0, ADMIN: 1, MEMBER: 2 } as const;

/** Two active members of a group never share a name: bills are read by name. */
export async function assertNameFree(db: Db, groupId: number, name: string, exceptMemberId?: number): Promise<void> {
  const clash = await db.splitGroupMember.findFirst({
    where: {
      groupId,
      status: 'ACTIVE',
      displayName: { equals: name, mode: 'insensitive' },
      ...(exceptMemberId !== undefined && { id: { not: exceptMemberId } }),
    },
  });
  if (clash) throw new BadRequestException(`There is already a member called "${clash.displayName}" in this group`);
}

export async function assertRoomForMember(db: Db, groupId: number): Promise<void> {
  const count = await db.splitGroupMember.count({ where: { groupId, status: 'ACTIVE' } });
  if (count >= MAX_GROUP_MEMBERS) throw new BadRequestException(`A group can have at most ${MAX_GROUP_MEMBERS} members`);
}

@Injectable()
export class SplitGroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: SplitAccessService,
    private readonly ledger: SplitLedgerService,
    private readonly activity: SplitActivityService,
  ) {}

  // ── Groups ────────────────────────────────────────────────────────────

  async list(userId: number) {
    const memberships = await this.prisma.splitGroupMember.findMany({
      where: { userId, status: 'ACTIVE' },
      include: {
        group: { include: { _count: { select: { members: { where: { status: 'ACTIVE' } } } } } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return Promise.all(
      memberships.map(async ({ group, role, id: memberId, lastSeenAt }) => {
        const [pairs, unread] = await Promise.all([
          this.ledger.pairs(this.prisma, group.id),
          this.activity.unreadCount(memberId, group.id, lastSeenAt),
        ]);
        const { youOwe, owedToYou } = this.ledger.position(pairs, memberId);
        return {
          id: group.id,
          name: group.name,
          currency: group.currency,
          color: group.color,
          icon: group.icon,
          archived: group.archived,
          createdAt: group.createdAt,
          myRole: role,
          memberCount: group._count.members,
          youOwe: fromMinor(youOwe),
          owedToYou: fromMinor(owedToYou),
          unread,
        };
      }),
    );
  }

  async create(userId: number, dto: CreateSplitGroupDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const group = await this.prisma.$transaction(async (tx) => {
      const created = await tx.splitGroup.create({
        data: {
          name: dto.name,
          currency: dto.currency ?? user.defaultCurrency,
          color: dto.color ?? null,
          icon: dto.icon ?? null,
          createdByUserId: userId,
        },
      });
      await tx.splitGroupMember.create({
        data: {
          groupId: created.id,
          userId,
          displayName: dto.displayName ?? user.name,
          role: 'OWNER',
          joinedAt: new Date(),
        },
      });
      return created;
    });
    return this.detail(group.id, userId);
  }

  async detail(groupId: number, userId: number) {
    const me = await this.access.member(groupId, userId);
    const group = await this.prisma.splitGroup.findUnique({
      where: { id: groupId },
      include: { members: true },
    });
    if (!group) throw new NotFoundException('Group not found');

    const members = group.members.filter((m) => m.status === 'ACTIVE').sort(
      (a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.displayName.localeCompare(b.displayName),
    );
    return {
      id: group.id,
      name: group.name,
      currency: group.currency,
      color: group.color,
      icon: group.icon,
      archived: group.archived,
      createdAt: group.createdAt,
      myRole: me.role,
      myMemberId: me.id,
      members: members.map((m) => memberView(m, userId)),
      // People who left or were removed: old bills still need their names
      formerMembers: group.members.filter((m) => m.status !== 'ACTIVE').map((m) => memberView(m, userId)),
      unread: await this.activity.unreadCount(me.id, groupId, me.lastSeenAt),
    };
  }

  async update(groupId: number, userId: number, dto: UpdateSplitGroupDto) {
    await this.access.member(groupId, userId, 'ADMIN');
    await this.prisma.splitGroup.update({
      where: { id: groupId },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.currency !== undefined && { currency: dto.currency }),
        ...(dto.color !== undefined && { color: dto.color || null }),
        ...(dto.icon !== undefined && { icon: dto.icon }),
        ...(dto.archived !== undefined && { archived: dto.archived }),
      },
    });
    return this.detail(groupId, userId);
  }

  async remove(groupId: number, userId: number): Promise<void> {
    await this.access.member(groupId, userId, 'OWNER');
    // Bills and payments go first: they point at members, and the database
    // refuses to drop a member that money records still refer to.
    await this.prisma.$transaction([
      this.prisma.splitExpense.deleteMany({ where: { groupId } }),
      this.prisma.splitSettlement.deleteMany({ where: { groupId } }),
      this.prisma.splitGroup.delete({ where: { id: groupId } }),
    ]);
  }

  // ── Members ───────────────────────────────────────────────────────────

  /** Adds a person by name only. They take the row over when they join by invite. */
  async addPlaceholder(groupId: number, userId: number, dto: AddSplitMemberDto) {
    await this.access.member(groupId, userId, 'ADMIN');
    await assertRoomForMember(this.prisma, groupId);
    await assertNameFree(this.prisma, groupId, dto.displayName);
    const member = await this.prisma.splitGroupMember.create({
      data: { groupId, displayName: dto.displayName },
    });
    return memberView(member, userId);
  }

  async updateMember(groupId: number, memberId: number, userId: number, dto: UpdateSplitMemberDto) {
    const me = await this.access.member(groupId, userId);
    const target = await this.activeMember(groupId, memberId);
    const isSelf = target.id === me.id;

    if (dto.displayName !== undefined && dto.displayName !== target.displayName) {
      if (!isSelf && !outranks(me.role, 'ADMIN')) throw new ForbiddenException('Only a group admin can rename other members');
      await assertNameFree(this.prisma, groupId, dto.displayName, target.id);
    }

    if (dto.role !== undefined && dto.role !== target.role) {
      if (me.role !== 'OWNER') throw new ForbiddenException('Only the group owner can change roles');
      if (isSelf) throw new BadRequestException('To step down, make another member the owner');
      if (target.userId === null) throw new BadRequestException('This person has not joined yet, so they cannot be given a role');
    }

    await this.prisma.$transaction(async (tx) => {
      // Handing over ownership: there is always exactly one owner
      if (dto.role === 'OWNER' && target.role !== 'OWNER') {
        await tx.splitGroupMember.update({ where: { id: me.id }, data: { role: 'ADMIN' } });
      }
      await tx.splitGroupMember.update({
        where: { id: target.id },
        data: {
          ...(dto.displayName !== undefined && { displayName: dto.displayName }),
          ...(dto.role !== undefined && { role: dto.role }),
        },
      });
    });
    return this.detail(groupId, userId);
  }

  async removeMember(groupId: number, memberId: number, userId: number): Promise<void> {
    const me = await this.access.member(groupId, userId, 'ADMIN');
    const target = await this.activeMember(groupId, memberId);

    if (target.id === me.id) throw new BadRequestException('Use "Leave group" to remove yourself');
    if (target.role === 'OWNER') throw new ForbiddenException('The owner cannot be removed');
    if (target.role === 'ADMIN' && me.role !== 'OWNER') throw new ForbiddenException('Only the owner can remove an admin');

    await this.assertSettled(groupId, target.id, `${target.displayName} still has a balance in this group. Settle it first, then remove them.`);

    if (target.userId === null && !(await this.ledger.hasHistory(this.prisma, target.id))) {
      // A placeholder nobody claimed and no bill mentions: nothing to keep
      await this.prisma.splitGroupMember.delete({ where: { id: target.id } });
    } else {
      await this.prisma.splitGroupMember.update({ where: { id: target.id }, data: { status: 'REMOVED', role: 'MEMBER' } });
    }
  }

  async leave(groupId: number, userId: number): Promise<void> {
    const me = await this.access.member(groupId, userId);
    if (me.role === 'OWNER') {
      throw new BadRequestException('You own this group. Make another member the owner first, or delete the group.');
    }
    await this.assertSettled(groupId, me.id, 'You still have a balance in this group. Settle up first, then you can leave.');
    await this.prisma.splitGroupMember.update({ where: { id: me.id }, data: { status: 'LEFT', role: 'MEMBER' } });
  }

  /** Nobody leaves with money still owed either way, so a debt never loses its other side. */
  private async assertSettled(groupId: number, memberId: number, message: string): Promise<void> {
    if ((await this.ledger.netOf(this.prisma, groupId, memberId)) !== 0) throw new BadRequestException(message);
  }

  private async activeMember(groupId: number, memberId: number) {
    const member = await this.prisma.splitGroupMember.findFirst({ where: { id: memberId, groupId, status: 'ACTIVE' } });
    if (!member) throw new NotFoundException('Member not found');
    return member;
  }
}
