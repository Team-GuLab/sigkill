import { ChevronDown } from "lucide-react";
import type { QuizResult } from "@/api/game/types";
import { cn } from "@/lib/utils";
import { type QuizRecord, useGameQuizRecords } from "@/store/game-store";
import { useUser } from "@/store/user-store";

const SPECTATED = { label: "관전", className: "bg-white/15 text-white/70" };

const RESULT_BADGES: Record<QuizResult, typeof SPECTATED> = {
  CORRECT: { label: "정답", className: "bg-green-500/30 text-green-400" },
  WRONG: { label: "오답", className: "bg-red-500/30 text-red-400" },
  NO_SUBMISSION: {
    label: "미제출",
    className: "bg-amber-500/30 text-amber-300",
  },
  SKIPPED_DEAD: SPECTATED,
  NONE: SPECTATED,
};

interface QuizReviewItemProps {
  record: QuizRecord;
  myUserId: number | undefined;
}

function QuizReviewItem({ record, myUserId }: QuizReviewItemProps) {
  const { quiz, answer, choiceSubmits, playerResults } = record;
  const result =
    playerResults.find(p => p.userId === myUserId)?.quizResult ?? "NONE";
  const badge = RESULT_BADGES[result];
  const getChoiceText = (choiceNumber: number) =>
    quiz.choices.find(({ number }) => number === choiceNumber)?.text;

  return (
    <details
      // 맞힌 문제는 접어두고 다시 볼 문제만 펼친다
      open={result === "WRONG" || result === "NO_SUBMISSION"}
      className="group rounded-md bg-white/5 px-3 py-2.5 text-sm text-white/80"
    >
      <summary className="flex cursor-pointer list-none items-start gap-2 text-white [&::-webkit-details-marker]:hidden">
        <span
          className={cn(
            "shrink-0 rounded px-1 py-0.5 text-xs font-bold",
            badge.className,
          )}
        >
          {badge.label}
        </span>
        <span className="flex-1 break-keep">{quiz.question}</span>
        <ChevronDown className="size-4 shrink-0 text-white/50 transition-transform group-open:rotate-180" />
      </summary>

      <div className="mt-2 flex flex-col gap-1 break-keep">
        {result === "WRONG" && myUserId !== undefined && (
          <p className="text-red-300">
            내 답: {getChoiceText(choiceSubmits[myUserId] ?? 0)}
          </p>
        )}
        <p className="text-green-300">
          정답: {getChoiceText(answer.correctChoiceNumber)}
        </p>
        <p>{answer.explanation}</p>
      </div>
    </details>
  );
}

/** 이번 게임에 나온 문제를 내 답, 정답, 해설과 함께 다시 본다 */
export default function QuizReview() {
  const records = useGameQuizRecords();
  const myUserId = useUser()?.userId;

  if (records.length === 0) return null;

  return (
    <div className="mt-8">
      <h2 className="mb-3 text-xl font-bold text-white">문제 다시보기</h2>
      <div className="flex flex-col gap-1">
        {records.map(record => (
          <QuizReviewItem
            key={record.quiz.quizId}
            record={record}
            myUserId={myUserId}
          />
        ))}
      </div>
    </div>
  );
}
