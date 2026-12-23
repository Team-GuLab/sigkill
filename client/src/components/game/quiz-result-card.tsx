import { CircleCheck, CircleX, Clock, Lightbulb } from "lucide-react";
import type { QuizResult } from "@/api/game/types";
import { cn } from "@/lib/utils";
import { useGamePhase } from "@/store/game-store";
import { useUser } from "@/store/user-store";

const SPECTATOR = {
  title: "정답 공개",
  description: "",
  Icon: Lightbulb,
  className: "text-slate-700",
};

const RESULTS: Record<QuizResult, typeof SPECTATOR> = {
  CORRECT: {
    title: "정답!",
    description: "잘하셨어요:)",
    Icon: CircleCheck,
    className: "text-green-600",
  },
  WRONG: {
    title: "오답",
    description: "이제부터 관전할 수 있어요",
    Icon: CircleX,
    className: "text-red-600",
  },
  NO_SUBMISSION: {
    title: "미제출",
    description: "이제부터 관전할 수 있어요",
    Icon: Clock,
    className: "text-amber-600",
  },
  SKIPPED_DEAD: SPECTATOR,
  NONE: SPECTATOR,
};

/** 내 결과, 정답, 해설을 한 번에 보여주는 카드 */
export default function QuizResultCard() {
  const phase = useGamePhase();
  const user = useUser();

  if (phase.status !== "QUIZ_RESULT") return null;

  const { quiz, answer, playerResults } = phase;
  const me = playerResults.find(p => p.userId === user?.userId);
  const { title, description, Icon, className } =
    RESULTS[me?.quizResult ?? "NONE"];
  const correctChoice = quiz.choices.find(
    ({ number }) => number === answer.correctChoiceNumber,
  );

  return (
    // 함정이 떨어지는 장면을 가리거나 결과를 먼저 알리지 않도록 연출이 끝난 뒤 보여준다
    <div
      key={quiz.quizId}
      role="alert"
      className="animate-in fade-in slide-in-from-top-2 fill-mode-both rounded-xl border bg-white/95 px-4 py-3 text-sm delay-2200 duration-300"
    >
      <p className={cn("flex items-center gap-1.5 font-bold", className)}>
        <Icon className="size-4 shrink-0" />
        {title}
        <span className="text-xs font-normal text-slate-500">
          {description}
        </span>
      </p>
      <p className="mt-1.5 font-semibold break-keep text-slate-900">
        정답 {correctChoice?.number}. {correctChoice?.text}
      </p>
      <p className="mt-0.5 break-keep text-slate-600">{answer.explanation}</p>
    </div>
  );
}
