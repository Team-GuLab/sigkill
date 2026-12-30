import { HttpResponse } from "msw";
import type { APIResponse } from "@/api/types";

/** 서버와 같은 모양의 응답 */
export const respond = <T>(
  result: T,
  { status = 200, code = "SUCCESS", message = "요청이 성공했습니다." } = {},
) =>
  HttpResponse.json<APIResponse<T>>(
    { timeStamp: new Date().toISOString(), code, message, result },
    { status },
  );
