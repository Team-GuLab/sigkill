package com.gulab.sigkillserver.domain.room.model;

import com.gulab.sigkillserver.common.BaseEntity;
import com.gulab.sigkillserver.domain.game.constant.GameConstants;
import com.gulab.sigkillserver.domain.user.model.Look;
import com.gulab.sigkillserver.domain.user.model.User;
import com.gulab.sigkillserver.domain.user.model.UserRole;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicInteger;
import lombok.Getter;

@Getter
public class Player extends BaseEntity {
    private final Long userId;
    private final String roomId;
    private final String nickname;
    private final Look look;
    private final boolean isBot;
    private ReadyStatus readyStatus = ReadyStatus.NOT_READY;
    private JoinStatus joinStatus = JoinStatus.PENDING;
    /** 연결이 끊긴 횟수. 끊길 때마다 새로 기다리려고 센다 */
    private final AtomicInteger disconnectCount = new AtomicInteger();
    /**
     * 서 있는 칸(선택지 번호). 대기방에서 고른 자리가 게임과 다음 퀴즈까지 이어지고, 퀴즈가 끝날 때의 자리가 곧 답이다
     */
    private int choiceNumber = ThreadLocalRandom.current().nextInt(1, GameConstants.CHOICE_COUNT + 1);

    private Player(User user, String roomId) {
        this.userId = user.getUserId();
        this.roomId = roomId;
        this.nickname = user.getNickname();
        this.look = user.getLook();
        this.isBot = user.getRole() == UserRole.BOT;
    }

    public static Player create(User user, String roomId) {
        return new Player(user, roomId);
    }

    public int countDisconnect() {
        return disconnectCount.incrementAndGet();
    }

    public boolean isLastDisconnect(int count) {
        return disconnectCount.get() == count;
    }

    public boolean isIn(String roomId) {
        return this.roomId.equals(roomId);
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

    public boolean isActive() {
        return this.joinStatus == JoinStatus.ACTIVE;
    }
}
