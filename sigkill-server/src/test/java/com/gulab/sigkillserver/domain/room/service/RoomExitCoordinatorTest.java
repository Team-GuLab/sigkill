package com.gulab.sigkillserver.domain.room.service;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.gulab.sigkillserver.domain.bot.service.BotUserService;
import com.gulab.sigkillserver.domain.user.model.User;
import com.gulab.sigkillserver.domain.bot.service.WaitingBotRoomCleanupService;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameEndEvent;
import com.gulab.sigkillserver.domain.lock.RoomLockManager;
import com.gulab.sigkillserver.domain.room.dto.rest.response.LeaveRoomResult;
import com.gulab.sigkillserver.domain.room.dto.stomp.event.HostChangedEvent;
import com.gulab.sigkillserver.domain.room.dto.stomp.event.PlayerLeftEvent;
import com.gulab.sigkillserver.domain.room.model.Player;
import com.gulab.sigkillserver.domain.room.repository.PlayerRepository;
import com.gulab.sigkillserver.domain.user.model.UserRole;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.user.SimpUser;
import org.springframework.messaging.simp.user.SimpUserRegistry;
import org.springframework.scheduling.TaskScheduler;

class RoomExitCoordinatorTest {

    private final RoomService roomService = mock(RoomService.class);
    private final PendingRoomJoinOrchestrator pendingRoomJoinOrchestrator = mock(PendingRoomJoinOrchestrator.class);
    private final PlayerRepository playerRepository = mock(PlayerRepository.class);
    private final SimpMessagingTemplate messagingTemplate = mock(SimpMessagingTemplate.class);
    private final WaitingBotRoomCleanupService waitingBotRoomCleanupService = mock(WaitingBotRoomCleanupService.class);
    private final BotUserService botUserService = mock(BotUserService.class);
    private final SimpUserRegistry simpUserRegistry = mock(SimpUserRegistry.class);
    private final TaskScheduler taskScheduler = mock(TaskScheduler.class);
    private final RoomExitCoordinator roomExitCoordinator = new RoomExitCoordinator(
            roomService,
            new RoomLockManager(),
            pendingRoomJoinOrchestrator,
            playerRepository,
            messagingTemplate,
            waitingBotRoomCleanupService,
            botUserService,
            simpUserRegistry,
            taskScheduler,
            Duration.ofSeconds(30)
    );

    private Player saveActivePlayer(Long userId, String roomId) {
        return saveActivePlayer(userId, roomId, UserRole.GUEST);
    }

    private Player saveActiveBot(Long userId, String roomId) {
        return saveActivePlayer(userId, roomId, UserRole.BOT);
    }

    private Player saveActivePlayer(Long userId, String roomId, UserRole role) {
        Player player = Player.create(User.create(null, "player" + userId, role).withUserId(userId), roomId);
        player.activate();
        when(playerRepository.findById(userId)).thenReturn(Optional.of(player));
        return player;
    }

    private void connect(Long userId) {
        SimpUser simpUser = mock(SimpUser.class);
        when(simpUser.hasSessions()).thenReturn(true);
        when(simpUserRegistry.getUser(String.valueOf(userId))).thenReturn(simpUser);
    }

    private void runScheduledLeave() {
        ArgumentCaptor<Runnable> captor = ArgumentCaptor.forClass(Runnable.class);
        verify(taskScheduler).schedule(captor.capture(), any(Instant.class));
        captor.getValue().run();
    }

    @Test
    void pending_호스트_퇴장은_host_changed가_있어도_브로드캐스트하지_않는다() {
        // given
        String roomId = "1001";
        Long pendingHostId = 1L;
        Long newHostId = 2L;
        Player pendingHost = Player.create(User.create(null, "pendingHost", UserRole.GUEST).withUserId(pendingHostId), roomId);
        Player newHost = Player.create(User.create(null, "newHost", UserRole.GUEST).withUserId(newHostId), roomId);
        newHost.activate();
        LeaveRoomResult leaveRoomResult = LeaveRoomResult.of(
                PlayerLeftEvent.of(pendingHost, pendingHostId),
                HostChangedEvent.of(newHost, pendingHost, newHostId, "HOST_LEFT")
        );
        when(playerRepository.findById(pendingHostId)).thenReturn(Optional.of(pendingHost));
        when(roomService.leaveRoom(roomId, pendingHostId)).thenReturn(leaveRoomResult);

        // when
        roomExitCoordinator.leaveRoom(roomId, pendingHostId);

        // then
        verify(messagingTemplate, never()).convertAndSend("/topic/room/" + roomId, leaveRoomResult.playerLeftEvent());
        verify(messagingTemplate, never()).convertAndSend("/topic/room/" + roomId, leaveRoomResult.hostChangedEvent());
    }

