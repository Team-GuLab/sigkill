import { create } from "zustand";
import { combine, devtools, subscribeWithSelector } from "zustand/middleware";
import type {
  QuizDetail,
  GamePlayer,
  QuizAnswer,
  GameEnd,
} from "@/api/game/types";

/** userId별로 서 있는 보기 번호 */
export type PlayerChoices = Partial<Record<number, number>>;

/** 끝난 문제 하나의 기록 */
export interface QuizRecord {
  quiz: QuizDetail;
  answer: QuizAnswer;
  playerChoices: PlayerChoices;
  playerResults: GamePlayer[];
}

// 게임 단계
export type GamePhase =
  | { status: "IDLE" }
  | { status: "LOADING" }
  | { status: "WAITING_QUIZ" }
  | {
      status: "QUIZ_ACTIVE";
      quiz: QuizDetail;
      playerChoices: PlayerChoices;
    }
  | {
      status: "QUIZ_RESULT";
      quiz: QuizDetail;
      answer: QuizAnswer;
      playerChoices: PlayerChoices;
      playerResults: GamePlayer[];
      /** 이번 문제에서 탈락한 사람 */
      newlyDeadIds: number[];
    }
  | { status: "GAME_OVER"; gameEnd: GameEnd };

// 상태 전이 이벤트
export type GameEvent =
  | {
      type: "GAME_START";
      roomId: string;
      gameId: number;
      players: GamePlayer[];
    }
  | { type: "GAME_LOADED"; allLoaded: boolean }
  | { type: "QUIZ_START"; quiz: QuizDetail; choices: PlayerChoices }
  | { type: "CHOICE_SUBMIT"; userId: number; choiceNumber: number }
  | { type: "QUIZ_END"; answer: QuizAnswer; playerResults: GamePlayer[] }
  | { type: "PLAYER_STATUS_UPDATED"; players: GamePlayer[] }
  | { type: "GAME_END"; gameEnd: GameEnd };

// 순수 전이 함수
type State = typeof initialState;

function reduce(state: State, event: GameEvent): Partial<State> {
  switch (event.type) {
    case "GAME_START":
      return {
        roomId: event.roomId,
        gameId: event.gameId,
        players: event.players,
        quizRecords: [],
        phase: { status: "LOADING" },
      };

    case "GAME_LOADED": {
      if (state.phase.status !== "LOADING" || !event.allLoaded) return {};
      return { phase: { status: "WAITING_QUIZ" } };
    }

    case "QUIZ_START": {
      const { status } = state.phase;
      // 게임 도중에 돌아오면 로딩 신호 없이 바로 문제를 받는다
      if (status === "IDLE" || status === "GAME_OVER") return {};
      return {
        phase: {
          status: "QUIZ_ACTIVE",
          quiz: event.quiz,
          playerChoices: event.choices,
        },
      };
    }

    case "CHOICE_SUBMIT": {
      if (state.phase.status !== "QUIZ_ACTIVE") return {};
      return {
        phase: {
          ...state.phase,
          playerChoices: {
            ...state.phase.playerChoices,
            [event.userId]: event.choiceNumber,
          },
        },
      };
    }

    case "QUIZ_END": {
      if (state.phase.status !== "QUIZ_ACTIVE") return {};
      const { quiz, playerChoices } = state.phase;
      const { answer, playerResults } = event;
      const record = { quiz, answer, playerChoices, playerResults };
      const survivors = state.players.filter(p => p.status === "ALIVE");
      const newlyDeadIds = playerResults
        .filter(({ status }) => status === "DEAD")
        .map(({ userId }) => userId)
        .filter(id => survivors.some(({ userId }) => userId === id));
      return {
        quizRecords: [...state.quizRecords, record],
        phase: { status: "QUIZ_RESULT", ...record, newlyDeadIds },
      };
    }

    case "PLAYER_STATUS_UPDATED":
      return { players: event.players };

    case "GAME_END":
      return { phase: { status: "GAME_OVER", gameEnd: event.gameEnd } };

    default:
      return {};
  }
}

// 셀렉터 폴백용 안정 참조 (인라인 {}·[] 반환 시 매 렌더마다 새 참조 → 무한 루프 방지)
const EMPTY_PLAYER_CHOICES: PlayerChoices = {};
const EMPTY_PLAYER_RESULTS: GamePlayer[] = [];

// 스토어
const initialState = {
  roomId: null as string | null,
  gameId: null as number | null,
  players: [] as GamePlayer[],
  /** 이번 게임에서 끝난 문제들. 결과 화면에서 다시 본다 */
  quizRecords: [] as QuizRecord[],
  phase: { status: "IDLE" } as GamePhase,
};

export const useGameStore = create(
  devtools(
    subscribeWithSelector(
      combine(initialState, set => ({
        transition: (event: GameEvent) => set(state => reduce(state, event)),
        reset: () => set(initialState),
      })),
    ),
    { name: "GameStore" },
  ),
);

// 셀렉터
export const useGamePhase = () => useGameStore(state => state.phase);

export const useGameRoomId = () => useGameStore(state => state.roomId);
export const useGameId = () => useGameStore(state => state.gameId);
export const useGamePlayers = () => useGameStore(state => state.players);
export const useGameQuizRecords = () =>
  useGameStore(state => state.quizRecords);

export const useGameQuiz = () =>
  useGameStore(state => {
    const { phase } = state;
    return phase.status === "QUIZ_ACTIVE" || phase.status === "QUIZ_RESULT"
      ? phase.quiz
      : null;
  });

export const useGamePlayerChoices = () =>
  useGameStore(({ phase }) =>
    "playerChoices" in phase ? phase.playerChoices : EMPTY_PLAYER_CHOICES,
  );

export const useGameQuizEndAnswer = () =>
  useGameStore(state =>
    state.phase.status === "QUIZ_RESULT" ? state.phase.answer : null,
  );

export const useGameQuizEndPlayerResults = () =>
  useGameStore(state =>
    state.phase.status === "QUIZ_RESULT"
      ? state.phase.playerResults
      : EMPTY_PLAYER_RESULTS,
  );

export const useGameEnd = () =>
  useGameStore(state =>
    state.phase.status === "GAME_OVER" ? state.phase.gameEnd : null,
  );

export const useResetGame = () => useGameStore(state => state.reset);
export const useGameTransition = () => useGameStore(state => state.transition);
