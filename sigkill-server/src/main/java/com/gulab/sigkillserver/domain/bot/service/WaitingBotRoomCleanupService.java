package com.gulab.sigkillserver.domain.bot.service;

import com.gulab.sigkillserver.domain.room.dto.rest.response.LeaveRoomResult;
import com.gulab.sigkillserver.domain.lock.RoomLockManager;
import com.gulab.sigkillserver.domain.room.model.Player;
import com.gulab.sigkillserver.domain.room.model.Room;
import com.gulab.sigkillserver.domain.room.repository.PlayerRepository;
import com.gulab.sigkillserver.domain.room.repository.RoomRepository;
import com.gulab.sigkillserver.domain.room.service.RoomService;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadLocalRandom;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class WaitingBotRoomCleanupService {

    private static final long MIN_BOT_LEAVE_DELAY_MILLIS = 500L;
    private static final long MAX_BOT_LEAVE_DELAY_MILLIS = 1_500L;
    private static final long DRAIN_RETRY_BASE_DELAY_MILLIS = 1_000L;
    private static final long DRAIN_RETRY_MAX_DELAY_MILLIS = 8_000L;

    private final RoomRepository roomRepository;
    private final PlayerRepository playerRepository;
    private final BotUserService botUserService;
    private final RoomService roomService;
    private final RoomLockManager roomLockManager;
    private final SimpMessagingTemplate messagingTemplate;
    @Qualifier("botTaskScheduler")
    private final TaskScheduler botTaskScheduler;

    private final Set<String> drainingRoomIds = ConcurrentHashMap.newKeySet();
    private final Map<String, Integer> drainFailureCounts = new ConcurrentHashMap<>();

    public void scheduleDrainIfWaitingBotOnly(String roomId) {
        boolean shouldSchedule = roomLockManager.executeWithLock(roomId,
                () -> closeIfBotOnly(roomId) && drainingRoomIds.add(roomId));
        if (!shouldSchedule) {
            return;
        }
        scheduleDrain(roomId, randomDelay(MIN_BOT_LEAVE_DELAY_MILLIS, MAX_BOT_LEAVE_DELAY_MILLIS));
    }

    private void scheduleDrain(String roomId, long delayMillis) {
        botTaskScheduler.schedule(
                () -> drainRoom(roomId),
                Instant.now().plusMillis(delayMillis)
        );
    }

    private void drainRoom(String roomId) {
        try {
            DrainResult drainResult = roomLockManager.executeWithLock(roomId, () -> {
                DrainResult result = drainOneBot(roomId);
                if (result != null) {
                    broadcastDrainEvents(roomId, result);
                }
                return result;
            });
            if (drainResult == null) {
                completeDrain(roomId);
                return;
            }

            botUserService.deleteBotUser(drainResult.botUserId());
            drainFailureCounts.remove(roomId);

            if (drainResult.shouldContinue()) {
                scheduleDrain(roomId, randomDelay(MIN_BOT_LEAVE_DELAY_MILLIS, MAX_BOT_LEAVE_DELAY_MILLIS));
                return;
            }

            completeDrain(roomId);
        } catch (RuntimeException e) {
            handleDrainFailure(roomId, e);
        }
    }

    private DrainResult drainOneBot(String roomId) {
        if (!closeIfBotOnly(roomId)) {
            return null;
        }

        Player leavingBot = selectBotToLeave(
                roomRepository.getOrThrow(roomId), playerRepository.findAllByRoomId(roomId));
        boolean wasActive = leavingBot.isActive();
        LeaveRoomResult leaveRoomResult = roomService.leaveRoom(roomId, leavingBot.getUserId());
        return new DrainResult(leavingBot.getUserId(), wasActive, leaveRoomResult, closeIfBotOnly(roomId));
    }

    private Player selectBotToLeave(Room room, List<Player> botPlayers) {
        return botPlayers.stream()
                .filter(player -> room.isHost(player.getUserId()))
                .findFirst()
                .orElseGet(() -> botPlayers.stream()
                        .min(Comparator.comparing(Player::getCreatedAt))
                        .orElseThrow());
    }

    /**
     * @return 대기 중인 방에 봇만 남아 닫았으면 true
     */
    private boolean closeIfBotOnly(String roomId) {
        return roomRepository.findById(roomId)
                .map(room -> {
                    room.updateClosing(playerRepository.findAllByRoomId(roomId));
                    return room.isClosing();
                })
                .orElse(false);
    }

    private void broadcastDrainEvents(String roomId, DrainResult drainResult) {
        if (!drainResult.wasActive()) {
            return;
        }

        try {
            drainResult.leaveRoomResult().events().forEach(event ->
                    messagingTemplate.convertAndSend("/topic/room/" + roomId, event));
        } catch (RuntimeException e) {
            log.warn("bot.cleanup waiting-room-drain broadcast failed - roomId={}", roomId, e);
        }
    }

    private void handleDrainFailure(String roomId, RuntimeException e) {
        int failureCount = drainFailureCounts.merge(roomId, 1, Integer::sum);
        if (!roomLockManager.executeWithLock(roomId, () -> closeIfBotOnly(roomId))) {
            completeDrain(roomId);
            log.warn("bot.cleanup waiting-room-drain failed without retry - roomId={}, failureCount={}",
                    roomId, failureCount, e);
            return;
        }

        long retryDelayMillis = retryDelayMillis(failureCount);
        log.warn("bot.cleanup waiting-room-drain failed - roomId={}, failureCount={}, retryDelayMillis={}",
                roomId, failureCount, retryDelayMillis, e);
        scheduleDrain(roomId, retryDelayMillis);
    }

    private long retryDelayMillis(int failureCount) {
        long multiplier = 1L << Math.min(Math.max(failureCount - 1, 0), 3);
        return Math.min(DRAIN_RETRY_BASE_DELAY_MILLIS * multiplier, DRAIN_RETRY_MAX_DELAY_MILLIS);
    }

    private void completeDrain(String roomId) {
        drainingRoomIds.remove(roomId);
        drainFailureCounts.remove(roomId);
    }

    private long randomDelay(long minDelayMillis, long maxDelayMillis) {
        return ThreadLocalRandom.current().nextLong(minDelayMillis, maxDelayMillis + 1);
    }

    private record DrainResult(
            Long botUserId,
            boolean wasActive,
            LeaveRoomResult leaveRoomResult,
            boolean shouldContinue
    ) {
    }
}
