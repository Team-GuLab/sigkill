package com.gulab.sigkillserver.domain.room.dto.stomp.command;

import com.gulab.sigkillserver.domain.game.constant.GameConstants;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record PlayerMoveCommand(
        @NotBlank String roomId,
        @NotNull @Min(1) @Max(GameConstants.CHOICE_COUNT) Integer choiceNumber
) {
}
