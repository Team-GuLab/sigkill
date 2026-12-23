import type { RoomWebSocketMessage } from "./types";
import { useRoomStore } from "@/store/room-store";

/**
 * 대기방 관련 stomp 메시지 핸들러
 * @param message - 방 stomp 메시지
 */
export const handleRoomMessage = (message: RoomWebSocketMessage) => {
  switch (message.type) {
    case "ROOM_SNAPSHOT": {
      const { setRoomInfo, setPlayers, reset } = useRoomStore.getState();
      reset();
      setRoomInfo(message.room);
      setPlayers(message.players);
      break;
    }

    case "PLAYER_JOIN": {
      const { roomInfo, setRoomInfo, players, setPlayers } =
        useRoomStore.getState();

      if (!roomInfo) setRoomInfo(message.room);

      // 중복 방지 후 목록에 추가 (스냅샷에 없는 경우)
      if (!players.some(p => p.userId === message.player.userId)) {
        setPlayers([...players, message.player]);
      }
      break;
    }

    case "PLAYER_LEFT": {
      const { players, setPlayers } = useRoomStore.getState();
      const leftPlayer = message.player;
      setPlayers(players.filter(p => p.userId !== leftPlayer.userId));
      break;
    }

    case "PLAYER_READY": {
      const { players, setPlayers } = useRoomStore.getState();
      const readyPlayer = message.player;
      setPlayers(
        players.map(p =>
          p.userId === readyPlayer?.userId ? { ...p, status: "READY" } : p,
        ),
      );
      break;
    }

    case "PLAYER_UNREADY": {
      const { players, setPlayers } = useRoomStore.getState();
      const unreadyPlayer = message.player;
      setPlayers(
        players.map(p =>
          p.userId === unreadyPlayer?.userId
            ? { ...p, status: "NOT_READY" }
            : p,
        ),
      );
      break;
    }

    case "HOST_CHANGED": {
      const { players, setPlayers } = useRoomStore.getState();
      setPlayers(
        players.map(p => {
          if (p.userId === message.newHost.userId)
            return { ...p, role: "HOST" };
          if (p.userId === message.oldHost.userId)
            return { ...p, role: "GUEST" };
          return p;
        }),
      );
      break;
    }

    default:
      console.warn("Unknown message type:", message);
  }
};
