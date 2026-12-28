package com.gulab.sigkillserver.config.websocket;

import com.gulab.sigkillserver.domain.room.repository.PlayerRepository;
import com.gulab.sigkillserver.domain.room.service.RoomExitCoordinator;
import java.security.Principal;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

// WebSocket 연결이 끊긴 플레이어의 퇴장을 예약한다
@Slf4j
@Component
@RequiredArgsConstructor
public class StompEventListener {

    private final RoomExitCoordinator roomExitCoordinator;
    private final PlayerRepository playerRepository;

    @EventListener
    public void disconnectHandle(SessionDisconnectEvent event) {
        MDC.put("channel", "WS");
        try {
            StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
            Principal user = accessor.getUser();
            if (user == null) {
                return;
            }

            Long userId;
            try {
                userId = Long.parseLong(user.getName());
            } catch (NumberFormatException e) {
                log.warn("DISCONNECT userId 파싱 실패 - principalName={}", user.getName());
                return;
            }

            playerRepository.findById(userId).ifPresent(roomExitCoordinator::scheduleLeaveByDisconnect);
        } finally {
            MDC.remove("channel");
        }
    }
}
