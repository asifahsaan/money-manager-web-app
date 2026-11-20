// Split module — shared groups for splitting bills.

export type SplitRole = 'OWNER' | 'ADMIN' | 'MEMBER';

export interface SplitGroupSummary {
  id: number;
  name: string;
  currency: string;
  color: string | null;
  /** One emoji from a short fixed list; null = show the initials instead */
  icon: string | null;
  archived: boolean;
  createdAt: string;
  myRole: SplitRole;
  memberCount: number;
  youOwe: string;
  owedToYou: string;
  /** Changes by other members since you last opened the group's activity */
  unread: number;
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

export interface SplitGroupDetail extends Omit<SplitGroupSummary, 'memberCount' | 'youOwe' | 'owedToYou'> {
  myMemberId: number;
  members: SplitMember[];
  /** People who left or were removed; old bills still show their names */
  formerMembers: SplitMember[];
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

// ── Bills, payments, balances (money arrives as strings with 2 decimals) ──

export interface SplitAmount {
  memberId: number;
  amount: string;
}

export type SplitShareType = 'EQUAL' | 'EXACT';

export interface SplitExpenseItem {
  id: number;
  name: string;
  amount: string;
  splitType: SplitShareType;
  shares: SplitAmount[];
}

export interface SplitExpense {
  id: number;
  title: string;
  totalAmount: string;
  date: string; // YYYY-MM-DD
  time: string | null; // HH:MM
  category: string | null;
  note: string | null;
  createdByMemberId: number;
  updatedByMemberId: number | null;
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
  payers: SplitAmount[];
  items: SplitExpenseItem[];
}

export interface SplitHistoryEntry {
  id: number;
  actorMemberId: number;
  action: 'CREATED' | 'EDITED' | 'DELETED';
  summary: string;
  /** One line per pair of members whose balance moved */
  balanceNote: string | null;
  createdAt: string;
}

export interface SplitExpenseDetail extends SplitExpense {
  history: SplitHistoryEntry[];
}

/** What the bill form sends: the whole bill every time. */
export interface SplitExpenseInput {
  title: string;
  date: string;
  time?: string;
  category?: string;
  note?: string;
  items: { name: string; amount: number; splitType: SplitShareType; memberIds?: number[]; shares?: { memberId: number; amount: number }[] }[];
  payers: { memberId: number; amount: number }[];
}

export interface SplitSettlement {
  id: number;
  fromMemberId: number;
  toMemberId: number;
  amount: string;
  date: string;
  note: string | null;
  createdByMemberId: number;
  createdAt: string;
}

export interface SplitDebt {
  fromMemberId: number;
  toMemberId: number;
  amount: string;
}

export interface SplitBalances {
  totalSpent: string;
  me: { memberId: number; youOwe: string; owedToYou: string; paid: string; share: string };
  /** net: positive = others owe them, negative = they owe */
  members: { memberId: number; paid: string; share: string; net: string }[];
  debts: SplitDebt[];
}

export interface SplitPairLedger {
  a: number;
  b: number;
  /** Positive = a owes b */
  net: string;
  entries: { type: 'EXPENSE' | 'SETTLEMENT'; id: number; title: string; date: string; amount: string }[];
}

export interface SplitActivityEntry extends SplitHistoryEntry {
  entity: 'EXPENSE' | 'SETTLEMENT';
  entityId: number;
  /** Someone else's change you haven't looked at yet */
  unread: boolean;
}
