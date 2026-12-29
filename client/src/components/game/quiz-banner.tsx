import { useGameEnd, useGamePhase, useGameQuiz } from "@/store/game-store";
import SoundButton from "@/components/common/sound-button";
import Ping from "./ping";
import { QuizExplanation } from "./quiz-result";
import QuizTimer from "./quiz-timer";

/** 첫 문제를 기다리는 동안 문제 자리에 보여준다 */
const RULE = "정답 칸으로 이동하세요. 틀리면 탈락!";

export default function QuizBanner() {
  const quiz = useGameQuiz();
  const gameEnd = useGameEnd();
  const phase = useGamePhase();
  const answer = phase.status === "QUIZ_RESULT" ? phase.answer : null;
  const correctChoice = quiz?.choices.find(
    ({ number }) => number === answer?.correctChoiceNumber,
  );

  const getNotice = () => {
    if (gameEnd) return "";
    if (quiz) return `${quiz.currentQuizIndex}/${quiz.totalQuizCount}`;
    return "곧 문제가 나와요";
  };

  return (
    // 첫 줄은 대기방 머리글과 높이가 같아 넘어올 때 흔들리지 않는다
    <header className="wide:grid-cols-[1fr_minmax(0,min(44rem,60vw))_1fr] wide:items-start grid grid-cols-[1fr_auto] items-center gap-2">
      <div className="flex h-12 items-center gap-3">
        <span className="font-display text-2xl">{getNotice()}</span>
        <Ping />
      </div>
      <SoundButton className="wide:col-start-3 wide:row-start-1 pointer-events-auto justify-self-end" />
      {gameEnd ? (
        <p className="animate-sign-pop font-display text-primary shadow-soft wide:col-start-2 wide:row-start-1 col-span-2 justify-self-center rounded-3xl bg-white px-9 py-3 text-[2.75rem] leading-tight">
          게임 종료!
        </p>
      ) : (
        <section
          key={quiz?.quizId}
          className="animate-in fade-in slide-in-from-top-1 wide:col-span-1 wide:col-start-2 wide:row-start-1 pointer-events-auto relative isolate z-10 col-span-2 duration-300"
        >
          <div className="shadow-soft flex flex-col gap-1.5 rounded-3xl bg-white px-4 pt-3 pb-2">
            <p className="font-display wide:text-[1.75rem] max-h-34 overflow-auto text-center text-2xl leading-snug text-balance break-keep [@media(max-height:42rem)]:text-xl">
              {quiz?.question ?? RULE}
            </p>
            {/* 두 내용의 높이가 같아 바뀌어도 경기장이 흔들리지 않는다 */}
            {quiz && (
              <div className="flex h-10 items-center justify-center">
                {correctChoice ? (
                  <p className="font-display text-success relative z-10 truncate text-xl">
                    정답 {correctChoice.number}. {correctChoice.text}
                  </p>
                ) : (
                  <QuizTimer />
                )}
              </div>
            )}
          </div>
          <QuizExplanation />
        </section>
      )}
    </header>
  );
}
