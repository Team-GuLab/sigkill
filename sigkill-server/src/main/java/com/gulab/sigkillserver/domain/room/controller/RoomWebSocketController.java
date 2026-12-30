package com.gulab.sigkillserver.domain.room.controller;

import com.gulab.sigkillserver.domain.bot.service.BotOrchestrator;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameStartEvent;
import com.gulab.sigkillserver.domain.game.service.GameService;
import com.gulab.sigkillserver.domain.lock.RoomLockManager;
import com.gulab.sigkillserver.domain.room.dto.stomp.command.PlayerKickCommand;
import com.gulab.sigkillserver.domain.room.dto.stomp.command.PlayerMoveCommand;
import com.gulab.sigkillserver.domain.room.dto.stomp.command.RoomIdCommand;
import com.gulab.sigkillserver.domain.room.service.PendingRoomJoinOrchestrator;
import com.gulab.sigkillserver.domain.room.service.RoomExitCoordinator;
import com.gulab.sigkillserver.domain.room.service.RoomService;
import jakarta.validation.Valid;
import java.security.Principal;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.stereotype.Controller;

@Controller
@RequiredArgsConstructor
@Slf4j
public class RoomWebSocketController {

    private final RoomService roomService;
    private final GameService gameService;
    private final RoomLockManager roomLockManager;
    private final PendingRoomJoinOrchestrator pendingRoomJoinOrchestrator;
    private final RoomExitCoordinator roomExitCoordinator;
    private final BotOrchestrator botOrchestrator;
    private final SimpMessagingTemplate messagingTemplate;
    private final ApplicationEventPublisher applicationEventPublisher;

    /**
     * @return 하던 게임이 있는 사람에게만 보내는 게임 시작 정보. 연결이 끊겼다 돌아와도 이어서 하게 한다
     */
    @MessageMapping("/room/snapshot")
    @SendToUser(destinations = "/queue/room", broadcast = false)
    public GameStartEvent roomSnapshot(@Valid @Payload RoomIdCommand request, Principal principal) {
        Long userId = Long.parseLong(principal.getName());

        roomLockManager.runWithLock(request.roomId(), () ->
                broadcast(request.roomId(), roomService.snapshot(request.roomId(), userId)));

        log.debug("방 스냅샷 브로드캐스트 완료 - roomId: {}, userId: {}", request.roomId(), userId);
        return gameService.findOngoingGame(request.roomId(), userId).orElse(null);
    }

    @MessageMapping("/room/join")
    public void joinRoom(@Valid @Payload RoomIdCommand request, Principal principal) {
        Long userId = Long.parseLong(principal.getName());

        roomLockManager.runWithLock(request.roomId(), () ->
                roomService.confirmJoin(request.roomId(), userId)
                        .ifPresent(event -> broadcast(request.roomId(), event)));
        pendingRoomJoinOrchestrator.cancelPendingJoinTimeout(userId);

        log.debug("방 참가 확정 처리 완료 - roomId: {}, userId: {}", request.roomId(), userId);
    }

    @MessageMapping("/room/leave")
    public void leaveRoom(@Valid @Payload RoomIdCommand request, Principal principal) {
        Long userId = Long.parseLong(principal.getName());
        roomExitCoordinator.leaveRoom(request.roomId(), userId);
        log.debug("방 퇴장 브로드캐스트 완료 - roomId: {}, userId: {}", request.roomId(), userId);
    }

    @MessageMapping("/room/kick")
    public void kickPlayer(@Valid @Payload PlayerKickCommand request, Principal principal) {
        Long userId = Long.parseLong(principal.getName());
        roomExitCoordinator.kickPlayer(request.roomId(), userId, request.targetUserId());
        log.debug("내보내기 완료 - roomId: {}, userId: {}, targetUserId: {}",
                request.roomId(), userId, request.targetUserId());
    }

    @MessageMapping("/room/ready")
    public void playerReady(@Valid @Payload RoomIdCommand request, Principal principal) {
        Long userId = Long.parseLong(principal.getName());

        roomLockManager.runWithLock(request.roomId(), () ->
                broadcast(request.roomId(), roomService.readyPlayer(request.roomId(), userId)));

        log.debug("준비 상태 변경 완료 - roomId: {}, userId: {}", request.roomId(), userId);
    }

    @MessageMapping("/room/unready")
    public void playerUnready(@Valid @Payload RoomIdCommand request, Principal principal) {
        Long userId = Long.parseLong(principal.getName());

        roomLockManager.runWithLock(request.roomId(), () ->
                broadcast(request.roomId(), roomService.unreadyPlayer(request.roomId(), userId)));

        log.debug("준비 취소 완료 - roomId: {}, userId: {}", request.roomId(), userId);
    }

    @MessageMapping("/room/move")
    public void movePlayer(@Valid @Payload PlayerMoveCommand request, Principal principal) {
        Long userId = Long.parseLong(principal.getName());

        roomLockManager.runWithLock(request.roomId(), () ->
                broadcast(request.roomId(),
                        roomService.movePlayer(request.roomId(), userId, request.choiceNumber())));

        log.debug("대기방 이동 완료 - roomId: {}, userId: {}", request.roomId(), userId);
    }

    @MessageMapping("/room/start")
    public void startGame(@Valid @Payload RoomIdCommand request, Principal principal) {
        Long userId = Long.parseLong(principal.getName());

        GameStartEvent gameStartEvent = roomLockManager.executeWithLock(request.roomId(), () -> {
            GameStartEvent event = roomService.startGame(request.roomId(), userId);
            broadcast(request.roomId(), event);
            return event;
        });
        applicationEventPublisher.publishEvent(gameStartEvent);

        log.debug("게임 시작 브로드캐스트 완료 - roomId: {}, userId: {}", request.roomId(), userId);
    }

    @MessageMapping("/room/bot")
    public void addBot(@Valid @Payload RoomIdCommand request, Principal principal) {
        Long userId = Long.parseLong(principal.getName());
        botOrchestrator.addBot(request.roomId(), userId);

        log.debug("봇 추가 처리 완료 - roomId: {}, userId: {}", request.roomId(), userId);
    }

    private void broadcast(String roomId, Object event) {
        messagingTemplate.convertAndSend("/topic/room/" + roomId, event);
    }
}
