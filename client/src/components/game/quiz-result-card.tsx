import { CircleCheck, CircleX, Lightbulb, Skull } from "lucide-react";
import type { QuizResult } from "@/api/game/types";
import { cn } from "@/lib/utils";
import { useGamePhase } from "@/store/game-store";
import { useUser } from "@/store/user-store";

const NO_RESULT = {
  title: "정답 공개",
  Icon: Lightbulb,
  className: "text-foreground",
};

const DEAD = {
  title: "탈락!",
  Icon: Skull,
  className: "text-destructive",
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
  NONE: NO_RESULT,
};

/** 내 결과, 정답, 해설을 한 번에 보여주는 카드 */
export default function QuizResultCard() {
  const phase = useGamePhase();
  const user = useUser();

  if (phase.status !== "QUIZ_RESULT") return null;

  const { quiz, answer, playerResults, newlyDeadIds } = phase;
  const me = playerResults.find(p => p.userId === user?.userId);
  const isNewlyDead = me !== undefined && newlyDeadIds.includes(me.userId);
  const { title, Icon, className } = isNewlyDead
    ? DEAD
    : RESULTS[me?.quizResult ?? "NONE"];
  const isGameOver =
    quiz.currentQuizIndex === quiz.totalQuizCount ||
    playerResults.every(({ status }) => status === "DEAD");
  const correctChoice = quiz.choices.find(
    ({ number }) => number === answer.correctChoiceNumber,
  );

  return (
    // 함정이 떨어지는 장면을 가리거나 결과를 먼저 알리지 않도록 연출이 끝난 뒤 보여준다
    <div
      key={quiz.quizId}
      role="alert"
      className="animate-in fade-in slide-in-from-top-2 fill-mode-both shadow-soft rounded-3xl bg-white px-5 py-3 text-sm delay-2200 duration-300"
    >
      <div className="flex flex-wrap items-center gap-x-3">
        <p
          className={cn(
            "font-display flex items-center gap-1.5 text-2xl",
            className,
          )}
        >
          <Icon className="size-6 shrink-0" />
          {title}
        </p>
        <p className="font-semibold break-keep">
          정답 {correctChoice?.number}. {correctChoice?.text}
        </p>
      </div>
      <p className="text-muted-foreground mt-1 break-keep">
        {answer.explanation}
      </p>
      {isNewlyDead && !isGameOver && (
        <p className="text-primary mt-1 font-medium break-keep">
          게임이 끝날 때까지 유령으로 계속 풀 수 있어요.
        </p>
      )}
    </div>
  );
}
