import { request } from "../http";
import type { AdminStats } from "./types";

export const adminLogin = (password: string) =>
  request("POST", "/api/v1/admin/login", { password });

export const getAdminStats = (includesDevelopers: boolean) =>
  request<AdminStats>(
    "GET",
    `/api/v1/admin/stats?includesDevelopers=${includesDevelopers}`,
  );

export const markDeveloper = (visitorId: string, isDeveloper: boolean) =>
  request("PUT", `/api/v1/admin/visitors/${visitorId}/developer`, {
    isDeveloper,
  });
