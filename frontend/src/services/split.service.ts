import apiClient from '@/lib/axios';
import type { ApiResponse } from '@/types';
import type {
  SplitActivityEntry, SplitBalances, SplitExpense, SplitExpenseDetail, SplitExpenseInput, SplitGroupDetail, SplitGroupSummary,
  SplitInvite, SplitInvitePreview, SplitMember, SplitPairLedger, SplitRole, SplitSettlement,
} from '@/types/split';

const data = <T>(res: { data: ApiResponse<T> }) => res.data.data;

export const splitService = {
  async listGroups() {
    return data(await apiClient.get<ApiResponse<SplitGroupSummary[]>>('/split/groups'));
  },
  async getGroup(groupId: number) {
    return data(await apiClient.get<ApiResponse<SplitGroupDetail>>(`/split/groups/${groupId}`));
  },
  async createGroup(body: { name: string; currency?: string; icon?: string; displayName?: string }) {
    return data(await apiClient.post<ApiResponse<SplitGroupDetail>>('/split/groups', body));
  },
  async updateGroup(groupId: number, body: { name?: string; currency?: string; icon?: string; archived?: boolean }) {
    return data(await apiClient.patch<ApiResponse<SplitGroupDetail>>(`/split/groups/${groupId}`, body));
  },
  async deleteGroup(groupId: number) {
    await apiClient.delete(`/split/groups/${groupId}`);
  },
  async leaveGroup(groupId: number) {
    await apiClient.post(`/split/groups/${groupId}/leave`);
  },

  async addMember(groupId: number, displayName: string) {
    return data(await apiClient.post<ApiResponse<SplitMember>>(`/split/groups/${groupId}/members`, { displayName }));
  },
  async updateMember(groupId: number, memberId: number, body: { displayName?: string; role?: SplitRole }) {
    return data(await apiClient.patch<ApiResponse<SplitGroupDetail>>(`/split/groups/${groupId}/members/${memberId}`, body));
  },
  async removeMember(groupId: number, memberId: number) {
    await apiClient.delete(`/split/groups/${groupId}/members/${memberId}`);
  },

  async listInvites(groupId: number) {
    return data(await apiClient.get<ApiResponse<SplitInvite[]>>(`/split/groups/${groupId}/invites`));
  },
  /** Returns the existing live link for that target if there is one. */
  async createInvite(groupId: number, memberId?: number) {
    return data(await apiClient.post<ApiResponse<SplitInvite>>(`/split/groups/${groupId}/invites`, memberId ? { memberId } : {}));
  },
  async revokeInvite(groupId: number, inviteId: number) {
    await apiClient.delete(`/split/groups/${groupId}/invites/${inviteId}`);
  },

  // ── Bills, payments, balances, activity ──

  async listExpenses(groupId: number) {
    return data(await apiClient.get<ApiResponse<SplitExpense[]>>(`/split/groups/${groupId}/expenses`));
  },
  async getExpense(groupId: number, expenseId: number) {
    return data(await apiClient.get<ApiResponse<SplitExpenseDetail>>(`/split/groups/${groupId}/expenses/${expenseId}`));
  },
  async createExpense(groupId: number, body: SplitExpenseInput) {
    return data(await apiClient.post<ApiResponse<SplitExpense>>(`/split/groups/${groupId}/expenses`, body));
  },
  async updateExpense(groupId: number, expenseId: number, body: SplitExpenseInput) {
    return data(await apiClient.patch<ApiResponse<SplitExpense>>(`/split/groups/${groupId}/expenses/${expenseId}`, body));
  },
  async deleteExpense(groupId: number, expenseId: number) {
    await apiClient.delete(`/split/groups/${groupId}/expenses/${expenseId}`);
  },

  async listSettlements(groupId: number) {
    return data(await apiClient.get<ApiResponse<SplitSettlement[]>>(`/split/groups/${groupId}/settlements`));
  },
  async createSettlement(groupId: number, body: { fromMemberId: number; toMemberId: number; amount: number; date: string; note?: string }) {
    return data(await apiClient.post<ApiResponse<SplitSettlement>>(`/split/groups/${groupId}/settlements`, body));
  },
  async deleteSettlement(groupId: number, settlementId: number) {
    await apiClient.delete(`/split/groups/${groupId}/settlements/${settlementId}`);
  },

  async getBalances(groupId: number) {
    return data(await apiClient.get<ApiResponse<SplitBalances>>(`/split/groups/${groupId}/balances`));
  },
  async getPairLedger(groupId: number, a: number, b: number) {
    return data(await apiClient.get<ApiResponse<SplitPairLedger>>(`/split/groups/${groupId}/balances/pair`, { params: { a, b } }));
  },

  async listActivity(groupId: number) {
    return data(await apiClient.get<ApiResponse<SplitActivityEntry[]>>(`/split/groups/${groupId}/activity`));
  },
  async markActivitySeen(groupId: number) {
    await apiClient.post(`/split/groups/${groupId}/activity/seen`);
  },

  async previewInvite(code: string) {
    return data(await apiClient.get<ApiResponse<SplitInvitePreview>>(`/split/invites/${encodeURIComponent(code)}`));
  },
  async acceptInvite(code: string, displayName?: string) {
    return data(
      await apiClient.post<ApiResponse<{ groupId: number; alreadyMember: boolean }>>(
        `/split/invites/${encodeURIComponent(code)}/accept`,
        displayName ? { displayName } : {},
      ),
    );
  },
};
