import { type GameEvent, useGameStore } from "@/store/game-store";
import type { GameWebSocketMessage } from "./types";

const STATUS_DELAY = 3000;
// 마지막 문제는 결과와 게임 종료가 함께 온다. 해설을 읽을 시간을 준다
const GAME_END_DELAY = 6000;

/** 결과를 볼 시간을 준 뒤 반영한다. 그사이 게임에서 나갔으면 다음 게임에 섞이지 않게 버린다 */
const transitionLater = (event: GameEvent, delay: number) => {
  const { gameId } = useGameStore.getState();
  setTimeout(() => {
    const state = useGameStore.getState();
    if (state.gameId === gameId) state.transition(event);
  }, delay);
};

/**
 * 게임 관련 stomp 메시지 핸들러
 * @param message - 게임 stomp 메시지
 */
export const handleGameMessage = (message: GameWebSocketMessage) => {
  const { transition } = useGameStore.getState();

  switch (message.type) {
    case "GAME_LOADED": {
      transition({ type: "GAME_LOADED", allLoaded: message.payload.allLoaded });
      break;
    }

    case "QUIZ_START": {
      const { quiz, players } = message.payload;
      transition({
        type: "QUIZ_START",
        quiz,
        choices: Object.fromEntries(
          players.map(({ userId, choiceNumber }) => [userId, choiceNumber]),
        ),
      });
      break;
    }

    case "CHOICE_SUBMIT": {
      transition({
        type: "CHOICE_SUBMIT",
        userId: message.payload.actor.userId,
        choiceNumber: message.payload.choiceNumber,
      });
      break;
    }

    case "QUIZ_END": {
      const { answer, players } = message.payload;
      transition({ type: "QUIZ_END", answer, playerResults: players });
      transitionLater({ type: "PLAYER_STATUS_UPDATED", players }, STATUS_DELAY);
      break;
    }

    case "GAME_END": {
      transitionLater(
        { type: "GAME_END", gameEnd: message.payload },
        GAME_END_DELAY,
      );
      break;
    }

    default:
      console.warn("Unknown game message type:", message);
  }
};
