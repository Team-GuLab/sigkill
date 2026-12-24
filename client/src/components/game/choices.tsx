import type { CSSProperties } from "react";
import { Check, X } from "lucide-react";
import { ZONES } from "@/game3d/palette";
import { useGameQuiz, useGameQuizEndAnswer } from "@/store/game-store";
import { Button } from "@/ui/button";
import { cn } from "@/lib/utils";

interface ChoicesProps {
  selectedChoiceNumber: number | null;
  isLocked: boolean;
  onSelect: (choiceNumber: number) => void;
}

export default function Choices({
  selectedChoiceNumber,
  isLocked,
  onSelect,
}: ChoicesProps) {
  const quiz = useGameQuiz();
  const quizEndAnswer = useGameQuizEndAnswer();

  const getChoiceClassName = (number: number) => {
    if (!quizEndAnswer) {
      return selectedChoiceNumber === number
        ? "bg-primary text-primary-foreground hover:bg-primary"
        : "border-b-(--zone)";
    }

    if (number === quizEndAnswer.correctChoiceNumber) {
      return "bg-success text-white";
    }
    if (number === selectedChoiceNumber) return "text-destructive";
    return "text-muted-foreground";
  };

  return (
    <>
      {quiz?.choices.map(choice => (
        <Button
          key={choice.number}
          variant="secondary"
          className={cn(
            "h-auto min-h-14 rounded-3xl border-b-6 border-transparent px-4 py-1.5 break-keep whitespace-normal",
            getChoiceClassName(choice.number),
          )}
          // 3D 경기장의 구역 색과 맞춘다
          style={
            {
              "--zone": ZONES[(choice.number - 1) % ZONES.length].skirt,
            } as CSSProperties
          }
          disabled={isLocked}
          onClick={() => onSelect(choice.number)}
        >
          {choice.number}. {choice.text}
          {quizEndAnswer &&
            choice.number === quizEndAnswer.correctChoiceNumber && (
              <Check strokeWidth={2.5} />
            )}
          {quizEndAnswer &&
            choice.number === selectedChoiceNumber &&
            choice.number !== quizEndAnswer.correctChoiceNumber && (
              <X strokeWidth={2.5} />
            )}
        </Button>
      ))}
    </>
  );
}
