import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { createRoom, getRoomList, joinRoom } from "@/api/room";
import { getDefaultRoomTitle } from "@/constants/room";
import { ROUTE_GENERATORS } from "@/routes/paths";
import { useUser } from "@/store/user-store";

/** 한 번에 받을 수 있는 가장 많은 방의 수 */
const MAX_ROOM_COUNT = 100;

const joinOpenRoom = async () => {
  const { rooms } = await getRoomList({ size: MAX_ROOM_COUNT });
  const room = rooms.find(({ canJoin }) => canJoin);
  if (!room) return null;
  try {
    await joinRoom(room.roomId);
    return room.roomId;
  } catch {
    // 그 사이 방이 찼거나 시작됐으면 새 방을 만든다
    return null;
  }
};

/** 기다리는 방이 있으면 들어가고, 없으면 봇과 할 방을 만든다 */
export const useQuickStart = () => {
  const navigate = useNavigate();
  const nickname = useUser()?.nickname;

  return useMutation({
    mutationFn: async () => {
      const openRoomId = await joinOpenRoom();
      if (openRoomId) return { roomId: openRoomId, needsBots: false };
      const { room } = await createRoom({
        roomTitle: getDefaultRoomTitle(nickname),
      });
      return { roomId: room.roomId, needsBots: true };
    },
    onSuccess: ({ roomId, needsBots }) =>
      navigate(ROUTE_GENERATORS.WAITING_ROOM(roomId), {
        replace: true,
        state: { needsBots },
      }),
    onError: error => toast.error(error.message),
  });
};
