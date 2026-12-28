package com.gulab.sigkillserver.domain.room.model;

import com.gulab.sigkillserver.common.BaseEntity;
import com.gulab.sigkillserver.domain.game.constant.GameConstants;
import com.gulab.sigkillserver.domain.user.model.Look;
import java.util.concurrent.ThreadLocalRandom;
import lombok.Getter;

@Getter
public class Player extends BaseEntity {
    private final Long userId;
    private final String roomId;
    private final String nickname;
    private final Look look;
    private ReadyStatus readyStatus;
    private JoinStatus joinStatus;
    /**
     * 서 있는 칸(선택지 번호). 대기방에서 고른 자리가 게임과 다음 퀴즈까지 이어지고, 퀴즈가 끝날 때의 자리가 곧 답이다
     */
    private int choiceNumber;

    private Player(Long userId, String roomId, String nickname, Look look, ReadyStatus readyStatus,
                   JoinStatus joinStatus, int choiceNumber) {
        this.userId = userId;
        this.roomId = roomId;
        this.nickname = nickname;
        this.look = look;
        this.readyStatus = readyStatus;
        this.joinStatus = joinStatus;
        this.choiceNumber = choiceNumber;
    }

    public static Player create(Long userId, String roomId, String nickname, Look look) {
        int choiceNumber = ThreadLocalRandom.current().nextInt(1, GameConstants.CHOICE_COUNT + 1);
        return new Player(userId, roomId, nickname, look, ReadyStatus.NOT_READY, JoinStatus.PENDING, choiceNumber);
    }

    public void moveTo(int choiceNumber) {
        this.choiceNumber = choiceNumber;
    }

    public void ready() {
        this.readyStatus = ReadyStatus.READY;
    }

    public void unready() {
        this.readyStatus = ReadyStatus.NOT_READY;
    }

    public boolean isReady() {
        return this.readyStatus == ReadyStatus.READY;
    }

    public void activate() {
        this.joinStatus = JoinStatus.ACTIVE;
    }

    public boolean isPending() {
        return this.joinStatus == JoinStatus.PENDING;
    }

    public boolean isActive() {
        return this.joinStatus == JoinStatus.ACTIVE;
    }
}
