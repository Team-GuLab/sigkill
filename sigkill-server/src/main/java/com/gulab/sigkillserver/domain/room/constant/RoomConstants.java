package com.gulab.sigkillserver.domain.room.constant;

/**
 * 방 관련 상수
 */
public class RoomConstants {

    /**
     * 기본 방 정원
     */
    public static final int DEFAULT_CAPACITY = 6;

    /**
     * 최소 방 정원
     */
    public static final int MIN_CAPACITY = 2;

    /**
     * 최대 방 정원
     */
    public static final int MAX_CAPACITY = 10;

    /**
     * 방 제목 최대 길이
     */
    public static final int MAX_TITLE_LENGTH = 20;

    /**
     * 게임 시작 최소 인원
     */
    public static final int MIN_PLAYERS_TO_START = 2;

    /**
     * REST 입장 후 WS 확정 대기 시간
     */
    public static final long PENDING_JOIN_TIMEOUT_MILLIS = 10_000L;

    /**
     * 연결이 끊긴 플레이어를 방에서 내보내기 전에 기다리는 시간. 새로고침이나 네트워크 전환 뒤 돌아올 수 있게 한다
     */
    public static final long DISCONNECT_GRACE_MILLIS = 5_000L;

    /**
     * 최소 방 번호
     */
    public static final int MIN_ROOM_NUMBER = 1000;

    /**
     * 최대 방 번호
     */
    public static final int MAX_ROOM_NUMBER = 9999;

    private RoomConstants() {
    }
}