    @Test
    void disconnect된_pending_호스트도_브로드캐스트하지_않는다() {
        // given
        String roomId = "1001";
        Long pendingHostId = 1L;
        Long newHostId = 2L;
        Player pendingHost = Player.create(User.create(null, "pendingHost", UserRole.GUEST).withUserId(pendingHostId), roomId);
        Player newHost = Player.create(User.create(null, "newHost", UserRole.GUEST).withUserId(newHostId), roomId);
        newHost.activate();
        LeaveRoomResult leaveRoomResult = LeaveRoomResult.of(
                PlayerLeftEvent.of(pendingHost, pendingHostId),
                HostChangedEvent.of(newHost, pendingHost, newHostId, "HOST_LEFT")
        );
        when(playerRepository.findById(pendingHostId)).thenReturn(Optional.of(pendingHost));
        when(roomService.leaveRoom(roomId, pendingHostId)).thenReturn(leaveRoomResult);

        // when
        roomExitCoordinator.scheduleLeaveByDisconnect(pendingHost);
        runScheduledLeave();

        // then
        verify(messagingTemplate, never()).convertAndSend("/topic/room/" + roomId, leaveRoomResult.playerLeftEvent());
        verify(messagingTemplate, never()).convertAndSend("/topic/room/" + roomId, leaveRoomResult.hostChangedEvent());
    }

    @Test
    void active_플레이어_퇴장은_기존대로_브로드캐스트한다() {
        // given
        String roomId = "1001";
        Long userId = 1L;
        Player activePlayer = Player.create(User.create(null, "active", UserRole.GUEST).withUserId(userId), roomId);
        activePlayer.activate();
        LeaveRoomResult leaveRoomResult = LeaveRoomResult.of(PlayerLeftEvent.of(activePlayer, 99L));
        when(playerRepository.findById(userId)).thenReturn(Optional.of(activePlayer));
        when(roomService.leaveRoom(roomId, userId)).thenReturn(leaveRoomResult);

        // when
        roomExitCoordinator.leaveRoom(roomId, userId);

        // then
        verify(messagingTemplate).convertAndSend("/topic/room/" + roomId, leaveRoomResult.playerLeftEvent());
    }

    @Test
    void 봇을_내보내면_봇_사용자도_지운다() {
        // given
        String roomId = "1001";
        Player bot = saveActiveBot(2L, roomId);
        LeaveRoomResult result = LeaveRoomResult.of(PlayerLeftEvent.of(bot, 1L).asKicked());
        when(roomService.kickPlayer(roomId, 1L, 2L)).thenReturn(result);

        // when
        roomExitCoordinator.kickPlayer(roomId, 1L, 2L);

        // then
        verify(messagingTemplate).convertAndSend("/topic/room/" + roomId, result.playerLeftEvent());
        verify(botUserService).deleteBotUser(2L);
    }

    @Nested
    class DisconnectTests {

        private static final String ROOM_ID = "1001";
        private static final Long USER_ID = 1L;

        @Test
        void 연결이_끊겨도_대기_시간_안에_돌아오면_방에_남는다() {
            // given
            Player player = saveActivePlayer(USER_ID, ROOM_ID);

            // when
            roomExitCoordinator.scheduleLeaveByDisconnect(player);
            connect(USER_ID);
            runScheduledLeave();

            // then
            verify(roomService, never()).leaveRoom(ROOM_ID, USER_ID);
        }

