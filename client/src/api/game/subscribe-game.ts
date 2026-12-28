import { subscribeManager } from "@/app/config/stomp-subscribe-manager";
import type { GameWebSocketMessage } from "./types";

/**
 * 게임 관련 웹소켓 메시지 구독
 * - 게임 도중에 돌아온 사람은 풀던 문제를 혼자 다시 받는다
 * @param gameId - 게임 ID
 * @param onMessage - 메시지 수신 콜백
 */
export const subscribeGame = (
  gameId: number,
  onMessage: (data: GameWebSocketMessage) => void,
) => {
  const unsubscribes = [`/topic/game/${gameId}`, "/user/queue/game"].map(
    destination => subscribeManager(destination, onMessage),
  );
  return () => unsubscribes.forEach(unsubscribe => unsubscribe());
};
