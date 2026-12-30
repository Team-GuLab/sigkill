import type { RoomItem } from "@/api/room/types";
import { getErrorMessage } from "@/api/http";
import { toast } from "sonner";
import { useNavigate } from "react-router";
import { ROUTE_GENERATORS } from "@/routes/paths";
import { joinRoom } from "@/api/room";
import RoomTray from "./room-tray";

// 방 목록 내 단건 방
type RoomItemProps = RoomItem;

export default function RoomItem({
  roomId,
  roomTitle,
  playerCount,
  capacity,
  status,
}: RoomItemProps) {
  const isInGame = status === "INGAME";

  const navigate = useNavigate();

  const handleRoomItemClick = async () => {
    try {
      await joinRoom(roomId);

      navigate(ROUTE_GENERATORS.WAITING_ROOM(roomId), { replace: true });
    } catch (error) {
      toast.error(
        getErrorMessage(
          error,
          "방 입장 중 에러가 발생했습니다. 잠시후 다시 시도해주세요.",
        ),
      );
    }
  };

  return (
    <button
      type="button"
      disabled={isInGame}
      onClick={handleRoomItemClick}
      className="group bg-card shadow-soft focus-visible:ring-ring/50 flex w-full cursor-pointer flex-col items-center rounded-3xl pt-2 pb-2.5 transition outline-none focus-visible:ring-4 enabled:active:translate-y-1 enabled:active:shadow-none disabled:cursor-not-allowed disabled:bg-white/55"
    >
      <RoomTray
        playerCount={playerCount}
        className="transition-transform group-enabled:group-hover:-translate-y-1 group-disabled:opacity-60 group-disabled:grayscale-85"
      />
      <span className="font-display max-w-full truncate px-2 text-lg leading-snug">
        {roomTitle}
      </span>
      <span className="text-muted-foreground text-[0.8125rem]">
        #{roomId} · {isInGame ? "게임 중" : `${playerCount}/${capacity}`}
      </span>
    </button>
  );
}
