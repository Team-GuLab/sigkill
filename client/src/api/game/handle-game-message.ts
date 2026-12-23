import { type GameEvent, useGameStore } from "@/store/game-store";
import type { GameWebSocketMessage } from "./types";

const RESULT_DELAY = 3000;

/** 결과를 볼 시간을 준 뒤 반영한다. 그사이 게임에서 나갔으면 다음 게임에 섞이지 않게 버린다 */
const transitionLater = (event: GameEvent) => {
  const { gameId } = useGameStore.getState();
  setTimeout(() => {
    const state = useGameStore.getState();
    if (state.gameId === gameId) state.transition(event);
  }, RESULT_DELAY);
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
      transition({ type: "QUIZ_START", quiz: message.payload.quiz });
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
      transitionLater({ type: "PLAYER_STATUS_UPDATED", players });
      break;
    }

    case "GAME_END": {
      transitionLater({ type: "GAME_END", gameEnd: message.payload });
      break;
    }

    default:
      // @ts-ignore
      console.warn("Unknown game message type:", message);
  }
};
