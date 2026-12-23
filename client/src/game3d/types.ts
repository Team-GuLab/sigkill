/**
 * 3D 경기장이 그려야 할 상태
 * - 서버 메시지 형식을 모르도록 게임 스토어 값을 화면용으로 변환해 전달받는다
 */
export interface ArenaState {
  stage: "WAITING" | "ANSWERING" | "RESULT" | "FINISHED";
  /** 구역별 함정 종류를 정하는 기준 (모든 클라이언트가 같은 연출을 보도록) */
  quizIndex: number;
  choices: { number: number; text: string }[];
  correctChoiceNumber: number | null;
  actors: ArenaActor[];
}

export interface ArenaActor {
  userId: number;
  nickname: string;
  isMe: boolean;
  isAlive: boolean;
  /** undefined면 선택 정보를 알 수 없는 단계이므로 현재 자리를 유지 */
  choiceNumber?: number | null;
}
