import { useEffect } from "react";
import { Outlet } from "react-router";
import {
  disconnectWebSocket,
  dropDeadConnection,
} from "@/app/config/web-socket-client";

/**
 * WebSocket 연결을 함께 쓰는 라우트(WaitingRoom, GameRoom)의 공통 부모
 */
export default function WebSocketSessionLayout() {
  // 게임 중에 다른 화면으로 나가도 뒤에서 재연결을 반복하지 않게 한다
  useEffect(() => () => void disconnectWebSocket(), []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden) dropDeadConnection();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", dropDeadConnection);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", dropDeadConnection);
    };
  }, []);

  return <Outlet />;
}
