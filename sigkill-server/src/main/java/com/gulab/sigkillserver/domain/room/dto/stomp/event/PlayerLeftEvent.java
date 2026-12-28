package com.gulab.sigkillserver.domain.room.dto.stomp.event;

import com.gulab.sigkillserver.domain.room.dto.shared.PlayerInfo;
import com.gulab.sigkillserver.domain.room.model.Player;

public record PlayerLeftEvent(
        RoomResponseType type,
        PlayerInfo player,
        Reason reason
) {
    public enum Reason {
        /** 스스로 나갔거나 연결이 끊김 */
        LEFT,
        /** 방장이 내보냄 */
        KICKED
    }

    public static PlayerLeftEvent of(Player player, Long hostId) {
        return new PlayerLeftEvent(
                RoomResponseType.PLAYER_LEFT,
                PlayerInfo.of(player, hostId),
                Reason.LEFT
        );
    }

    public PlayerLeftEvent asKicked() {
        return new PlayerLeftEvent(type, player, Reason.KICKED);
    }
}
