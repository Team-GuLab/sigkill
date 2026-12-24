import { useGameEnd, useGameQuiz } from "@/store/game-store";
import MuteButton from "./mute-button";
import Ping from "./ping";
import QuizTimer from "./quiz-timer";

export default function QuizBanner() {
  const quiz = useGameQuiz();
  const gameEnd = useGameEnd();

  const getNotice = () => {
    if (gameEnd) return "게임 종료";
    if (quiz) return `${quiz.currentQuizIndex}/${quiz.totalQuizCount}`;
    return "대기 중";
  };

  return (
    // 첫 줄은 대기방 머리글과 높이가 같아 넘어올 때 흔들리지 않는다
    <header className="wide:grid-cols-[1fr_minmax(0,36rem)_1fr] wide:items-start grid grid-cols-[1fr_auto] items-center gap-2">
      <div className="flex h-12 items-center gap-3">
        <span className="font-display text-2xl">{getNotice()}</span>
        <Ping />
      </div>
      <MuteButton className="wide:col-start-3 wide:row-start-1 pointer-events-auto justify-self-end" />
      {quiz && (
        <section
          key={quiz.quizId}
          className="animate-in fade-in slide-in-from-top-1 shadow-soft wide:col-span-1 wide:col-start-2 wide:row-start-1 pointer-events-auto col-span-2 flex flex-col gap-2.5 rounded-3xl bg-white px-4 pt-3 pb-3.5 duration-300"
        >
          <p className="font-display max-h-20 overflow-auto text-center text-[1.0625rem] leading-snug break-keep">
            {quiz.question}
          </p>
          <QuizTimer />
        </section>
      )}
    </header>
  );
}
