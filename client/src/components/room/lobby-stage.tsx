import { useEffect } from "react";
import type { Player } from "@/api/room/types";
import { useArena } from "@/app/provider/arena-provider";
import ArenaFrame from "@/components/arena/arena-frame";
import { TRAP_TYPES } from "@/game3d/types";
import { useUser } from "@/store/user-store";
import { cn } from "@/lib/utils";
import PlayerList from "./player-list";

interface LobbyStageProps {
  players: Player[];
  capacity: number;
}

/** 참가자들이 경기장 위에서 기다리는 대기방 화면 */
export default function LobbyStage({ players, capacity }: LobbyStageProps) {
  const { scene, isUnavailable } = useArena();
  const myUserId = useUser()?.userId;

  useEffect(() => {
    // 게임에서 막 돌아와 명단을 받기 전이면 있던 캐릭터를 그대로 둔다
    if (!scene || players.length === 0) return;
    scene.sync({
      stage: "LOBBY",
      trap: TRAP_TYPES[0],
      quizDuration: 0,
      choices: [],
      correctChoiceNumber: null,
      actors: players.map(({ userId, nickname, role, status }) => ({
        userId,
        nickname,
        isMe: userId === myUserId,
        isAlive: true,
        isHost: role === "HOST",
        isReady: role === "GUEST" && status === "READY",
        choiceNumber: null,
      })),
    });
  }, [scene, players, myUserId]);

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
