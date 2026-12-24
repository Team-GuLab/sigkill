export const TRAP_TYPES = [
  "HAMMER",
  "SPIKE",
  "CAT",
  "LAUNCH",
  "DROP",
  "CURSOR",
] as const;

export type TrapType = (typeof TRAP_TYPES)[number];

/** 장면에서 나는 소리. 함정은 타격 순간에 자기 이름으로 울린다 */
export type SceneSound =
  | TrapType
  | "MOVE"
  | "TICK"
  | "CORRECT"
  | "WRONG"
  | "WIN";

/**
 * 3D 경기장이 그려야 할 상태
 * - 서버 메시지 형식을 모르도록 게임 스토어 값을 화면용으로 변환해 전달받는다
 */
export interface ArenaState {
  /** LOBBY는 대기방. 게임이 시작돼도 같은 캐릭터가 그대로 이어진다 */
  stage: "LOBBY" | "WAITING" | "ANSWERING" | "RESULT" | "FINISHED";
  /** 이번 라운드에서 쓰는 함정 */
  trap: TrapType;
  choices: { number: number; text: string }[];
  /** 문제 하나를 푸는 시간(ms) */
  quizDuration: number;
  correctChoiceNumber: number | null;
  actors: ArenaActor[];
}

export interface ArenaActor {
  userId: number;
  nickname: string;
  isMe: boolean;
  isAlive: boolean;
  isHost?: boolean;
  isReady?: boolean;
  /** undefined면 선택 정보를 알 수 없는 단계이므로 현재 자리를 유지 */
  choiceNumber?: number | null;
}
