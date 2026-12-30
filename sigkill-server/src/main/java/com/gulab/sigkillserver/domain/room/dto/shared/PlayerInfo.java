package com.gulab.sigkillserver.domain.room.dto.shared;

import com.gulab.sigkillserver.domain.room.model.Player;
import com.gulab.sigkillserver.domain.room.model.ReadyStatus;
import com.gulab.sigkillserver.domain.user.model.Look;
import java.util.Objects;

public record PlayerInfo(
        Long userId,
        String nickname,
        Look look,
        ReadyStatus status,
        PlayerRole role,
        int choiceNumber
) {
    public static PlayerInfo of(Player player, Long hostId) {
        return new PlayerInfo(
                player.getUserId(),
                player.getNickname(),
                player.getLook(),
                player.getReadyStatus(),
                Objects.equals(player.getUserId(), hostId) ? PlayerRole.HOST : PlayerRole.GUEST,
                player.getChoiceNumber()
        );
    }
}
