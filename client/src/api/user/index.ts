import { getDeviceInfo } from "@/lib/device";
import { axiosInstance } from "../axios";
import type { APIResponse } from "../types";
import type { UpdateUserParams, User } from "./types";

export const guestLogin = async (): Promise<User> => {
  const response = await axiosInstance.post<APIResponse<User>>(
    "/api/v1/users/guest-login",
    getDeviceInfo(),
  );

  return response.data.result;
};

export const updateUser = async (params: UpdateUserParams): Promise<User> => {
  const response = await axiosInstance.patch<APIResponse<User>>(
    "/api/v1/users/me",
    params,
  );

  return response.data.result;
};
