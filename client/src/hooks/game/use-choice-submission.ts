import { useState } from "react";
import { publishMessage } from "@/app/config/web-socket-client";
import {
  useGameId,
  useGamePlayers,
  useGameQuiz,
  useGameQuizEndAnswer,
} from "@/store/game-store";
import { useUser } from "@/store/user-store";

/**
 * 내 선지 선택 상태와 제출
 * - 하단 버튼과 3D 구역 클릭이 같은 로직을 공유
 */
export const useChoiceSubmission = () => {
  const quiz = useGameQuiz();
  const gameId = useGameId();
  const quizEndAnswer = useGameQuizEndAnswer();
  const players = useGamePlayers();
  const user = useUser();
  // 퀴즈가 바뀌면 자동으로 무효화되도록 quizId와 함께 보관
  const [selection, setSelection] = useState<{
    quizId: number;
    choiceNumber: number;
  } | null>(null);

  const isCurrentPlayerDead =
    players.find(p => p.userId === user?.userId)?.status === "DEAD";
  const isLocked = !gameId || !quiz || !!quizEndAnswer || isCurrentPlayerDead;

  const submitChoice = (choiceNumber: number) => {
    if (isLocked) return;
    setSelection({ quizId: quiz.quizId, choiceNumber });
    publishMessage("/app/game/submit", {
      gameId,
      quizId: quiz.quizId,
      choiceNumber,
    });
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
