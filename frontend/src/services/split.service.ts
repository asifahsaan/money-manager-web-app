import apiClient from '@/lib/axios';
import type { ApiResponse } from '@/types';
import type { SplitGroupDetail, SplitGroupSummary, SplitInvite, SplitInvitePreview, SplitMember, SplitRole } from '@/types/split';

const data = <T>(res: { data: ApiResponse<T> }) => res.data.data;

export const splitService = {
  async listGroups() {
    return data(await apiClient.get<ApiResponse<SplitGroupSummary[]>>('/split/groups'));
  },
  async getGroup(groupId: number) {
    return data(await apiClient.get<ApiResponse<SplitGroupDetail>>(`/split/groups/${groupId}`));
  },
  async createGroup(body: { name: string; currency?: string; displayName?: string }) {
    return data(await apiClient.post<ApiResponse<SplitGroupDetail>>('/split/groups', body));
  },
  async updateGroup(groupId: number, body: { name?: string; currency?: string; archived?: boolean }) {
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
