package com.gulab.sigkillserver.domain.room.dto.stomp.event;

import com.gulab.sigkillserver.domain.room.dto.shared.PlayerInfo;
import com.gulab.sigkillserver.domain.room.model.Player;

public record PlayerMoveEvent(
        RoomResponseType type,
        PlayerInfo player
) {
    public static PlayerMoveEvent of(Player player, Long hostId) {
        return new PlayerMoveEvent(RoomResponseType.PLAYER_MOVE, PlayerInfo.of(player, hostId));
    }
}
