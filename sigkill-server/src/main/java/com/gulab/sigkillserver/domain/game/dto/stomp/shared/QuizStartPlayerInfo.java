package com.gulab.sigkillserver.domain.game.dto.stomp.shared;

public record QuizStartPlayerInfo(
        Long userId,
        int choiceNumber
) {
}
