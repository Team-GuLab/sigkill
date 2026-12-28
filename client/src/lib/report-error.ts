import axios from "axios";
import { AppError } from "@/api/axios";

const MAX_REPORTS = 10;
const reported = new Set<string>();

/**
 * 화면에서 난 오류를 서버에 남긴다
 * - 서버가 보낸 오류는 서버에 이미 있고, 통신 실패는 이용자의 인터넷 문제가 많아 뺀다
 * - 같은 오류가 반복되어도 한 번만 보낸다
 */
export const reportError = (error: unknown) => {
  if (error instanceof AppError || axios.isAxiosError(error)) return;

  const message = String(error).slice(0, 300) || "빈 오류";
  if (reported.has(message) || reported.size >= MAX_REPORTS) return;
  reported.add(message);

  const stack = error instanceof Error ? (error.stack ?? "") : "";
  // 화면을 떠나는 중에도 보내지도록 keepalive를 쓴다
  fetch(`${import.meta.env.VITE_API_BASE_URL || ""}/api/v1/client-errors`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    keepalive: true,
    body: JSON.stringify({
      message,
      stack: stack.slice(0, 3000),
      path: window.location.pathname.slice(0, 200),
    }),
  }).catch(() => {});
};
