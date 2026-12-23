import { useEffect, useMemo } from "react";
import { useParams } from "react-router";
import PlayerList from "@/components/room/player-list";
import { MAX_CAPACITY } from "@/constants/room";
import { useUser } from "@/store/user-store";
import GameStartButton from "@/components/room/game-start-button";
import ReadyButton from "@/components/room/ready-button";
import { useSubscribeRoom } from "@/hooks/room/use-subscribe-room";
import { WaitingRoomSkeleton } from "@/components/room/waiting-room-skeleton";
import { GameStartOverlay } from "@/components/room/game-start-overlay";
import { useRoomInfo, usePlayers } from "@/store/room-store";
import LeaveButton from "@/components/room/leave-button";
import AddBotButton from "@/components/room/add-bot-button";
import InviteButton from "@/components/room/invite-button";
import MuteButton from "@/components/game/mute-button";

export default function WaitingRoom() {
  const { roomId } = useParams<{ roomId: string }>();

  const user = useUser();
  const myUserId = user!.userId;

  const { isPending: isRoomSocketPending, isGameStarting } = useSubscribeRoom({
    roomId,
    myUserId,
  });

  useEffect(() => {
    // 첫 문제부터 3D로 볼 수 있도록 미리 받아둔다. 실패하면 게임 화면에서 다시 시도한다
    import("@/game3d/game-scene").catch(() => undefined);
  }, []);

  const roomInfo = useRoomInfo();
  const players = usePlayers();

  const isHost = myUserId
    ? players.find(p => p.userId === myUserId)?.role === "HOST"
    : false;

  const myReadyStatus = myUserId
    ? players.find(p => p.userId === myUserId)?.status === "READY"
    : false;

  // 모든 게스트가 READY 상태인지 확인
  const isAllGuestsReady = useMemo(() => {
    const guests = players.filter(p => p.role === "GUEST");
    if (guests.length === 0) return false;
    return guests.every(p => p.status === "READY");
  }, [players]);

  if (isRoomSocketPending) {
    return <WaitingRoomSkeleton />;
  }

  return (
    <>
      {isGameStarting && <GameStartOverlay />}
      <div className="scrollbar-hide flex h-[calc(100vh-8rem)] flex-col">
        <div className="mb-4 flex-none">
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <h1 className="text-lg font-semibold">
                {roomInfo?.roomTitle || "대기방"}
              </h1>
            </div>
            {roomId && <InviteButton roomId={roomId} />}
            <MuteButton className="m-0" />
          </div>
        </div>

        {/* 플레이어 목록 */}
        <section className="flex-1">
          <h2 className="bg-background sticky top-0 z-10 mb-3 flex items-center py-2 text-sm font-semibold">
            <span className="flex-1">
              참가자 ({players.length}/{roomInfo?.capacity || 0}명)
            </span>
            {isHost && <AddBotButton roomId={roomId} />}
          </h2>
          <PlayerList
            players={players}
            capacity={roomInfo?.capacity || MAX_CAPACITY}
          />
        </section>

        {/* 버튼 */}
        <div className="bg-background sticky bottom-0 flex-none">
          <div className="flex h-10 items-center gap-2">
            <LeaveButton roomId={roomId || ""} />
            {isHost ? (
              <GameStartButton
                roomId={roomId}
                players={players}
                canStart={isAllGuestsReady}
              />
            ) : (
              <ReadyButton roomId={roomId} myReadyStatus={myReadyStatus} />
            )}
          </div>
        </div>
      </div>
    </>
  );
}
