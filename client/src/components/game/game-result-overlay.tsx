import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useGameEnd, useGamePlayers, useGameRoomId } from "@/store/game-store";
import { useUser } from "@/store/user-store";
import { ROUTE_GENERATORS } from "@/routes/paths";
import { Button } from "@/ui/button";
import QuizReview from "./quiz-review";
import { cn } from "@/lib/utils";

const RANK_MEDAL: Record<number, string> = { 1: "🥇", 2: "🥈", 3: "🥉" };

export default function GameResultOverlay() {
  const gameEnd = useGameEnd();
  const players = useGamePlayers();
  const roomId = useGameRoomId();
  const user = useUser();
  const navigate = useNavigate();

  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!gameEnd) return;
    const timer = setTimeout(() => setVisible(true), 3000);
    return () => clearTimeout(timer);
  }, [gameEnd]);

  if (!visible || !gameEnd) return null;

  const sorted = [...gameEnd.rankings].sort((a, b) => a.rank - b.rank);

  const handleClickConfirm = () => {
    navigate(ROUTE_GENERATORS.WAITING_ROOM(roomId ?? ""), { replace: true });
  };

  return (
    <main className="fixed inset-0 z-50 flex flex-col bg-black/90 pb-6">
      {/* 순위표 */}
      <section className="relative z-10 flex flex-1 flex-col overflow-auto p-6">
        <h2 className="mb-4 text-xl font-bold text-white">게임 결과</h2>

        {/* 행 */}
        <div className="flex flex-col gap-1">
          {sorted.map(ranking => {
            const player = players.find(p => p.userId === ranking.userId);
            const isAlive = player?.status === "ALIVE";
            const isMe = ranking.userId === user?.userId;
            const medal = RANK_MEDAL[ranking.rank];

            return (
              <div
                key={ranking.userId}
                className={cn(
                  "grid grid-cols-[3rem_1fr_3.5rem] items-center gap-2 rounded-md px-2 py-2.5",
                  isMe ? "bg-white/15" : "bg-white/5",
                )}
              >
                {/* 순위 */}
                <span className="text-sm font-bold text-white">
                  {medal ?? ranking.rank}
                </span>

                {/* 플레이어. 탈락은 흐리게 표시한다 */}
                <span
                  className={cn(
                    "truncate text-sm",
                    isAlive ? "text-white" : "text-white/60",
                    isMe && "font-semibold underline underline-offset-2",
                  )}
                >
                  {ranking.nickname}
                  {!isAlive && <span className="sr-only">(탈락)</span>}
                </span>

                {/* 점수 */}
                <span className="text-right text-sm font-medium text-white">
                  {ranking.score}
                </span>
              </div>
            );
          })}
        </div>

        <QuizReview />
      </section>

      {/* 확인 버튼 */}
      <div className="relative z-10 flex w-full justify-end p-4">
        <div className="flex-end flex w-full">
          <Button
            size="lg"
            className="text-md w-full tracking-widest"
            onClick={handleClickConfirm}
          >
            확인
          </Button>
        </div>
      </div>
    </main>
  );
}
