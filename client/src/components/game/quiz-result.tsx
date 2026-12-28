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
  className: "bg-destructive text-white",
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

/** 이번 문제의 내 결과. 결과가 나오기 전이면 null */
const useMyResult = () => {
  const phase = useGamePhase();
  const user = useUser();
  if (phase.status !== "QUIZ_RESULT") return null;

  const { quiz, answer, playerResults, newlyDeadIds } = phase;
  const me = playerResults.find(p => p.userId === user?.userId);
  const isNewlyDead = me !== undefined && newlyDeadIds.includes(me.userId);
  const isGameOver =
    quiz.currentQuizIndex === quiz.totalQuizCount ||
    playerResults.every(({ status }) => status === "DEAD");

  return {
    ...(isNewlyDead ? DEAD : RESULTS[me?.quizResult ?? "NONE"]),
    quizId: quiz.quizId,
    explanation: answer.explanation,
    isBecomingGhost: isNewlyDead && !isGameOver,
  };
};

/** 함정이 떨어진 직후 경기장 위에 크게 떴다가 사라지는 내 결과 */
export function QuizVerdict() {
  const result = useMyResult();
  if (!result) return null;
  const { quizId, title, Icon, className } = result;

  return (
    <p
      key={quizId}
      aria-hidden="true"
      className={cn(
        "animate-verdict font-display shadow-soft flat:mx-4 absolute inset-x-0 top-1 mx-auto flex w-fit items-center gap-2 rounded-full bg-white px-7 py-2 text-[2.5rem] leading-tight",
        className,
      )}
    >
      <Icon className="size-9" strokeWidth={2.75} />
      {title}
    </p>
  );
}

/** 문제 카드 아래로 이어져 나오는 내 결과와 해설 */
export function QuizExplanation() {
  const result = useMyResult();
  if (!result) return null;
  const { quizId, title, explanation, isBecomingGhost } = result;

  return (
    // 함정이 떨어지는 장면을 가리거나 결과를 먼저 알리지 않도록 연출이 끝난 뒤 보여준다
    <div
      key={quizId}
      role="alert"
      className="animate-in fade-in slide-in-from-top-6 fill-mode-both shadow-soft flat:fixed flat:inset-x-auto flat:top-36 flat:left-4 flat:mt-0 flat:w-[calc(50vw-52vh)] flat:rounded-3xl flat:pt-3 absolute inset-x-0 top-full -z-10 -mt-6 rounded-b-3xl bg-white px-5 pt-7 pb-3 text-center text-base leading-snug text-balance break-keep delay-3100 duration-300 [@media(max-height:38rem)]:text-sm"
    >
      <span className="sr-only">{title}</span>
      {explanation}
      {isBecomingGhost && (
        <span className="font-display text-destructive block text-sm">
          탈락! 이제 유령으로 계속 풀어요
        </span>
      )}
    </div>
  );
}
