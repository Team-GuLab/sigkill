import { AppError } from "@/api/axios";
import { useGameEnd, useGameId, useResetGame } from "@/store/game-store";
import { useResetRoom } from "@/store/room-store";
import { useSubscribeGame } from "@/hooks/game/use-subscribe-game";
import { useMusic } from "@/hooks/use-music";
import { useChoiceSubmission } from "@/hooks/game/use-choice-submission";
import ArenaPage from "@/components/arena/arena-page";
import StartCountdown from "@/components/game/start-countdown";
import QuizBanner from "@/components/game/quiz-banner";
import ArenaStage from "@/components/game/arena-stage";
import QuizResultCard from "@/components/game/quiz-result-card";
import GameResult from "@/components/game/game-result";
import { useEffect, useState } from "react";

/** 경기장에서 우승 연출을 보여준 뒤 결과 화면으로 넘어가는 시간(ms) */
const RESULT_DELAY = 3000;

export default function GameRoom() {
  const gameId = useGameId();
  const resetGame = useResetGame();
  const resetRoom = useResetRoom();
  const { selectedChoiceNumber, isLocked, submitChoice } =
    useChoiceSubmission();

  const gameEnd = useGameEnd();
  const [isResultOpen, setIsResultOpen] = useState(false);

  useSubscribeGame({ gameId: gameId ?? 0 });

  // 우승 연출의 소리가 묻히지 않게 결과 화면이 뜰 때까지 음악을 멈춘다
  const resultMusic = isResultOpen ? "LOBBY" : null;
  useMusic(gameEnd ? resultMusic : "GAME");

  useEffect(() => {
    if (!gameEnd) return;
    const timer = setTimeout(() => setIsResultOpen(true), RESULT_DELAY);
    return () => clearTimeout(timer);
  }, [gameEnd]);

  useEffect(() => {
    return () => {
      resetGame();
      resetRoom();
    };
  }, [resetGame, resetRoom]);

  if (!gameId) {
    throw new AppError("진행 중인 게임이 없습니다.");
  }

  if (gameEnd && isResultOpen) return <GameResult gameEnd={gameEnd} />;

  return (
    <ArenaPage>
      <QuizBanner />

      {/* 결과 알림은 경기장 크기가 바뀌지 않도록 위에 겹쳐 표시 */}
      <ArenaStage
        selectedChoiceNumber={selectedChoiceNumber}
        isLocked={isLocked}
        onSelect={submitChoice}
      >
        <StartCountdown />
        <div className="wide:right-auto wide:mx-0 wide:w-[min(20rem,calc(50vw-48vh))] absolute inset-x-4 top-2 mx-auto max-w-sm">
          <QuizResultCard />
        </div>
      </ArenaStage>
    </ArenaPage>
  );
}
