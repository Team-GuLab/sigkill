import { useEffect, useMemo } from "react";
import { useNavigate } from "react-router";
import { RotateCw } from "lucide-react";
import type { GameEnd } from "@/api/game/types";
import { useArena } from "@/app/provider/arena-provider";
import ArenaFrame from "@/components/arena/arena-frame";
import ArenaPage from "@/components/arena/arena-page";
import LeaveButton from "@/components/room/leave-button";
import FeedbackButton from "@/components/common/feedback-button";
import SlimeFace from "@/components/common/slime-face";
import { EMPTY_ARENA } from "@/game3d/types";
import type { EntryState } from "@/hooks/room/use-entry-action";
import { cn } from "@/lib/utils";
import { ROUTE_GENERATORS } from "@/routes/paths";
import { useGamePlayers, useGameRoomId } from "@/store/game-store";
import { useUser } from "@/store/user-store";
import { Button } from "@/ui/button";
import QuizReview from "./quiz-review";

/** 시상대에 오르는 사람 수. 나머지는 목록으로 보여준다 */
const PODIUM_SIZE = 3;

interface GameResultProps {
  gameEnd: GameEnd;
}

export default function GameResult({ gameEnd }: GameResultProps) {
  const { scene } = useArena();
  const players = useGamePlayers();
  const roomId = useGameRoomId() ?? "";
  const myUserId = useUser()?.userId;
  const navigate = useNavigate();

  const rankings = useMemo(
    () =>
      gameEnd.rankings
        .map(ranking => ({ ...ranking, isMe: ranking.userId === myUserId }))
        // 동점이 많아 시상대가 모자라면 나를 먼저 올린다
        .sort((a, b) => a.rank - b.rank || Number(b.isMe) - Number(a.isMe)),
    [gameEnd, myUserId],
  );

  const me = rankings.find(({ isMe }) => isMe);

  useEffect(() => {
    scene?.sync({
      ...EMPTY_ARENA,
      stage: "PODIUM",
      actors: [],
      winners: rankings.slice(0, PODIUM_SIZE),
    });
  }, [scene, rankings]);

  const handleRematch = () => {
    navigate(ROUTE_GENERATORS.WAITING_ROOM(roomId), {
      replace: true,
      state: { entryAction: "READY" } satisfies EntryState,
    });
  };

  return (
    <ArenaPage className="wide:flex-row wide:gap-4">
      <div className="flex min-h-0 flex-1 flex-col">
        <header className="pointer-events-auto flex h-12 items-center gap-3">
          <LeaveButton roomId={roomId} />
          <h1 className="font-display mr-auto text-[2rem]">
            <span className="sr-only">게임 결과</span>
            {me && `${me.rank}위 · ${me.score}점`}
          </h1>
          <FeedbackButton className="px-3 text-sm" />
        </header>
        <ArenaFrame />
      </div>

      <main
        className={cn(
          "animate-in fade-in slide-in-from-bottom-8 shadow-soft wide:m-0 wide:max-h-none wide:w-96 wide:rounded-[1.75rem] pointer-events-auto -mx-4 -mb-5 flex flex-col rounded-t-[1.75rem] bg-white duration-500",
          // 시상대가 보일 자리를 남긴다
          scene ? "max-h-[49%]" : "max-h-[90%]",
        )}
      >
        <div className="wide:flex-1 min-h-0 overflow-y-auto px-5 pt-4 pb-4">
          <ol>
            {rankings.map(
              ({ userId, rank, nickname, look, score, isMe }, position) => {
                const isDead =
                  players.find(player => player.userId === userId)?.status ===
                  "DEAD";

                return (
                  <li
                    key={userId}
                    className={cn(
                      "flex h-10 items-center gap-2.5 text-[0.9375rem]",
                      isMe &&
                        "bg-accent -mx-2.5 h-16 rounded-2xl px-3 text-lg font-bold",
                      // 시상대에 보이는 사람은 스크린리더만 읽는다
                      scene && position < PODIUM_SIZE && "sr-only",
                    )}
                  >
                    <span
                      className={cn(
                        "font-display whitespace-nowrap",
                        isMe ? "text-2xl" : "text-muted-foreground",
                      )}
                    >
                      {rank}위
                    </span>
                    <SlimeFace
                      look={look}
                      isDead={isDead}
                      className={isMe ? "size-13" : "size-10"}
                    />
                    <span
                      className={cn(
                        "min-w-0 flex-1 truncate",
                        isMe && "text-primary",
                      )}
                    >
                      {nickname}
                      {isDead && <span className="sr-only">(탈락)</span>}
                    </span>
                    <span>{score}점</span>
                  </li>
                );
              },
            )}
          </ol>
          <QuizReview />
        </div>

        {/* 더 내려 볼 수 있음을 알도록 목록 끝을 흐린다 */}
        <div className="relative px-5 pt-2 pb-5 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-6 before:bg-linear-to-t before:from-white">
          <Button size="lg" className="w-full" onClick={handleRematch}>
            <RotateCw />한 판 더
          </Button>
        </div>
      </main>
    </ArenaPage>
  );
}
