import { useGameEnd, useGameQuiz } from "@/store/game-store";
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
    <div className="border-primary shrink-0 rounded-lg border bg-white px-3 pt-2 pb-3 text-sm font-medium text-black">
      <div className="flex items-center gap-3">
        <span className="mr-auto">{getNotice()}</span>
        <Ping />
        <MuteButton />
      </div>
      {quiz && (
        <p className="mt-2 max-h-20 overflow-auto text-center break-keep">
          {quiz.question}
        </p>
      )}
    </div>
  );
}
