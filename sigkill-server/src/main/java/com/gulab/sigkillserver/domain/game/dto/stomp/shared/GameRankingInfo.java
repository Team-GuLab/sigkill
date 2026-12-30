package com.gulab.sigkillserver.domain.game.dto.stomp.shared;

import com.gulab.sigkillserver.domain.user.model.Look;

public record GameRankingInfo(
        int rank,
        Long userId,
        String nickname,
        Look look,
        int score
) {
}
