import { useGameEnd, useGameQuiz } from "@/store/game-store";
import ArenaCard from "@/components/arena/arena-card";
import MuteButton from "./mute-button";
import Ping from "./ping";

export default function QuizBanner() {
  const quiz = useGameQuiz();
  const gameEnd = useGameEnd();

  const getNotice = () => {
    if (gameEnd) return "게임 종료";
    if (quiz) return `${quiz.currentQuizIndex}/${quiz.totalQuizCount}`;
    return "대기 중";
  };

  return (
    <ArenaCard>
      {/* 대기방 카드와 높이를 맞춰 넘어올 때 흔들리지 않게 한다 */}
      <div className="flex h-6 items-center gap-3">
        <span className="mr-auto">{getNotice()}</span>
        <Ping />
        <MuteButton />
      </div>
      {quiz && (
        <p
          key={quiz.quizId}
          className="animate-in fade-in slide-in-from-top-1 mt-2 max-h-20 overflow-auto text-center break-keep duration-300"
        >
          {quiz.question}
        </p>
      )}
    </ArenaCard>
  );
}
