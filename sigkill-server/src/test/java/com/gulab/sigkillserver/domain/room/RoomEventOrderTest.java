package com.gulab.sigkillserver.domain.room;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gulab.sigkillserver.domain.bot.service.BotOrchestrator;
import com.gulab.sigkillserver.domain.bot.service.BotUserService;
import com.gulab.sigkillserver.domain.bot.service.WaitingBotRoomCleanupService;
import com.gulab.sigkillserver.domain.game.repository.GameMemoryRepository;
import com.gulab.sigkillserver.domain.game.repository.GamePlayerMemoryRepository;
import com.gulab.sigkillserver.domain.game.repository.GamePlayerRepository;
import com.gulab.sigkillserver.domain.game.repository.QuizChoiceNumberMappingMemoryRepository;
import com.gulab.sigkillserver.domain.game.repository.QuizChoiceNumberMappingRepository;
import com.gulab.sigkillserver.domain.game.repository.QuizMemoryRepository;
import com.gulab.sigkillserver.domain.game.repository.QuizRepository;
import com.gulab.sigkillserver.domain.game.repository.SelectedChoiceMemoryRepository;
import com.gulab.sigkillserver.domain.game.service.GameEventBuilder;
import com.gulab.sigkillserver.domain.game.service.GameFlowOrchestrator;
import com.gulab.sigkillserver.domain.game.service.GameService;
import com.gulab.sigkillserver.domain.lock.RoomLockManager;
import com.gulab.sigkillserver.domain.room.controller.RoomWebSocketController;
import com.gulab.sigkillserver.domain.room.dto.stomp.command.RoomIdCommand;
import com.gulab.sigkillserver.domain.room.dto.stomp.event.HostChangedEvent;
import com.gulab.sigkillserver.domain.room.dto.stomp.event.PlayerLeftEvent;
import com.gulab.sigkillserver.domain.room.repository.PlayerMemoryRepository;
import com.gulab.sigkillserver.domain.room.repository.PlayerRepository;
import com.gulab.sigkillserver.domain.room.repository.RoomMemoryRepository;
import com.gulab.sigkillserver.domain.room.repository.RoomRepository;
import com.gulab.sigkillserver.domain.room.service.PendingRoomJoinOrchestrator;
import com.gulab.sigkillserver.domain.room.service.RoomExitCoordinator;
import com.gulab.sigkillserver.domain.room.service.RoomService;
import com.gulab.sigkillserver.domain.user.model.User;
import com.gulab.sigkillserver.domain.user.model.UserRole;
import com.gulab.sigkillserver.domain.user.repository.UserMemoryRepository;
import com.gulab.sigkillserver.domain.user.repository.UserRepository;
import java.security.Principal;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.io.ClassPathResource;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.user.SimpUserRegistry;
import org.springframework.scheduling.TaskScheduler;

/**
 * 방 알림이 상태가 바뀐 순서대로 나가는지 확인한다.
 * 알림을 막 보내려는 순간에 다른 사람이 나가게 해서, 그 퇴장이 끼어들 수 있는지 본다
 */
class RoomEventOrderTest {

    private static final long OVERTAKE_WAIT_MILLIS = 200;

    private final UserRepository userRepository = new UserMemoryRepository();
    private final PlayerRepository playerRepository = new PlayerMemoryRepository();
    private final RoomRepository roomRepository = new RoomMemoryRepository();
    private final QuizRepository quizRepository =
            new QuizMemoryRepository(new ObjectMapper(), new ClassPathResource("quiz/quiz.json"));
    private final QuizChoiceNumberMappingRepository mappingRepository = new QuizChoiceNumberMappingMemoryRepository();
    private final GamePlayerRepository gamePlayerRepository = new GamePlayerMemoryRepository();
    private final RoomLockManager roomLockManager = new RoomLockManager();
    private final SimpMessagingTemplate messagingTemplate = mock(SimpMessagingTemplate.class);
    private final TaskScheduler taskScheduler = mock(TaskScheduler.class);
    private final WaitingBotRoomCleanupService cleanupService = mock(WaitingBotRoomCleanupService.class);
    private final BotUserService botUserService = new BotUserService(userRepository);
    private final GameService gameService = new GameService(
            userRepository, new GameMemoryRepository(), quizRepository, playerRepository, roomRepository,
            new SelectedChoiceMemoryRepository(), mappingRepository, gamePlayerRepository, new GameEventBuilder(),
            roomLockManager
    );
    private final RoomService roomService =
            new RoomService(roomRepository, userRepository, playerRepository, roomLockManager, gameService);
    private final PendingRoomJoinOrchestrator pendingRoomJoinOrchestrator =
            new PendingRoomJoinOrchestrator(taskScheduler, roomService, cleanupService);
    private final RoomExitCoordinator roomExitCoordinator = new RoomExitCoordinator(
            roomService, roomLockManager, pendingRoomJoinOrchestrator, playerRepository, messagingTemplate,
            cleanupService, botUserService, mock(SimpUserRegistry.class), taskScheduler
    );
    private final BotOrchestrator botOrchestrator = new BotOrchestrator(
            botUserService, roomService, roomRepository, playerRepository, roomLockManager, gameService,
            mock(GameFlowOrchestrator.class), quizRepository, mappingRepository, gamePlayerRepository,
            cleanupService, messagingTemplate, taskScheduler
    );
    private final RoomWebSocketController controller = new RoomWebSocketController(
            roomService, roomLockManager, pendingRoomJoinOrchestrator, roomExitCoordinator, botOrchestrator,
            messagingTemplate, mock(ApplicationEventPublisher.class)
    );

    private Long hostId;
    private Long guestId;
    private Long leaverId;
    private String roomId;
    private RoomIdCommand command;

