import { useEffect } from "react";
import type { Player } from "@/api/room/types";
import { publishMessage } from "@/app/config/web-socket-client";
import { useArena } from "@/app/provider/arena-provider";
import ArenaFrame from "@/components/arena/arena-frame";
import { EMPTY_ARENA } from "@/game3d/types";
import { useUser } from "@/store/user-store";
import { cn } from "@/lib/utils";
import PlayerList from "./player-list";

interface LobbyStageProps {
  roomId: string;
  players: Player[];
  capacity: number;
}

/** 참가자들이 경기장 위에서 기다리는 대기방 화면 */
export default function LobbyStage({
  roomId,
  players,
  capacity,
}: LobbyStageProps) {
  const { scene, isUnavailable } = useArena();
  const myUserId = useUser()?.userId;

  useEffect(() => {
    // 게임에서 막 돌아와 명단을 받기 전이면 있던 캐릭터를 그대로 둔다
    if (!scene || players.length === 0) return;
    scene.sync({
      ...EMPTY_ARENA,
      stage: "LOBBY",
      actors: players.map(
        ({ userId, nickname, look, role, status, choiceNumber }) => ({
          userId,
          nickname,
          look,
          isMe: userId === myUserId,
          isAlive: true,
          isHost: role === "HOST",
          isReady: role === "GUEST" && status === "READY",
          choiceNumber,
        }),
      ),
    });
  }, [scene, players, myUserId]);

  useEffect(() => {
    if (!scene) return;
    scene.setZoneClickHandler(choiceNumber => {
      publishMessage("/app/room/move", { roomId, choiceNumber });
    });
    return () => scene.setZoneClickHandler(null);
  }, [scene, roomId]);

  return (
    <ArenaFrame>
      {/* 3D를 쓸 수 없을 때는 목록으로 보여주고, 평소에는 스크린리더만 읽는다 */}
      <div
        className={cn(
          isUnavailable
            ? "pointer-events-auto mx-auto h-full max-w-md overflow-auto px-4"
            : "sr-only",
        )}
      >
        <PlayerList players={players} capacity={capacity} />
      </div>
    </ArenaFrame>
  );
}
