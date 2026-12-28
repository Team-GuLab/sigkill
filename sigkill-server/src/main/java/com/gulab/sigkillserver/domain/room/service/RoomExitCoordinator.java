package com.gulab.sigkillserver.domain.room.service;

import static com.gulab.sigkillserver.domain.room.constant.RoomConstants.DISCONNECT_GRACE_MILLIS;

import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.bot.service.BotUserService;
import com.gulab.sigkillserver.domain.bot.service.WaitingBotRoomCleanupService;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameEndEvent;
import com.gulab.sigkillserver.domain.lock.RoomLockManager;
import com.gulab.sigkillserver.domain.room.dto.rest.response.LeaveRoomResult;
import com.gulab.sigkillserver.domain.room.model.Player;
import com.gulab.sigkillserver.domain.room.repository.PlayerRepository;
import java.time.Instant;
import java.util.function.BiFunction;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.event.EventListener;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.user.SimpUser;
import org.springframework.messaging.simp.user.SimpUserRegistry;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Component;

@Component
@Slf4j
public class RoomExitCoordinator {

    private final RoomService roomService;
    private final RoomLockManager roomLockManager;
    private final PendingRoomJoinOrchestrator pendingRoomJoinOrchestrator;
    private final PlayerRepository playerRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final WaitingBotRoomCleanupService waitingBotRoomCleanupService;
    private final BotUserService botUserService;
    private final SimpUserRegistry simpUserRegistry;
    private final TaskScheduler taskScheduler;

    public RoomExitCoordinator(
            RoomService roomService,
            RoomLockManager roomLockManager,
            PendingRoomJoinOrchestrator pendingRoomJoinOrchestrator,
            PlayerRepository playerRepository,
            SimpMessagingTemplate messagingTemplate,
            WaitingBotRoomCleanupService waitingBotRoomCleanupService,
            BotUserService botUserService,
            SimpUserRegistry simpUserRegistry,
            @Qualifier("gameTaskScheduler") TaskScheduler taskScheduler
    ) {
        this.roomService = roomService;
        this.roomLockManager = roomLockManager;
        this.pendingRoomJoinOrchestrator = pendingRoomJoinOrchestrator;
        this.playerRepository = playerRepository;
        this.messagingTemplate = messagingTemplate;
        this.waitingBotRoomCleanupService = waitingBotRoomCleanupService;
        this.botUserService = botUserService;
        this.simpUserRegistry = simpUserRegistry;
        this.taskScheduler = taskScheduler;
    }

    public void leaveRoom(String roomId, Long userId) {
        roomLockManager.runWithLock(roomId, () -> {
            Player player = playerRepository.findById(userId).orElse(null);
            completeExit(roomId, userId, player, roomService.leaveRoom(roomId, userId));
        });
    }

    public void kickPlayer(String roomId, Long hostId, Long targetUserId) {
        roomLockManager.runWithLock(roomId, () -> {
            Player target = playerRepository.findById(targetUserId).orElse(null);
            completeExit(roomId, targetUserId, target, roomService.kickPlayer(roomId, hostId, targetUserId));
            if (botUserService.isBotUser(targetUserId)) {
                botUserService.deleteBotUser(targetUserId);
            }
        });
    }

    /**
     * 연결이 끊긴 플레이어를 잠시 기다렸다가, 그때까지 돌아오지 않으면 내보낸다
     */
    public void scheduleLeaveByDisconnect(Player player) {
        try {
            taskScheduler.schedule(
                    () -> leaveIfStillDisconnected(player),
                    Instant.now().plusMillis(DISCONNECT_GRACE_MILLIS)
            );
        } catch (TaskRejectedException e) {
            // 서버가 꺼지면서 연결이 끊긴 경우. 방 정보도 함께 사라지므로 할 일이 없다
            log.debug("room.exit not scheduled - userId={}", player.getUserId());
        }
    }

    /**
     * 연결 없이 이름만 남은 방에서 내보낸다. 다른 방을 만들거나 들어가기 직전에 호출한다
     *
     * @param nextRoomId 들어가려는 방. 새로 만드는 경우 null
     */
    public void leaveAbandonedRoom(Long userId, String nextRoomId) {
        playerRepository.findById(userId)
                .filter(player -> !player.getRoomId().equals(nextRoomId))
                .filter(player -> !isConnected(userId))
                .ifPresent(player -> leaveSilently(player, roomService::abandonRoom));
    }

    /**
     * 게임 중에는 연결이 끊겨도 내보내지 않으므로, 게임이 끝나면 그동안 떠난 플레이어를 정리한다
     */
    @EventListener
    public void onGameEnded(GameEndEvent event) {
        playerRepository.findAllByRoomId(event.roomId()).stream()
                .filter(player -> !botUserService.isBotUser(player.getUserId()))
                .filter(player -> !isConnected(player.getUserId()))
                .forEach(this::scheduleLeaveByDisconnect);
    }

    private void leaveIfStillDisconnected(Player player) {
        // 그사이 나갔다가 새로 들어온 플레이어는 다른 객체이므로 건드리지 않는다
        boolean isSamePlayer = playerRepository.findById(player.getUserId())
                .filter(current -> current == player)
                .isPresent();
        if (!isSamePlayer || isConnected(player.getUserId())) {
            return;
        }
        leaveSilently(player, roomService::leaveRoom);
    }

    private boolean isConnected(Long userId) {
        SimpUser user = simpUserRegistry.getUser(String.valueOf(userId));
        return user != null && user.hasSessions();
    }

    private void leaveSilently(Player player, BiFunction<String, Long, LeaveRoomResult> leave) {
        String roomId = player.getRoomId();
        Long userId = player.getUserId();
        try {
            roomLockManager.runWithLock(roomId, () ->
                    completeExit(roomId, userId, player, leave.apply(roomId, userId)));
        } catch (CustomException e) {
            log.warn("room.exit skipped - roomId={}, userId={}, code={}", roomId, userId, e.getErrorCode().getCode());
        } catch (RuntimeException e) {
            log.error("room.exit unexpected failure - roomId={}, userId={}", roomId, userId, e);
        }
    }

    private void completeExit(String roomId, Long userId, Player player, LeaveRoomResult leaveRoomResult) {
        pendingRoomJoinOrchestrator.cancelPendingJoinTimeout(userId);
        broadcastRoomExit(roomId, player, leaveRoomResult);
        waitingBotRoomCleanupService.scheduleDrainIfWaitingBotOnly(roomId);
    }

    private void broadcastRoomExit(String roomId, Player player, LeaveRoomResult leaveRoomResult) {
        boolean wasActive = player != null && player.isActive();
        if (!wasActive) {
            return;
        }

        messagingTemplate.convertAndSend("/topic/room/" + roomId, leaveRoomResult.playerLeftEvent());
        if (leaveRoomResult.hasHostChangedEvent()) {
            messagingTemplate.convertAndSend("/topic/room/" + roomId, leaveRoomResult.hostChangedEvent());
        }
    }
}
