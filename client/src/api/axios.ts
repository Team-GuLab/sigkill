import axios, { AxiosError, type AxiosResponse } from "axios";
import { ROUTE_GENERATORS, ROUTE_PATHS } from "@/routes/paths";
import type { APIErrorResponse, APIResponse } from "./types";

export class AppError extends Error {
  code?: string;
  status?: number;
  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/**
 * 다시 로그인해야 하는 에러인지 여부
 * - 서버가 다시 켜지면 세션은 남아도 사용자가 사라져 USER_NOT_FOUND가 온다
 */
export const isLoginExpired = ({ status, code }: AppError) =>
  status === 401 || code === "USER_NOT_FOUND";

export const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "",
  withCredentials: true,
  // 응답 없이 멈춘 요청을 끝없이 기다리지 않는다
  timeout: 10_000,
});

axiosInstance.interceptors.request.use();

axiosInstance.interceptors.response.use(
  (response: AxiosResponse<APIResponse<unknown>>) => {
    return response;
  },
  (error: AxiosError<APIErrorResponse>) => {
    // axios 에러가 아닌 경우 그대로 reject
    if (!axios.isAxiosError(error)) {
      console.error("❎ Not Axios error occurred", error);
      return Promise.reject(error);
    }

    if (error.response) {
      console.error("🅾️ Axios error occurred", error);
      const { status, data } = error.response;

      // 애플리케이션 에러로 변환하여 reject
      const appError = new AppError(
        data?.message ?? "요청에 실패했습니다.",
        data?.code ?? "UNKNOWN_ERROR",
        status,
      );

      if (isLoginExpired(appError)) {
        const { pathname } = window.location;
        const roomId = pathname.match(/^\/waiting-room\/(\w+)/)?.[1];
        if (roomId) {
          // 로그인한 뒤 가려던 방에 바로 들어가게 한다
          window.location.href = ROUTE_GENERATORS.INVITE(roomId);
        } else if (pathname !== "/" && pathname !== ROUTE_PATHS.ADMIN) {
          window.location.href = "/";
        }
      }
      return Promise.reject(appError);
    }

    // 알 수 없는 서버측 에러
    console.error("🤯 An unexpected error occurred", error.toJSON());
    return Promise.reject(error);
  },
);
