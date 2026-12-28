import { axiosInstance } from "../axios";
import type { APIResponse } from "../types";
import type { AdminStats } from "./types";

export const adminLogin = async (password: string): Promise<void> => {
  await axiosInstance.post("/api/v1/admin/login", { password });
};

export const getAdminStats = async (
  includesDevelopers: boolean,
): Promise<AdminStats> => {
  const response = await axiosInstance.get<APIResponse<AdminStats>>(
    "/api/v1/admin/stats",
    { params: { includesDevelopers } },
  );

  return response.data.result;
};

export const markDeveloper = async (
  visitorId: string,
  isDeveloper: boolean,
): Promise<void> => {
  await axiosInstance.put(`/api/v1/admin/visitors/${visitorId}/developer`, {
    isDeveloper,
  });
};
