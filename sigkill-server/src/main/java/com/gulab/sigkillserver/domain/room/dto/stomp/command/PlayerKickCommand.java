package com.gulab.sigkillserver.domain.room.dto.stomp.command;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record PlayerKickCommand(
        @NotBlank String roomId,
        @NotNull Long targetUserId
) {
}
