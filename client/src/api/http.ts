import { ROUTE_GENERATORS, ROUTE_PATHS } from "@/routes/paths";
import type { APIResponse } from "./types";

/** 응답 없이 멈춘 요청을 끝없이 기다리지 않는다(ms) */
const DEFAULT_TIMEOUT = 10_000;

/** 서버가 보낸 오류 */
export class AppError extends Error {
  code?: string;
  status?: number;
  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/** 서버에 닿지 못했거나 제때 응답을 받지 못한 오류 */
export class NetworkError extends Error {}

/**
 * 다시 로그인해야 하는 에러인지 여부
 * - 서버를 다시 켜면 로그인 세션과 사용자가 함께 사라진다
 */
export const isLoginExpired = ({ status, code }: AppError) =>
  status === 401 || code === "USER_NOT_FOUND";

const goToLogin = () => {
  const { pathname } = window.location;
  const roomId = pathname.match(/^\/waiting-room\/(\w+)/)?.[1];
  if (roomId) {
    // 로그인한 뒤 가려던 방에 바로 들어가게 한다
    window.location.href = ROUTE_GENERATORS.INVITE(roomId);
  } else if (pathname !== "/" && pathname !== ROUTE_PATHS.ADMIN) {
    window.location.href = "/";
  }
};

// nginx가 요청 수를 제한하면 이유 없이 상태 코드만 온다
const getDefaultMessage = (status: number) =>
  status === 429
    ? "시도가 너무 많습니다. 잠시후 다시 시도해주세요."
    : "요청에 실패했습니다.";

const parseBody = (text: string) => {
  try {
    return JSON.parse(text);
  } catch {
    // 서버가 꺼져 있으면 웹 서버가 JSON이 아닌 오류 화면을 보낸다
    return undefined;
  }
};

/**
 * 서버 API를 부르고 응답의 result를 돌려준다
 * @throws {AppError} 서버가 오류로 답한 경우
 * @throws {NetworkError} 응답을 받지 못한 경우
 */
export const request = async <T = void>(
  method: "GET" | "POST" | "PUT" | "PATCH",
  path: string,
  body?: unknown,
  timeout = DEFAULT_TIMEOUT,
): Promise<T> => {
  let response: Response;
  let text: string;
  try {
    response = await fetch(
      `${import.meta.env.VITE_API_BASE_URL || ""}${path}`,
      {
        method,
        credentials: "include",
        headers: {
          Accept: "application/json",
          ...(body !== undefined && { "Content-Type": "application/json" }),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeout),
      },
    );
    text = await response.text();
  } catch (cause) {
    console.error("서버에 연결하지 못했습니다", cause);
    throw new NetworkError("서버에 연결하지 못했습니다.", { cause });
  }

  const data: Partial<APIResponse<T>> | undefined = parseBody(text);
  if (response.ok) return data?.result as T;

  const error = new AppError(
    data?.message ?? getDefaultMessage(response.status),
    data?.code ?? "UNKNOWN_ERROR",
    response.status,
  );
  console.error("서버가 오류로 답했습니다", error);
  if (isLoginExpired(error)) goToLogin();
  throw error;
};

/** 서버가 알려준 이유가 있으면 그대로, 없으면 정해 둔 문구를 보여준다 */
export const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof AppError ? error.message : fallback;
