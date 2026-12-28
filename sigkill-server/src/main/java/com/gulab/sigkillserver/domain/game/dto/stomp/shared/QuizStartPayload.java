package com.gulab.sigkillserver.domain.game.dto.stomp.shared;

import java.util.List;

public record QuizStartPayload(
        QuizStartInfo quiz,
        List<QuizStartPlayerInfo> players
) {
    public QuizStartPayload {
        players = List.copyOf(players);
    }
}
