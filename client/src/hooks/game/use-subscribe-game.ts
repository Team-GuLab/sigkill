import { useEffect } from "react";
import { subscribeGame } from "@/api/game/subscribe-game";
import { handleGameMessage } from "@/api/game/handle-game-message";
import { getClient, publishMessage } from "@/app/config/web-socket-client";

interface UseSubscribeGameParams {
  gameId: number;
}

/**
 * 게임룸 구독 관리
 * - 연결 자체는 WebSocketSessionLayout이 담당
 * - 대기방->게임방 전환 시 WebSocket 연결과 room/error 구독은 유지된 상태로 진입
 * - 이 훅은 game 구독과 메시지 처리만 담당
 */
export const useSubscribeGame = ({ gameId }: UseSubscribeGameParams) => {
  useEffect(() => {
    if (!gameId) return;

    if (!getClient().connected) {
      console.error("WebSocket is not connected");
      return;
    }

    const unsubscribe = subscribeGame(gameId, handleGameMessage);

    // 각 플레이어는 게임 로딩 완료를 서버에 알림
    publishMessage("/app/game/load", { gameId });

    return unsubscribe;
  }, [gameId]);
};
