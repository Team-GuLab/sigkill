import { CircleCheck, CircleX, Clock, Lightbulb } from "lucide-react";
import type { QuizResult } from "@/api/game/types";
import { cn } from "@/lib/utils";
import { useGamePhase, useGameQuizRecords } from "@/store/game-store";
import { useUser } from "@/store/user-store";

const NO_RESULT = {
  title: "정답 공개",
  Icon: Lightbulb,
  className: "text-foreground",
};

const RESULTS: Record<QuizResult, typeof NO_RESULT> = {
  CORRECT: {
    title: "정답!",
    Icon: CircleCheck,
    className: "text-success",
  },
  WRONG: {
    title: "오답",
    Icon: CircleX,
    className: "text-destructive",
  },
  NO_SUBMISSION: {
    title: "미제출",
    Icon: Clock,
    className: "text-warning",
  },
  NONE: NO_RESULT,
};

/** 내 결과, 정답, 해설을 한 번에 보여주는 카드 */
export default function QuizResultCard() {
  const phase = useGamePhase();
  const records = useGameQuizRecords();
  const user = useUser();

  if (phase.status !== "QUIZ_RESULT") return null;

  const { quiz, answer, playerResults } = phase;
  const me = playerResults.find(p => p.userId === user?.userId);
  const { title, Icon, className } = RESULTS[me?.quizResult ?? "NONE"];
  // 이번 문제까지 탈락으로 기록된 횟수가 한 번이면 방금 탈락한 것이다
  const deadCount = records.filter(({ playerResults }) =>
    playerResults.some(p => p.userId === user?.userId && p.status === "DEAD"),
  ).length;
  const isLastQuiz = quiz.currentQuizIndex === quiz.totalQuizCount;
  const correctChoice = quiz.choices.find(
    ({ number }) => number === answer.correctChoiceNumber,
  );

  return (
    // 함정이 떨어지는 장면을 가리거나 결과를 먼저 알리지 않도록 연출이 끝난 뒤 보여준다
    <div
      key={quiz.quizId}
      role="alert"
      className="animate-in fade-in slide-in-from-top-2 fill-mode-both shadow-soft rounded-3xl bg-white px-5 py-4 text-sm delay-2200 duration-300"
    >
      <p
        className={cn(
          "font-display flex items-center gap-1.5 text-xl",
          className,
        )}
      >
        <Icon className="size-5 shrink-0" />
        {title}
      </p>
      <p className="mt-1.5 font-semibold break-keep">
        정답 {correctChoice?.number}. {correctChoice?.text}
      </p>
      <p className="text-muted-foreground mt-0.5 break-keep">
        {answer.explanation}
      </p>
      {deadCount === 1 && !isLastQuiz && (
        <p className="text-primary mt-2 font-medium break-keep">
          유령이 되어도 남은 문제를 계속 풀 수 있어요.
        </p>
      )}
    </div>
  );
}
