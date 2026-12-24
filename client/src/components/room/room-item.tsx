import type { RoomItem } from "@/api/room/types";
import { AppError } from "@/api/axios";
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
      if (error instanceof AppError) {
        toast.error(error.message);
        return;
      }
      toast.error("방 입장 중 에러가 발생했습니다. 잠시후 다시 시도해주세요.");
    }
  };

  return (
    <button
      type="button"
      disabled={isInGame}
      onClick={handleRoomItemClick}
      className="group focus-visible:ring-ring/50 flex w-full cursor-pointer flex-col items-center rounded-3xl pb-2 outline-none focus-visible:ring-4 disabled:cursor-not-allowed"
    >
      <RoomTray
        playerCount={playerCount}
        className="transition-transform group-enabled:group-hover:-translate-y-1 group-enabled:group-active:scale-97 group-disabled:opacity-60 group-disabled:grayscale-85"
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
