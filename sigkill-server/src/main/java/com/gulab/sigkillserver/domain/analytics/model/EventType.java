package com.gulab.sigkillserver.domain.analytics.model;

public enum EventType {
    /** 시작하기를 눌러 들어옴 */
    VISIT,
    /** 게임을 시작함. 참가한 사람마다 남긴다 */
    GAME_START,
    /** 결과가 나올 때까지 남아 있음. 탈락 여부와 상관없다 */
    GAME_COMPLETE,
    ERROR,
    /** 이용자가 피드백을 남김 */
    FEEDBACK,
    /** 관리자가 개발자 기기로 표시하거나 해제함 */
    DEVELOPER_MARK
}
