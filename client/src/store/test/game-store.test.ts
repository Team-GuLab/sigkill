import { useGameStore, type GameEvent } from "../game-store";
import type { GamePlayer, QuizDetail } from "@/api/game/types";

const ME: GamePlayer = {
  userId: 1,
  nickname: "나",
  look: { color: "BLUE", accessory: "CAP" },
  status: "ALIVE",
  quizResult: "NONE",
  score: 0,
};

const createQuiz = (quizId: number): QuizDetail => ({
  quizId,
  currentQuizIndex: quizId,
  totalQuizCount: 5,
  startTime: 0,
  endTime: 10_000,
  question: "문제",
  choices: [{ number: 1, text: "보기" }],
});

const START: GameEvent = {
  type: "GAME_START",
  roomId: "1234",
  gameId: 1,
  players: [ME],
};
const LOADED: GameEvent = { type: "GAME_LOADED", allLoaded: true };
const QUIZ_1: GameEvent = {
  type: "QUIZ_START",
  quiz: createQuiz(1),
  choices: { 1: 3 },
};
const QUIZ_2: GameEvent = {
  type: "QUIZ_START",
  quiz: createQuiz(2),
  choices: { 1: 4 },
};
const SUBMIT: GameEvent = { type: "CHOICE_SUBMIT", userId: 1, choiceNumber: 1 };
const QUIZ_END: GameEvent = {
  type: "QUIZ_END",
  answer: { correctChoiceNumber: 1, explanation: "해설" },
  playerResults: [ME],
};
const GAME_END: GameEvent = {
  type: "GAME_END",
  gameEnd: { reason: "QUIZ_EXHAUSTED", rankings: [] },
};

const play = (...events: GameEvent[]) => {
  events.forEach(useGameStore.getState().transition);
  return useGameStore.getState().phase;
};

describe("게임 상태 전이", () => {
  beforeEach(() => {
    useGameStore.getState().reset();
  });

  it("시작부터 종료까지 순서대로 진행한다", () => {
    expect(play(START).status).toBe("LOADING");
    expect(play(LOADED).status).toBe("WAITING_QUIZ");
    expect(play(QUIZ_1).status).toBe("QUIZ_ACTIVE");
    expect(play(QUIZ_END).status).toBe("QUIZ_RESULT");
    expect(play(QUIZ_2).status).toBe("QUIZ_ACTIVE");
    expect(play(QUIZ_END, GAME_END).status).toBe("GAME_OVER");
  });

  it("게임 도중에 돌아오면 로딩 신호 없이 바로 문제를 푼다", () => {
    expect(play(START, QUIZ_1).status).toBe("QUIZ_ACTIVE");
  });

  it("이번 문제에서 탈락한 사람만 새로 탈락한 사람으로 본다", () => {
    const dead: GamePlayer = { ...ME, status: "DEAD", quizResult: "WRONG" };
    const end: GameEvent = {
      type: "QUIZ_END",
      answer: { correctChoiceNumber: 1, explanation: "해설" },
      playerResults: [dead],
    };

    expect(play(START, LOADED, QUIZ_1, end)).toMatchObject({
      newlyDeadIds: [1],
    });
    expect(
      play({ type: "PLAYER_STATUS_UPDATED", players: [dead] }, QUIZ_2, end),
    ).toMatchObject({ newlyDeadIds: [] });
  });

  it("모두 로딩되기 전에는 문제를 기다리지 않는다", () => {
    const phase = play(START, { type: "GAME_LOADED", allLoaded: false });

    expect(phase.status).toBe("LOADING");
  });

  it("답을 바꾸면 마지막 답만 남는다", () => {
    const phase = play(START, LOADED, QUIZ_1, SUBMIT, {
      ...SUBMIT,
      choiceNumber: 2,
    });

    expect(phase).toMatchObject({ playerChoices: { 1: 2 } });
  });

  it("답을 옮기지 않으면 문제가 나온 순간 서 있던 칸이 답이 된다", () => {
    const phase = play(START, LOADED, QUIZ_1, SUBMIT, QUIZ_END, QUIZ_2);

    expect(phase).toMatchObject({
      quiz: { quizId: 2 },
      playerChoices: { 1: 4 },
    });
  });

  it.each([
    ["문제가 없을 때 온 답", [START, LOADED], SUBMIT],
    ["문제가 없을 때 온 결과", [START, LOADED], QUIZ_END],
    ["결과가 나온 뒤에 온 답", [START, LOADED, QUIZ_1, QUIZ_END], SUBMIT],
    ["게임이 끝난 뒤에 온 문제", [START, GAME_END], QUIZ_1],
  ])("순서가 맞지 않는 이벤트는 무시한다: %s", (_, before, event) => {
    const phase = play(...before);

    expect(play(event)).toBe(phase);
  });

  it("끝난 문제를 모두 기록하고, 새 게임에서는 비운다", () => {
    play(START, LOADED, QUIZ_1, SUBMIT, QUIZ_END, QUIZ_2, QUIZ_END, GAME_END);

    expect(useGameStore.getState().quizRecords).toMatchObject([
      { quiz: { quizId: 1 }, playerChoices: { 1: 1 } },
      { quiz: { quizId: 2 }, playerChoices: { 1: 4 } },
    ]);

    play(START);
    expect(useGameStore.getState().quizRecords).toEqual([]);
  });

  it("초기화하면 처음 상태로 돌아간다", () => {
    play(START, LOADED, QUIZ_1);
    useGameStore.getState().reset();

    expect(useGameStore.getState()).toMatchObject({
      roomId: null,
      gameId: null,
      players: [],
      phase: { status: "IDLE" },
    });
  });
});
