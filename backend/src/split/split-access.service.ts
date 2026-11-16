import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { SplitGroupMember, SplitRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const RANK: Record<SplitRole, number> = { MEMBER: 1, ADMIN: 2, OWNER: 3 };

export function outranks(role: SplitRole, min: SplitRole): boolean {
  return RANK[role] >= RANK[min];
}

/** What other members may know about a member: never the email or user id. */
export function memberView(m: SplitGroupMember, viewerUserId: number) {
  return {
    id: m.id,
    displayName: m.displayName,
    role: m.role,
    status: m.status,
    isMe: m.userId !== null && m.userId === viewerUserId,
    hasAccount: m.userId !== null,
    joinedAt: m.joinedAt,
  };
}

// The split module's only door: every request goes through member(), which
// checks group membership (not finance-account ownership).
@Injectable()
export class SplitAccessService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The caller's active membership in the group. Non-members get the same 404
   * as a group that doesn't exist, so ids can't be probed.
   */
  async member(groupId: number, userId: number, min: SplitRole = 'MEMBER'): Promise<SplitGroupMember> {
    const me = await this.prisma.splitGroupMember.findFirst({
      where: { groupId, userId, status: 'ACTIVE' },
    });
    if (!me) throw new NotFoundException('Group not found');
    if (!outranks(me.role, min)) {
      throw new ForbiddenException(min === 'OWNER' ? 'Only the group owner can do this' : 'Only a group admin can do this');
    }
    return me;
  }
}
