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

// 이미 방에 있는 참가자라면 게임이 끝날 때까지 대기방에서 기다리면 되는 에러 코드
const IN_GAME_CODES = new Set<ErrorCode>([
  "ROOM_IN_GAME",
  "ROOM_ALREADY_STARTED",
]);

export const handleErrorMessage = (message: ErrorWebSocketMessage) => {
  toast.error(message.message);

  const { players, reset } = useRoomStore.getState();
  const myUserId = useUserStore.getState().user?.userId;
  const isInRoom = players.some(p => p.userId === myUserId);
  if (isInRoom && IN_GAME_CODES.has(message.code)) return;

  if (REDIRECT_TO_ROOM_LIST_CODES.has(message.code)) {
    reset();
    router.navigate(ROUTE_PATHS.ROOM_LIST, { replace: true });
  }
};
