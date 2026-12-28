import { useState } from "react";
import { toast } from "sonner";
import { publishMessage } from "@/app/config/web-socket-client";
import { enableSound, playSound } from "@/lib/sound";
import {
  useGameId,
  useGameQuiz,
  useGameQuizEndAnswer,
} from "@/store/game-store";

/**
 * 내 선지 선택 상태와 제출
 * - 하단 버튼과 3D 구역 클릭이 같은 로직을 공유
 */
export const useChoiceSubmission = () => {
  const quiz = useGameQuiz();
  const gameId = useGameId();
  const quizEndAnswer = useGameQuizEndAnswer();
  // 퀴즈가 바뀌면 자동으로 무효화되도록 quizId와 함께 보관
  const [selection, setSelection] = useState<{
    quizId: number;
    choiceNumber: number;
  } | null>(null);

  const isLocked = !gameId || !quiz || !!quizEndAnswer;

  const submitChoice = (choiceNumber: number) => {
    if (isLocked) return;
    const isSent = publishMessage("/app/game/submit", {
      gameId,
      quizId: quiz.quizId,
      choiceNumber,
    });
    if (!isSent) {
      toast.error("연결이 불안정해 답을 보내지 못했습니다. 다시 선택해주세요.");
      return;
    }
    setSelection({ quizId: quiz.quizId, choiceNumber });
    enableSound();
    playSound("SELECT");
  };

  return {
    selectedChoiceNumber:
      selection && selection.quizId === quiz?.quizId
        ? selection.choiceNumber
        : null,
    isLocked,
    submitChoice,
  };
};
