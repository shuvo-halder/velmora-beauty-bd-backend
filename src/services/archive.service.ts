import { api } from "../lib/api";

export interface ArchivedItem {
  id: string;
  entityType: "products" | "categories" | "media";
  name: string;
  identifier: string;
  thumbnail?: string | null;
  archivedAt: string;
  createdAt: string;
  metadata?: Record<string, any>;
}

export interface ArchiveListResponse {
  success: boolean;
  data: ArchivedItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    counts: {
      products: number;
      categories: number;
      media: number;
    };
  };
}

export const archiveService = {
  getArchived: async (params: {
    entityType: string;
    page?: number;
    limit?: number;
    search?: string;
  }): Promise<ArchiveListResponse> => {
    const res = await api.get("/archive", { params });
    return res.data;
  },

  restore: async (entityType: string, id: string): Promise<any> => {
    const res = await api.patch(`/archive/${entityType}/${id}/restore`);
    return res.data;
  },

  purge: async (entityType: string, id: string): Promise<any> => {
    const res = await api.delete(`/archive/${entityType}/${id}/purge?confirm=true`);
    return res.data;
  },
};
