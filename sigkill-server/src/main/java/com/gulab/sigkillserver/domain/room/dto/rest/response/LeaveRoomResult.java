package com.gulab.sigkillserver.domain.room.dto.rest.response;

import com.gulab.sigkillserver.domain.room.dto.stomp.event.HostChangedEvent;
import com.gulab.sigkillserver.domain.room.dto.stomp.event.PlayerLeftEvent;
import java.util.List;
import java.util.Objects;

public record LeaveRoomResult(
        PlayerLeftEvent playerLeftEvent,
        HostChangedEvent hostChangedEvent
) {
    public LeaveRoomResult {
        Objects.requireNonNull(playerLeftEvent, "playerLeftEvent 는 null 이면 안됩니다.");
    }

    public static LeaveRoomResult of(PlayerLeftEvent playerLeftEvent) {
        return new LeaveRoomResult(playerLeftEvent, null);
    }

    public static LeaveRoomResult of(PlayerLeftEvent playerLeftEvent, HostChangedEvent hostChangedEvent) {
        return new LeaveRoomResult(playerLeftEvent, hostChangedEvent);
    }

    /**
     * 방에 알릴 이벤트. 보내는 순서대로 담는다
     */
    public List<Object> events() {
        return hostChangedEvent == null ? List.of(playerLeftEvent) : List.of(playerLeftEvent, hostChangedEvent);
    }
}
