package com.gulab.sigkillserver.domain.game.model;

import com.gulab.sigkillserver.domain.user.model.Look;
import lombok.Getter;

@Getter
public class GamePlayer {
    private final long userId;
    private final long gameId;
    private final String nickname;
    private final Look look;
    private int score;
    private boolean isLoaded;
    private GamePlayerStatus status = GamePlayerStatus.ALIVE;

    private GamePlayer(long userId, long gameId, String nickname, Look look) {
        this.userId = userId;
        this.gameId = gameId;
        this.nickname = nickname;
        this.look = look;
    }

    public static GamePlayer create(long userId, long gameId, String nickname, Look look) {
        return new GamePlayer(userId, gameId, nickname, look);
    }

    public boolean isAlive() {
        return this.status == GamePlayerStatus.ALIVE;
    }

    /**
     * 생존자가 있는 동안 탈락한 사람도 풀고 결과를 받지만, 순위를 정하는 점수는 오르지 않는다
     */
    public void applyResult(boolean isCorrect) {
        if (!isAlive()) {
            return;
        }
        if (isCorrect) {
            score++;
        } else {
            status = GamePlayerStatus.DEAD;
        }
    }

    public void markAsLoaded() {
        this.isLoaded = true;
    }
}
