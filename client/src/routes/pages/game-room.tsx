import { AppError } from "@/api/axios";
import { useGameId, useResetGame } from "@/store/game-store";
import { useResetRoom } from "@/store/room-store";
import { useSubscribeGame } from "@/hooks/game/use-subscribe-game";
import { useChoiceSubmission } from "@/hooks/game/use-choice-submission";
import QuizBanner from "@/components/game/quiz-banner";
import QuizTimer from "@/components/game/quiz-timer";
import ArenaStage from "@/components/game/arena-stage";
import QuizResultCard from "@/components/game/quiz-result-card";
import GameEndAlert from "@/components/game/game-end-alert";
import GameResultOverlay from "@/components/game/game-result-overlay";
import { useEffect } from "react";

export default function GameRoom() {
  const gameId = useGameId();
  const resetGame = useResetGame();
  const resetRoom = useResetRoom();
  const { selectedChoiceNumber, isLocked, submitChoice } =
    useChoiceSubmission();

  useSubscribeGame({ gameId: gameId ?? 0 });

  useEffect(() => {
    return () => {
      resetGame();
      resetRoom();
    };
  }, [resetGame, resetRoom]);

  if (!gameId) {
    throw new AppError(
      "진행 중인 게임을 찾을 수 없습니다. 새로고침하면 게임을 이어서 할 수 없습니다.",
    );
  }

  return (
    <div className="flex h-full flex-col">
      <GameResultOverlay />
      {/* 퀴즈 출제 배너 */}
      <section className="relative z-10 mx-auto flex w-full max-w-xl flex-col gap-2">
        <QuizBanner />

        {/* 타이머 게이지 */}
        <QuizTimer />
      </section>

      {/* 3D 경기장. 결과 알림은 경기장 크기가 바뀌지 않도록 위에 겹쳐 표시 */}
      <section className="relative -mx-4 min-h-0 flex-1">
        <ArenaStage
          selectedChoiceNumber={selectedChoiceNumber}
          isLocked={isLocked}
          onSelect={submitChoice}
        />
        <div className="wide:right-auto wide:mx-0 wide:w-[min(20rem,calc(50vw-48vh))] pointer-events-none absolute inset-x-4 top-2 mx-auto max-w-sm">
          <GameEndAlert />
          <QuizResultCard />
        </div>
      </section>
    </div>
  );
}
