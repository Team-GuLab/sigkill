import { useCallback } from "react";
import { useNavigate } from "react-router";
import { publishMessage } from "@/app/config/web-socket-client";
import { ROUTE_PATHS } from "@/routes/paths";

/** 방에서 나가 방 목록으로 돌아간다 */
export const useLeaveRoom = (roomId: string) => {
  const navigate = useNavigate();

  return useCallback(() => {
    publishMessage("/app/room/leave", { roomId });
    navigate(ROUTE_PATHS.ROOM_LIST, { replace: true });
  }, [navigate, roomId]);
};
