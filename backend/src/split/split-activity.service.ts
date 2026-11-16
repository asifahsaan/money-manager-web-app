import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SplitAccessService } from './split-access.service';
import type { Db } from './split-ledger.service';

export type ActivityEntity = 'EXPENSE' | 'SETTLEMENT';
export type ActivityAction = 'CREATED' | 'EDITED' | 'DELETED';

// The group's record of who did what. Because anyone may edit any bill, this
// is what keeps that honest: every change is here for every member to see.
@Injectable()
export class SplitActivityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: SplitAccessService,
  ) {}

  log(db: Db, entry: {
    groupId: number;
    actorMemberId: number;
    entity: ActivityEntity;
    entityId: number;
    action: ActivityAction;
    summary: string;
    balanceNote: string | null;
  }) {
    return db.splitActivity.create({ data: entry });
  }

  async list(groupId: number, userId: number, limit = 100) {
    const me = await this.access.member(groupId, userId);
    const rows = await this.prisma.splitActivity.findMany({
      where: { groupId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: Math.min(Math.max(limit, 1), 300),
    });
    const seen = me.lastSeenAt?.getTime() ?? 0;
    return rows.map((r) => ({
      id: r.id,
      actorMemberId: r.actorMemberId,
      entity: r.entity,
      entityId: r.entityId,
      action: r.action,
      summary: r.summary,
      balanceNote: r.balanceNote,
      createdAt: r.createdAt,
      // Someone else's change that this member hasn't looked at yet
      unread: r.actorMemberId !== me.id && r.createdAt.getTime() > seen,
    }));
  }

  /** History of one bill or payment, oldest first. */
  forEntity(db: Db, entity: ActivityEntity, entityId: number) {
    return db.splitActivity.findMany({ where: { entity, entityId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
  }

  async markSeen(groupId: number, userId: number): Promise<void> {
    const me = await this.access.member(groupId, userId);
    await this.prisma.splitGroupMember.update({ where: { id: me.id }, data: { lastSeenAt: new Date() } });
  }

  /** Other people's changes since this member last looked. */
  unreadCount(memberId: number, groupId: number, lastSeenAt: Date | null): Promise<number> {
    return this.prisma.splitActivity.count({
      where: { groupId, actorMemberId: { not: memberId }, ...(lastSeenAt && { createdAt: { gt: lastSeenAt } }) },
    });
  }
}
