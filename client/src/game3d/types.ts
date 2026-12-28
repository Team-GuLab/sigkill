import type { Look } from "./look";

export const TRAP_TYPES = ["HAMMER", "SPIKE", "CAT", "DROP", "CURSOR"] as const;

export type TrapType = (typeof TRAP_TYPES)[number];

/** 장면에서 나는 소리. 함정은 타격 순간에 자기 이름으로 울린다 */
export type SceneSound =
  | TrapType
  | "MOVE"
  | "TICK"
  | "CORRECT"
  | "WRONG"
  | "WIN"
  | "ALL_DEAD"
  | "DRUM_ROLL"
  | "LAND"
  | "REVEAL";

/**
 * 3D 경기장이 그려야 할 상태
 * - 서버 메시지 형식을 모르도록 게임 스토어 값을 화면용으로 변환해 전달받는다
 */
export interface ArenaState {
  /**
   * - LOBBY는 대기방. 게임이 시작돼도 같은 캐릭터가 그대로 이어진다
   * - PODIUM은 게임 결과 화면. 경기장 대신 시상대를 보여준다
   */
  stage: "LOBBY" | "WAITING" | "ANSWERING" | "RESULT" | "FINISHED" | "PODIUM";
  /** 이번 라운드에서 쓰는 함정 */
  trap: TrapType;
  choices: { number: number; text: string }[];
  /** 문제 하나를 푸는 시간(ms) */
  quizDuration: number;
  correctChoiceNumber: number | null;
  actors: ArenaActor[];
  /** PODIUM에서 단에 오르는 사람. 1등부터 순서대로 */
  winners?: ArenaWinner[];
}

export interface ArenaWinner {
  userId: number;
  nickname: string;
  look: Look;
  isMe: boolean;
  rank: number;
  score: number;
}

/** 문제가 없는 화면(대기방, 결과)의 경기장 */
export const EMPTY_ARENA = {
  trap: TRAP_TYPES[0],
  quizDuration: 0,
  choices: [],
  correctChoiceNumber: null,
} satisfies Partial<ArenaState>;

export interface ArenaActor {
  userId: number;
  nickname: string;
  look: Look;
  isMe: boolean;
  isAlive: boolean;
  isHost?: boolean;
  isReady?: boolean;
  /** 서 있는 칸. 없으면 있던 자리를 지킨다 */
  choiceNumber?: number;
}
