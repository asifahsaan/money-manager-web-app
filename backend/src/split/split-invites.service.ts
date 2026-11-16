import { randomBytes } from 'crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SplitAccessService } from './split-access.service';
import { assertRoomForMember } from './split-groups.service';
import { AcceptSplitInviteDto, CreateSplitInviteDto } from './dto/split.dto';

const INVITE_DAYS = 30;
const GONE = 'This invite link is no longer valid. Ask for a new one.';

/** An invite that can still be used. */
const live = (now: Date): Prisma.SplitInviteWhereInput => ({ revokedAt: null, usedAt: null, expiresAt: { gt: now } });

@Injectable()
export class SplitInvitesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: SplitAccessService,
  ) {}

  async list(groupId: number, userId: number) {
    await this.access.member(groupId, userId, 'ADMIN');
    const invites = await this.prisma.splitInvite.findMany({
      where: { groupId, ...live(new Date()) },
      include: { member: true },
      orderBy: { createdAt: 'desc' },
    });
    return invites.map((i) => this.view(i, i.member?.displayName ?? null));
  }

  /** One live link per target: asking again returns the same link instead of piling up new ones. */
  async create(groupId: number, userId: number, dto: CreateSplitInviteDto) {
    const me = await this.access.member(groupId, userId, 'ADMIN');
    const memberId = dto.memberId ?? null;

    let forName: string | null = null;
    if (memberId !== null) {
      const target = await this.prisma.splitGroupMember.findFirst({ where: { id: memberId, groupId, status: 'ACTIVE' } });
      if (!target) throw new NotFoundException('Member not found');
      if (target.userId !== null) throw new BadRequestException(`${target.displayName} has already joined`);
      forName = target.displayName;
    }

    const existing = await this.prisma.splitInvite.findFirst({ where: { groupId, memberId, ...live(new Date()) } });
    if (existing) return this.view(existing, forName);

    const invite = await this.prisma.splitInvite.create({
      data: {
        groupId,
        memberId,
        code: randomBytes(18).toString('base64url'),
        createdByMemberId: me.id,
        expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
      },
    });
    return this.view(invite, forName);
  }

  async revoke(groupId: number, inviteId: number, userId: number): Promise<void> {
    await this.access.member(groupId, userId, 'ADMIN');
    const res = await this.prisma.splitInvite.updateMany({
      where: { id: inviteId, groupId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (!res.count) throw new NotFoundException('Invite not found');
  }

  /** What someone holding a link sees before they log in: just enough to recognise the group. */
  async preview(code: string) {
    const invite = await this.findLive(code);
    const [inviter, memberCount] = await Promise.all([
      invite.createdByMemberId
        ? this.prisma.splitGroupMember.findUnique({ where: { id: invite.createdByMemberId } })
        : null,
      this.prisma.splitGroupMember.count({ where: { groupId: invite.groupId, status: 'ACTIVE' } }),
    ]);
    return {
      groupName: invite.group.name,
      invitedBy: inviter?.displayName ?? null,
      forName: invite.member?.displayName ?? null,
      memberCount,
    };
  }

  async accept(code: string, userId: number, dto: AcceptSplitInviteDto) {
    const invite = await this.findLive(code);
    const groupId = invite.groupId;
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    // One row per user per group: someone who was here before gets their old row back
    const mine = await this.prisma.splitGroupMember.findFirst({ where: { groupId, userId } });
    if (mine?.status === 'ACTIVE') return { groupId, alreadyMember: true };
    if (mine?.status === 'REMOVED' && invite.createdAt <= mine.updatedAt) {
      // A link made before the removal must not let the person straight back in
      throw new ForbiddenException('You were removed from this group. Ask an admin for a new invite.');
    }

    await this.prisma.$transaction(async (tx) => {
      if (invite.memberId !== null) {
        // Single use: whoever marks it used first wins
        const used = await tx.splitInvite.updateMany({
          where: { id: invite.id, usedAt: null, revokedAt: null },
          data: { usedAt: new Date(), usedByUserId: userId },
        });
        if (!used.count) throw new ConflictException(GONE);
      }

      if (mine) {
        await tx.splitGroupMember.update({ where: { id: mine.id }, data: { status: 'ACTIVE', joinedAt: new Date() } });
        return;
      }

      if (invite.memberId !== null) {
        const claimed = await tx.splitGroupMember.updateMany({
          where: { id: invite.memberId, groupId, userId: null, status: 'ACTIVE' },
          data: { userId, joinedAt: new Date() },
        });
        if (!claimed.count) throw new ConflictException(GONE);
        return;
      }

      await assertRoomForMember(tx, groupId);
      await tx.splitGroupMember.create({
        data: {
          groupId,
          userId,
          displayName: await this.freeName(tx, groupId, dto.displayName ?? user.name),
          joinedAt: new Date(),
        },
      });
    });

    return { groupId, alreadyMember: false };
  }

  private async findLive(code: string) {
    const invite = await this.prisma.splitInvite.findFirst({
      where: { code, ...live(new Date()) },
      include: { group: true, member: true },
    });
    if (!invite || invite.group.archived) throw new NotFoundException(GONE);
    return invite;
  }

  /** "Ali" when free, otherwise "Ali 2", "Ali 3"… so two members never share a name. */
  private async freeName(tx: Prisma.TransactionClient, groupId: number, wanted: string): Promise<string> {
    const taken = new Set(
      (await tx.splitGroupMember.findMany({ where: { groupId, status: 'ACTIVE' }, select: { displayName: true } })).map((m) =>
        m.displayName.toLowerCase(),
      ),
    );
    const base = wanted.slice(0, 96);
    let name = base;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base} ${n}`;
    return name;
  }

  private view(invite: { id: number; code: string; memberId: number | null; expiresAt: Date; createdAt: Date }, forName: string | null) {
    return {
      id: invite.id,
      code: invite.code,
      memberId: invite.memberId,
      forName,
      expiresAt: invite.expiresAt,
      createdAt: invite.createdAt,
    };
  }
}
