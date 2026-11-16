// Split module — shared groups for splitting bills.

export type SplitRole = 'OWNER' | 'ADMIN' | 'MEMBER';

export interface SplitGroupSummary {
  id: number;
  name: string;
  currency: string;
  color: string | null;
  archived: boolean;
  createdAt: string;
  myRole: SplitRole;
  memberCount: number;
}

export interface SplitMember {
  id: number;
  displayName: string;
  role: SplitRole;
  status: 'ACTIVE' | 'LEFT' | 'REMOVED';
  isMe: boolean;
  /** false = added by name only, has not joined with an account yet */
  hasAccount: boolean;
  joinedAt: string | null;
}

export interface SplitGroupDetail extends Omit<SplitGroupSummary, 'memberCount'> {
  myMemberId: number;
  members: SplitMember[];
}

export interface SplitInvite {
  id: number;
  code: string;
  /** The not-yet-joined member this link is for; null = anyone with the link */
  memberId: number | null;
  forName: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface SplitInvitePreview {
  groupName: string;
  invitedBy: string | null;
  forName: string | null;
  memberCount: number;
}
