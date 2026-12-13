import { api } from "../lib/api";

export const customerRewardService = {
  list: async (params?: { page?: number; limit?: number; search?: string }) => (await api.get("/customer-rewards", { params })).data.data,
  assign: async (customerId: string, payload: { discountType: string; discountValue: number; validDays: number; code?: string }) => (await api.post(`/customer-rewards/${customerId}`, payload)).data.data.reward,
  revoke: async (id: string) => (await api.patch(`/customer-rewards/${id}/revoke`)).data,
};
