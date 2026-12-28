import { Check, ChevronDown, Minus, X } from "lucide-react";
import type { QuizResult } from "@/api/game/types";
import { cn } from "@/lib/utils";
import { type QuizRecord, useGameQuizRecords } from "@/store/game-store";
import { useUser } from "@/store/user-store";

const NO_RESULT = {
  label: "기록 없음",
  Icon: Minus,
  className: "bg-muted text-muted-foreground",
};

const RESULT_MARKS: Record<QuizResult, typeof NO_RESULT> = {
  CORRECT: {
    label: "정답",
    Icon: Check,
    className: "bg-[#d9f1e1] text-[#23633d]",
  },
  WRONG: { label: "오답", Icon: X, className: "bg-[#f8dcdd] text-[#9a2f37]" },
  NONE: NO_RESULT,
};

interface QuizReviewItemProps {
  record: QuizRecord;
  myUserId: number | undefined;
}

function QuizReviewItem({ record, myUserId }: QuizReviewItemProps) {
  const { quiz, answer, playerChoices, playerResults } = record;
  const result =
    playerResults.find(p => p.userId === myUserId)?.quizResult ?? "NONE";
  const { label, Icon, className } = RESULT_MARKS[result];
  const getChoiceText = (choiceNumber: number) =>
    quiz.choices.find(({ number }) => number === choiceNumber)?.text;

  return (
    <details className="group text-sm">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 [&::-webkit-details-marker]:hidden">
        <span
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-full",
            className,
          )}
        >
          <Icon className="size-3.5" strokeWidth={3.4} aria-hidden="true" />
          <span className="sr-only">{label}</span>
        </span>
        <span className="flex-1 break-keep">{quiz.question}</span>
        <ChevronDown className="text-muted-foreground size-4.5 shrink-0 transition-transform group-open:rotate-180" />
      </summary>

      <div className="flex flex-col gap-1 pr-7 pb-3 pl-8.5 break-keep">
        {result === "WRONG" && myUserId !== undefined && (
          <p className="text-destructive font-medium">
            내 답: {getChoiceText(playerChoices[myUserId] ?? 0)}
          </p>
        )}
        <p className="text-success font-medium">
          정답: {getChoiceText(answer.correctChoiceNumber)}
        </p>
        <p className="text-muted-foreground">{answer.explanation}</p>
      </div>
    </details>
  );
}

/** 이번 게임에 나온 문제를 내 답, 정답, 해설과 함께 다시 본다 */
export default function QuizReview() {
  const records = useGameQuizRecords();
  const myUserId = useUser()?.userId;

  if (records.length === 0) return null;

  const correctResults = records
    .flatMap(({ playerResults }) => playerResults)
    .filter(p => p.userId === myUserId && p.quizResult === "CORRECT");
  const ghostCorrectCount = correctResults.filter(
    ({ status }) => status === "DEAD",
  ).length;

  return (
    <section className="border-t-2 pt-3.5 pb-1 not-first:mt-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-[1.1875rem]">문제 다시보기</h2>
        <p className="text-muted-foreground text-sm font-medium">
          {records.length}문제 중 {correctResults.length}개 정답
        </p>
      </div>
      {ghostCorrectCount > 0 && (
        <p className="text-muted-foreground mt-0.5 text-right text-xs">
          유령일 때 맞힌 {ghostCorrectCount}개는 점수에 들어가지 않아요
        </p>
      )}
      {records.map(record => (
        <QuizReviewItem
          key={record.quiz.quizId}
          record={record}
          myUserId={myUserId}
        />
      ))}
    </section>
  );
}
