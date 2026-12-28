import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import { publishMessage } from "@/app/config/web-socket-client";

/** 빠른 시작으로 만든 방에 넣는 봇의 수 */
const BOT_COUNT = 3;

/**
 * 빠른 시작으로 만든 방이면 봇을 채운다
 * @param isReady - 봇을 부를 수 있게 방에 들어갔는지 여부
 */
export const useFillWithBots = (roomId: string, isReady: boolean) => {
  const navigate = useNavigate();
  const { pathname, state } = useLocation();
  const shouldFill = isReady && Boolean(state?.needsBots);

  useEffect(() => {
    if (!shouldFill) return;
    for (let i = 0; i < BOT_COUNT; i++) {
      publishMessage("/app/room/bot", { roomId });
    }
    // 새로고침하거나 봇이 나간 뒤에 다시 채우지 않는다
    navigate(pathname, { replace: true, state: null });
  }, [shouldFill, roomId, pathname, navigate]);
};
