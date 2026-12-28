import { getDeviceInfo } from "@/lib/device";
import { request } from "../http";
import type { UpdateUserParams, User } from "./types";

export const guestLogin = () =>
  request<User>("POST", "/api/v1/users/guest-login", getDeviceInfo());

export const updateUser = (params: UpdateUserParams) =>
  request<User>("PATCH", "/api/v1/users/me", params);
