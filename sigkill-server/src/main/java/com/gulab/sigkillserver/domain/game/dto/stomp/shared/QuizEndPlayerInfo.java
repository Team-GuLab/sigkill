package com.gulab.sigkillserver.domain.game.dto.stomp.shared;

import com.gulab.sigkillserver.domain.game.model.GamePlayerStatus;
import com.gulab.sigkillserver.domain.user.model.Look;

public record QuizEndPlayerInfo(
        Long userId,
        String nickname,
        Look look,
        GamePlayerStatus status,
        QuizResult quizResult,
        int score
) {
}
