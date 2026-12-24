import { toast } from "sonner";
import { router } from "@/routes";
import { useRoomStore } from "@/store/room-store";
import { useUserStore } from "@/store/user-store";
import { ROUTE_PATHS } from "@/routes/paths";
import type { ErrorCode, ErrorWebSocketMessage } from "./types";

// 방 목록으로 강제 이동이 필요한 에러 코드
const REDIRECT_TO_ROOM_LIST_CODES = new Set<ErrorCode>([
  "ROOM_NOT_FOUND",
  "ROOM_FULL",
  "ROOM_IN_GAME",
  "ROOM_ALREADY_STARTED",
  "PLAYER_NOT_IN_ANY_ROOM",
  "PLAYER_NOT_IN_ROOM",
]);

// 이미 방에 있는 참가자라면 그대로 머물러도 되는 에러 코드
// - 게임 중이면 끝날 때까지 기다리면 되고, 가득 찼다는 건 봇을 더 부를 수 없다는 뜻이다
const STAY_IN_ROOM_CODES = new Set<ErrorCode>([
  "ROOM_FULL",
  "ROOM_IN_GAME",
  "ROOM_ALREADY_STARTED",
]);

export const handleErrorMessage = (message: ErrorWebSocketMessage) => {
  // 버튼을 연달아 눌러도 같은 알림이 쌓이지 않게 한다
  toast.error(message.message, { id: message.code });

  const { players, reset } = useRoomStore.getState();
  const myUserId = useUserStore.getState().user?.userId;
  const isInRoom = players.some(p => p.userId === myUserId);
  if (isInRoom && STAY_IN_ROOM_CODES.has(message.code)) return;

  if (REDIRECT_TO_ROOM_LIST_CODES.has(message.code)) {
    reset();
    router.navigate(ROUTE_PATHS.ROOM_LIST, { replace: true });
  }
};
