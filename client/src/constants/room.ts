export const MAX_CAPACITY = 6;

/**
 * 방에 들어갈 때 응답을 기다리는 최대 시간(ms)
 * - 서버는 연결이 끊긴 자리를 5초만 남겨두므로, 그 안에 한 번 더 시도할 수 있어야 한다
 */
export const ENTER_TIMEOUT = 3000;

export const getDefaultRoomTitle = (nickname = "Guest") => `${nickname}의 게임`;
