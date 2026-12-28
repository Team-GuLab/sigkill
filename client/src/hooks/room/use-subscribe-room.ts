import { useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { AppError, isLoginExpired } from "@/api/axios";
import { joinRoom } from "@/api/room";
import { subscribeRoom } from "@/api/room/subscribe-room";
import { handleRoomMessage } from "@/api/room/handle-room-message";
import { subscribeError } from "@/api/error/subscribe-error";
import { handleErrorMessage } from "@/api/error/handle-error-message";
import { ROUTE_GENERATORS, ROUTE_PATHS } from "@/routes/paths";
import { useGameTransition } from "@/store/game-store";
import { useUserStore } from "@/store/user-store";
import { useWebSocketSession } from "@/app/provider/web-socket-session-provider";
import { getClient, publishMessage } from "@/app/config/web-socket-client";

const RETRY_DELAY = 1000;
const MAX_RETRY = 8;
const RECONNECT_TOAST_ID = "room-reconnect";

interface UseSubscribeRoomProps {
  roomId: string | undefined;
}

/**
 * 대기방 입장과 구독 관리
 * - 새로고침하거나 주소로 바로 들어와도 참가할 수 있게 연결하기 전에 먼저 입장을 요청한다
 * - 연결이 끊기면 서버가 잠시 자리를 남겨두므로, 방 목록으로 보내지 않고 다시 연결한다
 */
export const useSubscribeRoom = ({ roomId }: UseSubscribeRoomProps) => {
  const navigate = useNavigate();
  const transition = useGameTransition();
  const { connectSession, disconnectSession } = useWebSocketSession();

  const roomUnsubscribe = useRef<(() => void) | undefined>(undefined);
  const errorUnsubscribe = useRef<(() => void) | undefined>(undefined);
  // 게임방 전환 여부 추적: true이면 cleanup에서 구독 유지 + disconnect 생략
  const isTransitioningToGame = useRef(false);

  useEffect(() => {
    if (!roomId) return;

    isTransitioningToGame.current = false;
    let isLeft = false;
    let retryCount = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const goToRoomList = () =>
      navigate(ROUTE_PATHS.ROOM_LIST, { replace: true });

    const retry = () => {
      if (isLeft) return;
      if (retryCount >= MAX_RETRY) {
        toast.error("연결이 끊겨 방 목록으로 돌아왔습니다.");
        goToRoomList();
        return;
      }
      retryCount++;
      toast.loading("다시 연결하는 중", { id: RECONNECT_TOAST_ID });
      clearTimeout(retryTimer);
      retryTimer = setTimeout(enter, RETRY_DELAY);
    };

    const enter = async () => {
      try {
        // 이미 참가한 방이면 서버가 그대로 성공으로 답한다
        if (!getClient().connected) await joinRoom(roomId);
        if (isLeft) return;
        await connectSession(roomId);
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

      // 비정상 종료 감지
      getClient().onWebSocketClose = event => {
        if (event.code === 1000) return;
        if (isTransitioningToGame.current) {
          // 게임 중에 끊기면 서버는 방에서 내보내지 않으므로 대기방으로 돌아가 다시 연결한다
          toast.error("연결이 끊겨 대기방으로 돌아왔습니다.");
          navigate(ROUTE_GENERATORS.WAITING_ROOM(roomId), { replace: true });
          return;
        }
        retry();
      };

      roomUnsubscribe.current = subscribeRoom(roomId, message => {
        if (message.type === "GAME_START") {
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
        if (message.type === "ROOM_SNAPSHOT" && retryCount > 0) {
          retryCount = 0;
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

      errorUnsubscribe.current = subscribeError(error => {
        handleErrorMessage(error);
      });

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
      disconnectSession();
    };
  }, [roomId, navigate, connectSession, disconnectSession, transition]);
};
