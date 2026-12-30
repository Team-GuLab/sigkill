package com.gulab.sigkillserver.domain.room.service;

import static com.gulab.sigkillserver.domain.room.constant.RoomConstants.PENDING_JOIN_TIMEOUT_MILLIS;

import com.gulab.sigkillserver.domain.bot.service.WaitingBotRoomCleanupService;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ScheduledFuture;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class PendingRoomJoinOrchestrator {

    @Qualifier("gameTaskScheduler")
    private final TaskScheduler taskScheduler;
    private final RoomService roomService;
    private final WaitingBotRoomCleanupService waitingBotRoomCleanupService;
    private final Map<Long, ScheduledFuture<?>> scheduledTasks = new ConcurrentHashMap<>();

    public void schedulePendingJoinTimeout(String roomId, Long userId) {
        ScheduledFuture<?> future = taskScheduler.schedule(
                () -> expirePendingJoin(roomId, userId),
                Instant.now().plusMillis(PENDING_JOIN_TIMEOUT_MILLIS)
        );
        replaceScheduledTask(userId, future);
        log.debug("room.pendingJoin scheduled - roomId={}, userId={}, timeoutMillis={}",
                roomId, userId, PENDING_JOIN_TIMEOUT_MILLIS);
    }

    public void cancelPendingJoinTimeout(Long userId) {
        ScheduledFuture<?> scheduledFuture = scheduledTasks.remove(userId);
        if (scheduledFuture != null) {
            scheduledFuture.cancel(false);
            log.debug("room.pendingJoin canceled - userId={}", userId);
        }
    }

    private void expirePendingJoin(String roomId, Long userId) {
        scheduledTasks.remove(userId);
        try {
            if (roomService.expirePendingJoin(roomId, userId)) {
                waitingBotRoomCleanupService.scheduleDrainIfWaitingBotOnly(roomId);
                log.info("room.pendingJoin expired - roomId={}, userId={}", roomId, userId);
            }
        } catch (RuntimeException e) {
            log.warn("room.pendingJoin expiration failed - roomId={}, userId={}, message={}",
                    roomId, userId, e.getMessage());
        }
    }

    private void replaceScheduledTask(Long userId, ScheduledFuture<?> newFuture) {
        if (newFuture == null) {
            return;
        }
        ScheduledFuture<?> previous = scheduledTasks.put(userId, newFuture);
        if (previous != null) {
            previous.cancel(false);
        }
    }
}
