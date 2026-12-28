import { useParams } from "react-router";
import { MAX_CAPACITY } from "@/constants/room";
import ArenaPage from "@/components/arena/arena-page";
import SoundButton from "@/components/common/sound-button";
import AddBotButton from "@/components/room/add-bot-button";
import GameStartButton from "@/components/room/game-start-button";
import InviteButton from "@/components/room/invite-button";
import KickButton from "@/components/room/kick-button";
import LeaveButton from "@/components/room/leave-button";
import LobbyStage from "@/components/room/lobby-stage";
import ReadyButton from "@/components/room/ready-button";
import { useEntryAction } from "@/hooks/room/use-entry-action";
import { useHostIdle } from "@/hooks/room/use-host-idle";
import { useMusic } from "@/hooks/use-music";
import { useSubscribeRoom } from "@/hooks/room/use-subscribe-room";
import { useRoomInfo, usePlayers } from "@/store/room-store";
import { useUser } from "@/store/user-store";

export default function WaitingRoom() {
  const { roomId = "" } = useParams();
  const myUserId = useUser()?.userId;
  const roomInfo = useRoomInfo();
  const players = usePlayers();
  useSubscribeRoom({ roomId });
  useMusic("LOBBY");

  const capacity = roomInfo?.capacity ?? MAX_CAPACITY;
  const me = players.find(({ userId }) => userId === myUserId);
  const isHost = me?.role === "HOST";
  useEntryAction(roomId, me);
  useHostIdle(roomId, isHost);
  const guests = players.filter(({ role }) => role === "GUEST");
  const isAllGuestsReady =
    guests.length > 0 && guests.every(({ status }) => status === "READY");

  return (
    <ArenaPage>
      <header className="pointer-events-auto flex h-12 items-center gap-3">
        <LeaveButton roomId={roomId} />
        <div className="mr-auto min-w-0">
          <h1 className="font-display truncate text-2xl leading-tight">
            {roomInfo?.roomTitle}
          </h1>
          {me && (
            <p className="text-muted-foreground text-[0.9375rem] leading-tight font-medium">
              {players.length}/{capacity}
            </p>
          )}
        </div>
        {isHost && <KickButton roomId={roomId} guests={guests} />}
        <SoundButton />
      </header>

      <LobbyStage roomId={roomId} players={players} capacity={capacity} />

      {me && (
        // 좁은 화면에서는 아이콘을 빼서 버튼 글자가 잘리지 않게 한다
        <div className="animate-in fade-in slide-in-from-bottom-4 pointer-events-auto mx-auto flex w-full max-w-xl items-center gap-2 duration-300 max-[26rem]:[&_svg]:hidden">
          {isHost && (
            <AddBotButton roomId={roomId} isFull={players.length >= capacity} />
          )}
          <InviteButton roomId={roomId} />
          {isHost ? (
            <GameStartButton
              roomId={roomId}
              players={players}
              canStart={isAllGuestsReady}
            />
          ) : (
            <ReadyButton
              roomId={roomId}
              myReadyStatus={me.status === "READY"}
            />
          )}
        </div>
      )}
    </ArenaPage>
  );
}
