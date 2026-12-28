import { handleGameMessage } from "../handle-game-message";
import type { GamePlayer, GameWebSocketMessage } from "../types";
import { useGameStore } from "@/store/game-store";

const ME: GamePlayer = {
  userId: 1,
  nickname: "나",
  look: { color: "BLUE", accessory: "CAP" },
  status: "ALIVE",
  quizResult: "NONE",
  score: 0,
};

const startGame = (gameId: number) =>
  useGameStore
    .getState()
    .transition({ type: "GAME_START", roomId: "1234", gameId, players: [ME] });

const createMessage = (
  message: Pick<GameWebSocketMessage, "type" | "payload">,
) =>
  ({
    roomId: "1234",
    gameId: 1,
    occurredAt: 0,
    ...message,
  }) as GameWebSocketMessage;

const QUIZ_END = createMessage({
  type: "QUIZ_END",
  payload: {
    quiz: { quizId: 1, currentQuizIndex: 1, totalQuizCount: 5 },
    answer: { correctChoiceNumber: 1, explanation: "" },
    players: [{ ...ME, status: "DEAD" }],
  },
});

const GAME_END = createMessage({
  type: "GAME_END",
  payload: { reason: "ALL_DEAD", rankings: [] },
});

describe("늦게 반영되는 게임 메시지", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useGameStore.getState().reset();
    startGame(1);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("같은 게임이면 3초 뒤 생존 상태를, 6초 뒤 종료를 반영한다", () => {
    handleGameMessage(QUIZ_END);
    handleGameMessage(GAME_END);
    expect(useGameStore.getState().players[0].status).toBe("ALIVE");

    vi.advanceTimersByTime(3000);

    expect(useGameStore.getState().players[0].status).toBe("DEAD");
    expect(useGameStore.getState().phase.status).toBe("LOADING");

    vi.advanceTimersByTime(3000);

    expect(useGameStore.getState().phase.status).toBe("GAME_OVER");
  });

  it("그사이 다른 게임이 시작되면 이전 게임의 결과를 무시한다", () => {
    handleGameMessage(QUIZ_END);
    handleGameMessage(GAME_END);
    useGameStore.getState().reset();
    startGame(2);

    vi.advanceTimersByTime(6000);

    expect(useGameStore.getState().players[0].status).toBe("ALIVE");
    expect(useGameStore.getState().phase.status).toBe("LOADING");
  });

  it("게임에서 나간 뒤에는 초기 상태를 유지한다", () => {
    handleGameMessage(GAME_END);
    useGameStore.getState().reset();

    vi.advanceTimersByTime(6000);

    expect(useGameStore.getState().phase.status).toBe("IDLE");
  });
});
