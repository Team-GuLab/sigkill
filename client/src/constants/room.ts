export const MAX_CAPACITY = 6;

/**
 * 방에 들어갈 때 응답을 기다리는 최대 시간(ms)
 * - 서버가 끊긴 자리를 남겨두는 동안(테스트 서버는 5초) 한 번 더 시도할 수 있어야 한다
 */
export const ENTER_TIMEOUT = 3000;

export const getDefaultRoomTitle = (nickname = "Guest") => `${nickname}의 게임`;
