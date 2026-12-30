import { useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { AppError, isLoginExpired } from "@/api/http";
import { joinRoom } from "@/api/room";
import { subscribeRoom } from "@/api/room/subscribe-room";
import { handleRoomMessage } from "@/api/room/handle-room-message";
import { subscribeError } from "@/api/error/subscribe-error";
import { handleErrorMessage } from "@/api/error/handle-error-message";
import { ROUTE_GENERATORS, ROUTE_PATHS } from "@/routes/paths";
import { useGameStore, useGameTransition } from "@/store/game-store";
import { useUserStore } from "@/store/user-store";
import { useResetRoom } from "@/store/room-store";
import {
  connectWebSocket,
  disconnectWebSocket,
  getClient,
  publishMessage,
} from "@/app/config/web-socket-client";

const RETRY_DELAY = 1000;
/** 엘리베이터나 지하철에서 끊겨도 하던 게임으로 돌아오게 기다리는 시간(ms) */
const RETRY_LIMIT = 60_000;
const RECONNECT_TOAST_ID = "room-reconnect";

const showReconnecting = () =>
  toast.loading("다시 연결하는 중", { id: RECONNECT_TOAST_ID });

interface UseSubscribeRoomProps {
  roomId: string | undefined;
}

/**
 * 대기방 입장과 구독 관리
 * - 새로고침하거나 주소로 바로 들어와도 참가할 수 있게 연결하기 전에 먼저 입장을 요청한다
 * - 연결이 끊기면 서버가 잠시 자리를 남겨두므로, 방 목록으로 보내지 않고 다시 연결한다
 * - 게임 중에 끊겨도 여기로 와서 다시 연결하면 서버가 하던 게임을 다시 알려준다
 */
export const useSubscribeRoom = ({ roomId }: UseSubscribeRoomProps) => {
  const navigate = useNavigate();
  const transition = useGameTransition();
  const resetRoom = useResetRoom();

  const roomUnsubscribe = useRef<(() => void) | undefined>(undefined);
  const errorUnsubscribe = useRef<(() => void) | undefined>(undefined);
  // 게임방 전환 여부 추적: true이면 cleanup에서 구독 유지 + disconnect 생략
  const isTransitioningToGame = useRef(false);

  useEffect(() => {
    if (!roomId) return;

    isTransitioningToGame.current = false;
    let isLeft = false;
    let disconnectedAt: number | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const goToRoomList = () =>
      navigate(ROUTE_PATHS.ROOM_LIST, { replace: true });

    const retry = () => {
      if (isLeft) return;
      disconnectedAt ??= Date.now();
      if (Date.now() - disconnectedAt >= RETRY_LIMIT) {
        toast.error("연결이 끊겨 방 목록으로 돌아왔습니다.");
        goToRoomList();
        return;
      }
      showReconnecting();
      clearTimeout(retryTimer);
      retryTimer = setTimeout(enter, RETRY_DELAY);
    };

    const enter = async () => {
      try {
        // 이미 참가한 방이면 서버가 그대로 성공으로 답한다
        if (!getClient().connected) await joinRoom(roomId);
        if (isLeft) return;
        await connectWebSocket();
        if (isLeft) return;
      } catch (error) {
        if (isLeft) return;
        if (!(error instanceof AppError)) return retry();
        // 로그인 화면으로 이동하는 중이다
        if (isLoginExpired(error)) return;
        toast.error(error.message);
        goToRoomList();
        return;
      }

      // 우리가 끊은 것이 아니면 다시 연결한다. 종료 코드는 정상이어도 상대가 끊은 것일 수 있다
      getClient().onWebSocketClose = () => {
        if (!getClient().active) return;
        if (isTransitioningToGame.current) {
          showReconnecting();
          navigate(ROUTE_GENERATORS.WAITING_ROOM(roomId), { replace: true });
          return;
        }
        retry();
      };

      roomUnsubscribe.current = subscribeRoom(roomId, message => {
        if (message.type === "GAME_START") {
          // 시작하는 순간에 돌아오면 같은 게임을 두 번 알려줄 수 있다
          if (useGameStore.getState().gameId === message.gameId) return;
          isTransitioningToGame.current = true;
          transition({
            type: "GAME_START",
            roomId: message.roomId,
            gameId: message.gameId,
            players: message.payload.players,
          });
          navigate(ROUTE_GENERATORS.GAME_ROOM(message.gameId), {
            replace: true,
            // 새로고침해도 대기방으로 돌아올 수 있게 남겨둔다
            state: { roomId },
          });
          return;
        }
        if (message.type === "ROOM_SNAPSHOT") {
          disconnectedAt = undefined;
          toast.dismiss(RECONNECT_TOAST_ID);
        }
        if (
          message.type === "PLAYER_LEFT" &&
          message.player.userId === useUserStore.getState().user?.userId
        ) {
          // 다른 탭에서 방을 나갔거나 방장이 내보낸 경우
          if (message.reason === "KICKED") {
            toast.error("방장이 방에서 내보냈습니다.");
          }
          goToRoomList();
          return;
        }
        handleRoomMessage(message);
      });

      errorUnsubscribe.current = subscribeError(error =>
        handleErrorMessage(error, goToRoomList),
      );

      publishMessage("/app/room/join", { roomId });
      publishMessage("/app/room/snapshot", { roomId });
    };

    void enter();

    return () => {
      if (isTransitioningToGame.current) {
        // 게임방 전환: 마운트 시 수행한 기존 구독 유지
        return;
      }
      // 방 목록 등 다른 곳으로 이동: 구독 해제 후 연결 종료
      isLeft = true;
      clearTimeout(retryTimer);
      toast.dismiss(RECONNECT_TOAST_ID);
      roomUnsubscribe.current?.();
      errorUnsubscribe.current?.();
      void disconnectWebSocket().then(resetRoom);
    };
  }, [roomId, navigate, resetRoom, transition]);
};