    @BeforeEach
    void setUp() {
        hostId = createUser("방장");
        guestId = createUser("게스트");
        leaverId = createUser("나가는 사람");
        roomId = roomService.createRoom("순서", 6, hostId).roomId();
        roomService.confirmJoin(roomId, hostId);
        roomService.joinRoom(roomId, leaverId);
        roomService.confirmJoin(roomId, leaverId);
        roomService.joinRoom(roomId, guestId);
        command = new RoomIdCommand(roomId);
    }

    @Test
    void 참가자_목록을_보내는_중에_나간_사람은_목록보다_나중에_알린다() {
        roomService.confirmJoin(roomId, guestId);

        assertThat(sentWhileSomeoneLeaves(() -> controller.roomSnapshot(command, principal(guestId))))
                .containsExactly("RoomSnapshotEvent", "나가는 사람 퇴장");
    }

    @Test
    void 입장을_알리는_중에_나간_사람은_입장보다_나중에_알린다() {
        assertThat(sentWhileSomeoneLeaves(() -> controller.joinRoom(command, principal(guestId))))
                .containsExactly("PlayerJoinEvent", "나가는 사람 퇴장");
    }

    @Test
    void 준비를_알리는_중에_나간_사람은_준비보다_나중에_알린다() {
        roomService.confirmJoin(roomId, guestId);

        assertThat(sentWhileSomeoneLeaves(() -> controller.playerReady(command, principal(guestId))))
                .containsExactly("PlayerReadyEvent", "나가는 사람 퇴장");
    }

    @Test
    void 준비_취소를_알리는_중에_나간_사람은_준비_취소보다_나중에_알린다() {
        roomService.confirmJoin(roomId, guestId);
        roomService.readyPlayer(roomId, guestId);

        assertThat(sentWhileSomeoneLeaves(() -> controller.playerUnready(command, principal(guestId))))
                .containsExactly("PlayerUnreadyEvent", "나가는 사람 퇴장");
    }

    @Test
    void 방장_퇴장과_방장_변경_사이에_다른_알림이_끼어들지_않는다() {
        roomService.confirmJoin(roomId, guestId);

        List<String> sent = sentWhileSomeoneLeaves(() -> controller.leaveRoom(command, principal(hostId)));

        assertThat(sent).startsWith("방장 퇴장").contains("나가는 사람 퇴장");
        assertThat(sent.get(1)).endsWith("방장으로 변경");
    }

    @Test
    void 연결이_끊긴_방장을_내보낼_때도_다른_알림이_끼어들지_않는다() {
        roomService.confirmJoin(roomId, guestId);

        List<String> sent = sentWhileSomeoneLeaves(() -> roomExitCoordinator.leaveAbandonedRoom(hostId, null));

        assertThat(sent).startsWith("방장 퇴장").contains("나가는 사람 퇴장");
        assertThat(sent.get(1)).endsWith("방장으로 변경");
    }

    @Test
    void 봇_입장을_알리는_중에_나간_사람은_봇보다_나중에_알린다() {
        assertThat(sentWhileSomeoneLeaves(() -> controller.addBot(command, principal(hostId))))
                .containsExactly("PlayerJoinEvent", "나가는 사람 퇴장");
    }

    @Test
    void 봇_준비를_알리는_중에_나간_사람은_봇_준비보다_나중에_알린다() {
        AtomicReference<Runnable> botReady = new AtomicReference<>();
        when(taskScheduler.schedule(any(Runnable.class), any(Instant.class))).thenAnswer(invocation -> {
            botReady.set(invocation.getArgument(0));
            return null;
        });
        controller.addBot(command, principal(hostId));

        assertThat(sentWhileSomeoneLeaves(() -> botReady.get().run()))
                .containsExactly("PlayerReadyEvent", "나가는 사람 퇴장");
    }

    /**
     * action의 첫 알림이 나가기 직전에 leaver가 나가게 하고, 실제로 나간 알림의 순서를 돌려준다
     */
    private List<String> sentWhileSomeoneLeaves(Runnable action) {
        List<String> sent = new CopyOnWriteArrayList<>();
        AtomicBoolean isFirst = new AtomicBoolean(true);
        AtomicReference<CompletableFuture<Void>> leave = new AtomicReference<>();
        doAnswer(invocation -> {
            if (isFirst.getAndSet(false)) {
                leave.set(CompletableFuture.runAsync(() -> controller.leaveRoom(command, principal(leaverId))));
                waitForOvertake(leave.get());
            }
            sent.add(describe(invocation.getArgument(1)));
            return null;
        }).when(messagingTemplate).convertAndSend(eq("/topic/room/" + roomId), any(Object.class));

        action.run();
        leave.get().orTimeout(5, TimeUnit.SECONDS).join();
        return sent;
    }

    private String describe(Object event) {
        return switch (event) {
            case PlayerLeftEvent left -> left.player().nickname() + " 퇴장";
            case HostChangedEvent changed -> changed.newHost().nickname() + " 방장으로 변경";
            default -> event.getClass().getSimpleName();
        };
    }

    private void waitForOvertake(CompletableFuture<Void> leave) throws Exception {
        try {
            leave.get(OVERTAKE_WAIT_MILLIS, TimeUnit.MILLISECONDS);
        } catch (TimeoutException e) {
            // 순서를 지키면 앞선 알림이 끝날 때까지 퇴장이 기다린다
        }
    }

    private Long createUser(String nickname) {
        return userRepository.save(User.create(nickname + "-session", nickname, UserRole.GUEST)).getUserId();
    }

    private Principal principal(Long userId) {
        return () -> String.valueOf(userId);
    }
}
