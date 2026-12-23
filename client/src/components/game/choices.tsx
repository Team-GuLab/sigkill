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
        ? "border-primary bg-primary hover:bg-primary text-white hover:text-white"
        : "border-slate-300 border-l-6 border-l-(--zone) bg-slate-50 text-slate-700 hover:border-primary-500 hover:bg-primary-50";
    }

    if (number === quizEndAnswer.correctChoiceNumber) {
      return "border-green-500 bg-green-50 text-green-700";
    }
    if (number === selectedChoiceNumber) {
      return "border-red-500 bg-red-50 text-red-700";
    }
    return "border-slate-200 bg-slate-50 text-slate-400";
  };

  return (
    <>
      {quiz?.choices.map(choice => (
        <Button
          key={choice.number}
          variant="outline"
          className={cn(
            "hover:text-secondary relative h-auto min-h-12 border-2 px-3 text-sm font-medium break-keep whitespace-normal",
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
              <Check size={18} strokeWidth={2.5} className="text-green-600" />
            )}
          {quizEndAnswer &&
            choice.number === selectedChoiceNumber &&
            choice.number !== quizEndAnswer.correctChoiceNumber && (
              <X size={18} strokeWidth={2.5} className="text-red-600" />
            )}
        </Button>
      ))}
    </>
  );
}
