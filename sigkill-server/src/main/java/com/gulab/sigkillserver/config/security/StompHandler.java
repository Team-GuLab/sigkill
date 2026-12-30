package com.gulab.sigkillserver.config.security;

import com.gulab.sigkillserver.domain.game.repository.GameRepository;
import com.gulab.sigkillserver.domain.room.model.Player;
import com.gulab.sigkillserver.domain.room.repository.PlayerRepository;
import java.security.Principal;
import java.util.EnumSet;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.NonNull;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 99)
@RequiredArgsConstructor
public class StompHandler implements ChannelInterceptor {
    private static final String APP_PREFIX = "/app/";
    private static final String ROOM_TOPIC_PREFIX = "/topic/room/";
    private static final String GAME_TOPIC_PREFIX = "/topic/game/";
    private static final String MDC_CHANNEL = "channel";
    private static final String MDC_STOMP_COMMAND = "stompCommand";
    private static final String MDC_DESTINATION = "destination";
    private static final String MDC_SESSION_ID = "sessionId";
    // Set.of는 contains(null)에서 예외를 던지는데, 하트비트에는 커맨드가 없다
    private static final Set<StompCommand> AUTHENTICATED_COMMANDS =
            EnumSet.of(StompCommand.CONNECT, StompCommand.SUBSCRIBE, StompCommand.SEND);
    private static final Set<String> ALLOWED_USER_QUEUE_DESTINATIONS = Set.of(
            "/user/queue/errors",
            "/user/queue/room",
            "/user/queue/game",
            "/user/queue/pong"
    );

    private final PlayerRepository playerRepository;
    private final GameRepository gameRepository;

    @Override
    public Message<?> preSend(@NonNull Message<?> message, @NonNull MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);

        if (accessor == null) {
            log.error("STOMP 메시지 처리 실패: StompHeaderAccessor를 가져올 수 없음");
            throw new IllegalStateException("STOMP 메시지 처리 중 오류가 발생했습니다.");
        }

        populateWsMdc(accessor);
        try {
            StompCommand command = accessor.getCommand();
            if (AUTHENTICATED_COMMANDS.contains(command)) {
                // Spring Security가 핸드셰이크 시점에 주입한 Principal
                Principal user = accessor.getUser();
                if (user == null) {
                    log.warn("[{}] 실패: 인증 정보 없음 (세션 만료 또는 쿠키 누락)", command);
                    throw new AccessDeniedException("로그인이 필요합니다.");
                }
                if (command == StompCommand.SUBSCRIBE) {
                    authorizeSubscribe(user, accessor.getDestination());
                }
            }
            // SEND가 아닌 이름으로 보내도 브로커가 받아 전달하므로 커맨드가 아니라 메시지 종류로 확인한다
            if (accessor.getMessageType() == SimpMessageType.MESSAGE) {
                authorizeSend(accessor.getDestination());
            }

            return message;
        } catch (RuntimeException e) {
            clearWsMdc();
            throw e;
        }
    }

    @Override
    public void afterSendCompletion(@NonNull Message<?> message, @NonNull MessageChannel channel, boolean sent,
                                    Exception ex) {
        clearWsMdc();
    }

    /**
     * 구독자에게 가는 주소로 직접 보내면 브로커가 서버의 메시지처럼 전달하므로 막는다
     */
    private void authorizeSend(String destination) {
        if (destination == null || !destination.startsWith(APP_PREFIX)) {
            log.warn("[SEND] 실패: 허용되지 않은 목적지 - destination={}", destination);
            throw new AccessDeniedException("메시지를 보낼 수 없는 주소입니다.");
        }
    }

    private void authorizeSubscribe(Principal user, String destination) {
        if (destination == null || destination.isBlank()) {
            throw new AccessDeniedException("구독 대상이 올바르지 않습니다.");
        }

        if (destination.startsWith(ROOM_TOPIC_PREFIX)) {
            authorizeRoomTopicSubscription(user, destination);
            return;
        }

        if (destination.startsWith(GAME_TOPIC_PREFIX)) {
            authorizeGameTopicSubscription(user, destination);
            return;
        }

        if (!ALLOWED_USER_QUEUE_DESTINATIONS.contains(destination)) {
            throw new AccessDeniedException("구독 권한이 없습니다.");
        }
    }

    private void authorizeRoomTopicSubscription(Principal user, String destination) {
        String roomId = destination.substring(ROOM_TOPIC_PREFIX.length());
        if (roomId.isBlank()) {
            throw new AccessDeniedException("구독 대상이 올바르지 않습니다.");
        }

        Long userId = parseUserId(user.getName());
        var player = playerRepository.findById(userId);

        if (player.isPresent()) {
            validateCurrentRoomSubscription(player.get(), roomId, destination, userId);
            return;
        }

        log.warn("[SUBSCRIBE] 실패: 방 멤버 아님 - userId={}, roomId={}, destination={}", userId, roomId, destination);
        throw new AccessDeniedException("방 구독 권한이 없습니다.");
    }

    private void authorizeGameTopicSubscription(Principal user, String destination) {
        String gameIdText = destination.substring(GAME_TOPIC_PREFIX.length());
        if (gameIdText.isBlank()) {
            throw new AccessDeniedException("구독 대상이 올바르지 않습니다.");
        }

        Long userId = parseUserId(user.getName());
        Long gameId = parseGameId(gameIdText);

        Player player = playerRepository.findById(userId)
                .orElseThrow(() -> new AccessDeniedException("게임 구독 권한이 없습니다."));
        String gameRoomId = gameRepository.findById(gameId)
                .orElseThrow(() -> new AccessDeniedException("게임 구독 권한이 없습니다."))
                .getRoomId();

        if (!player.getRoomId().equals(gameRoomId)) {
            log.warn("[SUBSCRIBE] 실패: 게임 방 불일치 - userId={}, userNickname={}, playerRoomId={}, gameRoomId={}, destination={}",
                    userId, player.getNickname(), player.getRoomId(), gameRoomId, destination);
            throw new AccessDeniedException("게임 구독 권한이 없습니다.");
        }
    }

    private void validateCurrentRoomSubscription(Player player, String roomId, String destination, Long userId) {
        if (player.getRoomId().equals(roomId)) {
            return;
        }

        log.warn("[SUBSCRIBE] 실패: 다른 방 멤버 - userId={}, userNickname={}, currentRoomId={}, destination={}",
                userId, player.getNickname(), player.getRoomId(), destination);
        throw new AccessDeniedException("방 구독 권한이 없습니다.");
    }

    private Long parseUserId(String principalName) {
        try {
            return Long.parseLong(principalName);
        } catch (NumberFormatException e) {
            throw new AccessDeniedException("유효하지 않은 사용자 정보입니다.");
        }
    }

    private Long parseGameId(String gameIdText) {
        try {
            return Long.parseLong(gameIdText);
        } catch (NumberFormatException e) {
            throw new AccessDeniedException("유효하지 않은 게임 정보입니다.");
        }
    }

    private void populateWsMdc(StompHeaderAccessor accessor) {
        MDC.put(MDC_CHANNEL, "WS");
        MDC.put(MDC_STOMP_COMMAND, accessor.getCommand() == null ? null : accessor.getCommand().name());
        MDC.put(MDC_DESTINATION, accessor.getDestination());
        MDC.put(MDC_SESSION_ID, accessor.getSessionId());
    }

    private void clearWsMdc() {
        MDC.remove(MDC_SESSION_ID);
        MDC.remove(MDC_DESTINATION);
        MDC.remove(MDC_STOMP_COMMAND);
        MDC.remove(MDC_CHANNEL);
    }
}