        @Test
        void 돌아왔다가_또_끊기면_마지막에_끊긴_때부터_다시_기다린다() {
            // given
            Player player = saveActivePlayer(USER_ID, ROOM_ID);
            ArgumentCaptor<Runnable> leaves = ArgumentCaptor.forClass(Runnable.class);
            when(roomService.leaveRoom(ROOM_ID, USER_ID))
                    .thenReturn(LeaveRoomResult.of(PlayerLeftEvent.of(player, 99L)));

            // when
            roomExitCoordinator.scheduleLeaveByDisconnect(player);
            roomExitCoordinator.scheduleLeaveByDisconnect(player);
            verify(taskScheduler, times(2)).schedule(leaves.capture(), any(Instant.class));

            // then
            leaves.getAllValues().getFirst().run();
            verify(roomService, never()).leaveRoom(ROOM_ID, USER_ID);
            leaves.getAllValues().getLast().run();
            verify(roomService).leaveRoom(ROOM_ID, USER_ID);
        }

        @Test
        void 연결이_끊기고_돌아오지_않으면_방에서_내보내고_알린다() {
            // given
            Player player = saveActivePlayer(USER_ID, ROOM_ID);
            LeaveRoomResult leaveRoomResult = LeaveRoomResult.of(PlayerLeftEvent.of(player, 99L));
            when(roomService.leaveRoom(ROOM_ID, USER_ID)).thenReturn(leaveRoomResult);

            // when
            roomExitCoordinator.scheduleLeaveByDisconnect(player);
            runScheduledLeave();

            // then
            verify(messagingTemplate).convertAndSend("/topic/room/" + ROOM_ID, leaveRoomResult.playerLeftEvent());
            verify(waitingBotRoomCleanupService).scheduleDrainIfWaitingBotOnly(ROOM_ID);
        }

        @Test
        void 대기_시간_안에_다른_방에_들어갔으면_새_방에서_내보내지_않는다() {
            // given
            Player oldPlayer = saveActivePlayer(USER_ID, ROOM_ID);

            // when
            roomExitCoordinator.scheduleLeaveByDisconnect(oldPlayer);
            saveActivePlayer(USER_ID, "2002");
            runScheduledLeave();

            // then
            verifyNoInteractions(roomService);
        }

        @Test
        void 게임이_끝나면_연결이_끊긴_사람만_퇴장을_예약한다() {
            // given
            Player gone = saveActivePlayer(USER_ID, ROOM_ID);
            Player present = saveActivePlayer(2L, ROOM_ID);
            Player bot = saveActiveBot(3L, ROOM_ID);
            connect(2L);
            when(playerRepository.findAllByRoomId(ROOM_ID)).thenReturn(List.of(gone, present, bot));
            GameEndEvent event = mock(GameEndEvent.class);
            when(event.roomId()).thenReturn(ROOM_ID);

            // when
            roomExitCoordinator.onGameEnded(event);
            runScheduledLeave();

            // then
            verify(roomService).leaveRoom(ROOM_ID, USER_ID);
        }
    }

    @Nested
    class LeaveAbandonedRoomTests {

        private static final String ROOM_ID = "1001";
        private static final Long USER_ID = 1L;

        @Test
        void 연결을_끊고_떠난_방이_있으면_게임_중이라도_정리한다() {
            // given
            Player player = saveActivePlayer(USER_ID, ROOM_ID);
            LeaveRoomResult leaveRoomResult = LeaveRoomResult.of(PlayerLeftEvent.of(player, 99L));
            when(roomService.abandonRoom(ROOM_ID, USER_ID)).thenReturn(leaveRoomResult);

            // when
            roomExitCoordinator.leaveAbandonedRoom(USER_ID, null);

            // then
            verify(messagingTemplate).convertAndSend("/topic/room/" + ROOM_ID, leaveRoomResult.playerLeftEvent());
        }

        @Test
        void 같은_방으로_돌아오는_중이면_내보내지_않는다() {
            // given
            saveActivePlayer(USER_ID, ROOM_ID);

            // when
            roomExitCoordinator.leaveAbandonedRoom(USER_ID, ROOM_ID);

            // then
            verifyNoInteractions(roomService);
        }

        @Test
        void 다른_탭에서_아직_연결_중이면_내보내지_않는다() {
            // given
            saveActivePlayer(USER_ID, ROOM_ID);
            connect(USER_ID);

            // when
            roomExitCoordinator.leaveAbandonedRoom(USER_ID, "2002");

            // then
            verifyNoInteractions(roomService);
        }
    }
}
