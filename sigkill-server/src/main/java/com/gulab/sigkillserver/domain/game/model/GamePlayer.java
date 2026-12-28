package com.gulab.sigkillserver.domain.game.model;

import com.gulab.sigkillserver.common.BaseEntity;
import com.gulab.sigkillserver.domain.user.model.Look;
import lombok.Getter;

@Getter
public class GamePlayer extends BaseEntity {
    private final long userId;
    private final long gameId;
    private final String nickname;
    private final Look look;
    private int score;
    private boolean isLoaded;
    private GamePlayerStatus status;

    private GamePlayer(long userId, long gameId, String nickname, Look look, int score, GamePlayerStatus status) {
        this.userId = userId;
        this.gameId = gameId;
        this.nickname = nickname;
        this.look = look;
        this.score = score;
        this.isLoaded = false;
        this.status = status;
    }

    public static GamePlayer create(long userId, long gameId, String nickname, Look look) {
        return new GamePlayer(userId, gameId, nickname, look, 0, GamePlayerStatus.ALIVE);
    }

    public boolean isAlive() {
        return this.status == GamePlayerStatus.ALIVE;
    }

    public void kill() {
        this.status = GamePlayerStatus.DEAD;
    }

    public void addScore(int scoreToAdd) {
        this.score += scoreToAdd;
    }

    public void markAsLoaded() {
        this.isLoaded = true;
    }
}
