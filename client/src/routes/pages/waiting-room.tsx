import { useParams } from "react-router";
import { MAX_CAPACITY } from "@/constants/room";
import ArenaCard from "@/components/arena/arena-card";
import ArenaPage from "@/components/arena/arena-page";
import MuteButton from "@/components/game/mute-button";
import AddBotButton from "@/components/room/add-bot-button";
import GameStartButton from "@/components/room/game-start-button";
import InviteButton from "@/components/room/invite-button";
import LeaveButton from "@/components/room/leave-button";
import LobbyStage from "@/components/room/lobby-stage";
import ReadyButton from "@/components/room/ready-button";
import { useSubscribeRoom } from "@/hooks/room/use-subscribe-room";
import { useRoomInfo, usePlayers } from "@/store/room-store";
import { useUser } from "@/store/user-store";

export default function WaitingRoom() {
  const { roomId = "" } = useParams();
  const myUserId = useUser()?.userId;
  const roomInfo = useRoomInfo();
  const players = usePlayers();
  useSubscribeRoom({ roomId });

  const capacity = roomInfo?.capacity ?? MAX_CAPACITY;
  const me = players.find(({ userId }) => userId === myUserId);
  const isHost = me?.role === "HOST";
  const guests = players.filter(({ role }) => role === "GUEST");
  const isAllGuestsReady =
    guests.length > 0 && guests.every(({ status }) => status === "READY");

  return (
    <ArenaPage>
      <div className="mx-auto w-full max-w-xl">
        <ArenaCard>
          <div className="flex h-6 items-center gap-2">
            <h1 className="truncate">{roomInfo?.roomTitle}</h1>
            {me && (
              <span className="mr-auto text-slate-500">
                {players.length}/{capacity}
              </span>
            )}
            {isHost && (
              <AddBotButton
                roomId={roomId}
                isFull={players.length >= capacity}
              />
            )}
            {me && <InviteButton roomId={roomId} />}
            <MuteButton className={me ? undefined : "ml-auto"} />
          </div>
        </ArenaCard>
      </div>

      <LobbyStage players={players} capacity={capacity} />

      <div className="animate-in fade-in slide-in-from-bottom-4 pointer-events-auto mx-auto flex h-12 w-full max-w-xl items-center gap-2 duration-300">
        <LeaveButton roomId={roomId} />
        {isHost && (
          <GameStartButton
            roomId={roomId}
            players={players}
            canStart={isAllGuestsReady}
          />
        )}
        {me && !isHost && (
          <ReadyButton roomId={roomId} myReadyStatus={me.status === "READY"} />
        )}
      </div>
    </ArenaPage>
  );
}
