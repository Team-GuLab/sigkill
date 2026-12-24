package com.gulab.sigkillserver.domain.lock;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.EndQuizOrGameEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameLoadEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameStartEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.QuizStartEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.shared.QuizEndPlayerInfo;
import com.gulab.sigkillserver.domain.game.dto.stomp.shared.QuizResult;
import com.gulab.sigkillserver.domain.game.model.GamePlayer;
import com.gulab.sigkillserver.domain.game.repository.GameMemoryRepository;
import com.gulab.sigkillserver.domain.game.repository.GamePlayerMemoryRepository;
import com.gulab.sigkillserver.domain.game.repository.GamePlayerRepository;
import com.gulab.sigkillserver.domain.game.repository.GameRepository;
import com.gulab.sigkillserver.domain.game.repository.QuizChoiceNumberMappingMemoryRepository;
import com.gulab.sigkillserver.domain.game.repository.QuizChoiceNumberMappingRepository;
import com.gulab.sigkillserver.domain.game.repository.QuizMemoryRepository;
import com.gulab.sigkillserver.domain.game.repository.QuizRepository;
import com.gulab.sigkillserver.domain.game.repository.SelectedChoiceMemoryRepository;
import com.gulab.sigkillserver.domain.game.repository.SelectedChoiceRepository;
import com.gulab.sigkillserver.domain.game.service.GameEventBuilder;
import com.gulab.sigkillserver.domain.game.service.GameService;
import com.gulab.sigkillserver.domain.room.dto.rest.response.LeaveRoomResult;
import com.gulab.sigkillserver.domain.room.dto.shared.RoomInfoResponse;
import com.gulab.sigkillserver.domain.room.dto.stomp.event.PlayerReadyEvent;
import com.gulab.sigkillserver.domain.room.exception.PlayerErrorCode;
import com.gulab.sigkillserver.domain.room.exception.RoomErrorCode;
import com.gulab.sigkillserver.domain.room.model.Player;
import com.gulab.sigkillserver.domain.room.model.Room;
import com.gulab.sigkillserver.domain.room.repository.PlayerMemoryRepository;
import com.gulab.sigkillserver.domain.room.repository.PlayerRepository;
import com.gulab.sigkillserver.domain.room.repository.RoomMemoryRepository;
import com.gulab.sigkillserver.domain.room.repository.RoomRepository;
import com.gulab.sigkillserver.domain.room.service.RoomService;
import com.gulab.sigkillserver.domain.user.dto.rest.response.LoginResponse;
import com.gulab.sigkillserver.domain.user.repository.UserMemoryRepository;
import com.gulab.sigkillserver.domain.user.repository.UserRepository;
import com.gulab.sigkillserver.domain.user.service.UserService;
import jakarta.servlet.http.HttpSession;
import java.lang.reflect.Field;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.extension.ExtensionContext;
import org.junit.jupiter.api.extension.InvocationInterceptor;
import org.junit.jupiter.api.extension.ReflectiveInvocationContext;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.core.context.SecurityContextHolder;

@Tag("stress")
@EnabledIfSystemProperty(named = "runStressTests", matches = "true")
@ExtendWith(ConsistencyRulesIntegrationTest.RepeatAsSingleTestExtension.class)
class ConsistencyRulesIntegrationTest {
    private static final int STRESS_ATTEMPTS = 100;

    private UserRepository userRepository;
    private GameRepository gameRepository;
    private QuizRepository quizRepository;
    private PlayerRepository playerRepository;
    private RoomRepository roomRepository;
    private SelectedChoiceRepository selectedChoiceRepository;
    private QuizChoiceNumberMappingRepository quizChoiceNumberMappingRepository;
    private GamePlayerRepository gamePlayerRepository;
    private GameEventBuilder gameEventBuilder;
    private RoomLockManager roomLockManager;

    private UserService userService;
    private GameService gameService;
    private RoomService roomService;

    @BeforeEach
    void initObjects() {
        userRepository = new UserMemoryRepository();
        gameRepository = new GameMemoryRepository();
        quizRepository = new QuizMemoryRepository(new ObjectMapper(), new ClassPathResource("quiz/quiz.json"));
        playerRepository = new PlayerMemoryRepository();
        roomRepository = new RoomMemoryRepository();
        selectedChoiceRepository = new SelectedChoiceMemoryRepository();
        quizChoiceNumberMappingRepository = new QuizChoiceNumberMappingMemoryRepository();
        gamePlayerRepository = new GamePlayerMemoryRepository();
        gameEventBuilder = new GameEventBuilder();
        roomLockManager = new RoomLockManager();

        userService = new UserService(userRepository);

        gameService = new GameService(
                userRepository,
                gameRepository,
                quizRepository,
                playerRepository,
                roomRepository,
                selectedChoiceRepository,
                quizChoiceNumberMappingRepository,
                gamePlayerRepository,
                gameEventBuilder,
                roomLockManager
        );
        roomService = new RoomService(
                roomRepository,
                userRepository,
                playerRepository,
                roomLockManager,
                gameService
        );
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    private LoginResponse loginGuest(String sessionId) {
        HttpSession session = mock(HttpSession.class);
        when(session.getId()).thenReturn(sessionId);

        return userService.loginAsGuest(session);
    }

    private RoomInfoResponse createActiveRoom(String roomTitle, Integer capacity, Long userId) {
        RoomInfoResponse roomInfoResponse = roomService.createRoom(roomTitle, capacity, userId);
        roomService.confirmJoin(roomInfoResponse.roomId(), userId);
        return roomInfoResponse;
    }

    private RoomInfoResponse joinActiveRoom(String roomId, Long userId) {
        RoomInfoResponse roomInfoResponse = roomService.joinRoom(roomId, userId).roomInfoResponse();
        roomService.confirmJoin(roomId, userId);
        return roomInfoResponse;
    }

    private List<Throwable> runConcurrently(ThrowingRunnable... actions) throws InterruptedException {
        int threadCount = actions.length;
        ExecutorService pool = Executors.newFixedThreadPool(threadCount);
        CountDownLatch ready = new CountDownLatch(threadCount);
        CountDownLatch start = new CountDownLatch(1);
        CountDownLatch done = new CountDownLatch(threadCount);
        List<Throwable> errors = Collections.synchronizedList(new ArrayList<>());

        try {
            for (ThrowingRunnable action : actions) {
                pool.submit(() -> {
                    ready.countDown();
                    try {
                        start.await();
                        action.run();
                    } catch (Throwable t) {
                        errors.add(t);
                    } finally {
                        done.countDown();
                    }
                });
            }

            ready.await();
            start.countDown();
            done.await();
            return errors;
        } finally {
            pool.shutdown();
        }
    }

    private static String errorCodeOf(Throwable error) {
        return error instanceof CustomException customException
                ? customException.getErrorCode().getCode()
                : error.getClass().getSimpleName();
    }

    @FunctionalInterface
    private interface ThrowingRunnable {
        void run() throws Exception;
    }

    static class RepeatAsSingleTestExtension implements InvocationInterceptor {
        @Override
        public void interceptTestMethod(
                Invocation<Void> invocation,
                ReflectiveInvocationContext<Method> invocationContext,
                ExtensionContext extensionContext
        ) throws Throwable {
            Object currentTestInstance = extensionContext.getRequiredTestInstance();
            ConsistencyRulesIntegrationTest root = resolveRootTestInstance(currentTestInstance);
            Method testMethod = invocationContext.getExecutable();
            testMethod.setAccessible(true);

            try {
                invocation.proceed();
            } catch (Throwable t) {
                throw new AssertionError(
                        String.format("Failed at repetition 1/%d in %s", STRESS_ATTEMPTS, testMethod.getName()),
                        t
                );
            }

            for (int attempt = 2; attempt <= STRESS_ATTEMPTS; attempt++) {
                root.initObjects();
                root.clearSecurityContext();
                try {
                    testMethod.invoke(currentTestInstance);
                } catch (InvocationTargetException e) {
                    throw new AssertionError(
                            String.format(
                                    "Failed at repetition %d/%d in %s",
                                    attempt,
                                    STRESS_ATTEMPTS,
                                    testMethod.getName()
                            ),
                            e.getTargetException()
                    );
                }
            }
        }

        private ConsistencyRulesIntegrationTest resolveRootTestInstance(Object testInstance)
                throws IllegalAccessException {
            if (testInstance instanceof ConsistencyRulesIntegrationTest root) {
                return root;
            }

            Object cursor = testInstance;
            while (cursor != null) {
                Field outerField = findOuterField(cursor.getClass());
                if (outerField == null) {
                    break;
                }
                outerField.setAccessible(true);
                Object outer = outerField.get(cursor);
                if (outer instanceof ConsistencyRulesIntegrationTest root) {
                    return root;
                }
                cursor = outer;
            }

            throw new IllegalStateException("루트 테스트 인스턴스를 찾을 수 없습니다.");
        }

        private Field findOuterField(Class<?> clazz) {
            for (Field field : clazz.getDeclaredFields()) {
                if (field.getName().startsWith("this$")) {
                    return field;
                }
            }
            return null;
        }
    }

    @Nested
    class RoomCreateJoinConcurrencyTests {
        @Test
        void 동시에_여러_사용자가_방을_만들어도_서로_다른_방_번호가_발급된다() throws InterruptedException {
            // given
            LoginResponse user1 = loginGuest("session1");
            LoginResponse user2 = loginGuest("session2");
            LoginResponse user3 = loginGuest("session3");
            LoginResponse user4 = loginGuest("session4");
            LoginResponse user5 = loginGuest("session5");
            LoginResponse user6 = loginGuest("session6");
            List<Long> userIds = List.of(
                    user1.userId(),
                    user2.userId(),
                    user3.userId(),
                    user4.userId(),
                    user5.userId(),
                    user6.userId()
            );
            Set<String> roomIds = ConcurrentHashMap.newKeySet();

            // when
            List<Throwable> errors = runConcurrently(
                    () -> {
                        RoomInfoResponse res = createActiveRoom("테스트 방", 6, user1.userId());
                        roomIds.add(res.roomId());
                    },
                    () -> {
                        RoomInfoResponse res = createActiveRoom("테스트 방", 6, user2.userId());
                        roomIds.add(res.roomId());
                    },
                    () -> {
                        RoomInfoResponse res = createActiveRoom("테스트 방", 6, user3.userId());
                        roomIds.add(res.roomId());
                    },
                    () -> {
                        RoomInfoResponse res = createActiveRoom("테스트 방", 6, user4.userId());
                        roomIds.add(res.roomId());
                    },
                    () -> {
                        RoomInfoResponse res = createActiveRoom("테스트 방", 6, user5.userId());
                        roomIds.add(res.roomId());
                    },
                    () -> {
                        RoomInfoResponse res = createActiveRoom("테스트 방", 6, user6.userId());
                        roomIds.add(res.roomId());
                    }
            );

            // then
            assertThat(errors).isEmpty();
            assertThat(roomIds).hasSize(userIds.size());
            assertThat(roomIds).doesNotContainNull();
            var createdRooms = roomRepository.findAll();
            assertThat((long) createdRooms.size()).isEqualTo(userIds.size());
            assertThat(createdRooms).extracting(Room::getHostId)
                    .containsExactlyInAnyOrderElementsOf(userIds);
        }

        @Test
        void 같은_사용자가_동시에_여러_번_방_만들기를_눌러도_방은_하나만_만들어진다() throws InterruptedException {
            // given
            LoginResponse rs = loginGuest("session1");

            // when
            List<Throwable> errors = runConcurrently(
                    () -> createActiveRoom("테스트 방", 6, rs.userId()),
                    () -> createActiveRoom("테스트 방", 6, rs.userId())
            );

            // then
            assertThat(errors).hasSize(1);
            assertThat(roomRepository.findAll()).hasSize(1);
            assertThat(playerRepository.findAll()).hasSize(1);
            assertThat(playerRepository.findAll().getFirst().getUserId()).isEqualTo(rs.userId());
        }

        @Test
        void 동시에_여러_사용자가_입장해도_방_정원을_넘겨_입장되지_않는다() throws InterruptedException {
            // given
            long hostUserId = loginGuest("hostSession").userId();
            final int TEST_CAPACITY = 2;

            LoginResponse user1 = loginGuest("session1");
            LoginResponse user2 = loginGuest("session2");
            LoginResponse user3 = loginGuest("session3");
            LoginResponse user4 = loginGuest("session4");
            LoginResponse user5 = loginGuest("session5");

            RoomInfoResponse res = createActiveRoom("테스트 방", TEST_CAPACITY, hostUserId);
            String roomId = res.roomId();

            // when
            List<Throwable> errors = runConcurrently(
                    () -> joinActiveRoom(roomId, user1.userId()),
                    () -> joinActiveRoom(roomId, user2.userId()),
                    () -> joinActiveRoom(roomId, user3.userId()),
                    () -> joinActiveRoom(roomId, user4.userId()),
                    () -> joinActiveRoom(roomId, user5.userId())
            );

            // then
            List<Player> players = playerRepository.findAllByRoomId(roomId);
            Map<String, Long> errorCodeCounts = errors.stream()
                    .collect(Collectors.groupingBy(
                            error -> {
                                if (error instanceof CustomException customException) {
                                    return customException.getErrorCode().getCode();
                                }
                                return error.getClass().getSimpleName();
                            },
                            Collectors.counting()
                    ));
            assertThat(errors)
                    .withFailMessage("errors.size=%s, errorCodeCounts=%s, players(userId)=%s",
                            errors.size(), errorCodeCounts, players.stream().map(Player::getUserId).toList())
                    .hasSize(4);
            assertThat(errorCodeCounts).containsOnlyKeys(RoomErrorCode.ROOM_FULL.name());
            assertThat(errorCodeCounts.get(RoomErrorCode.ROOM_FULL.name())).isEqualTo(4L);
            assertThat(players)
                    .withFailMessage("players(userId)=%s, errorCodeCounts=%s",
                            players.stream().map(Player::getUserId).toList(), errorCodeCounts)
                    .hasSize(TEST_CAPACITY);
        }

        @Test
        void 게임_시작_요청과_입장_요청이_동시에_도착해도_시작_시점의_참가자_스냅샷과_실제_방_인원이_일치한다() throws InterruptedException {
            // given
            long hostUserId = loginGuest("hostSession").userId();
            long readyGuestUserId = loginGuest("readyGuestSession").userId();
            long lateJoinerUserId = loginGuest("lateJoinerSession").userId();

            RoomInfoResponse createdRoom = createActiveRoom("테스트 방", 3, hostUserId);
            String roomId = createdRoom.roomId();
            joinActiveRoom(roomId, readyGuestUserId);
            roomService.readyPlayer(roomId, readyGuestUserId);

            AtomicReference<GameStartEvent> gameStartEventRef = new AtomicReference<>();

            // when
            List<Throwable> errors = runConcurrently(
                    () -> gameStartEventRef.set(roomService.startGame(roomId, hostUserId)),
                    () -> joinActiveRoom(roomId, lateJoinerUserId)
            );

            // then
            GameStartEvent gameStartEvent = gameStartEventRef.get();
            if (gameStartEvent == null) {
                assertThat(errors).extracting(ConsistencyRulesIntegrationTest::errorCodeOf)
                        .containsExactly(RoomErrorCode.PLAYERS_NOT_READY.name());
                assertThat(roomRepository.findById(roomId).orElseThrow().isInGame()).isFalse();
                return;
            }
            assertThat(errors).extracting(ConsistencyRulesIntegrationTest::errorCodeOf)
                    .containsExactly(RoomErrorCode.ROOM_IN_GAME.name());

            List<Long> snapshotUserIds = gameStartEvent.payload().players().stream()
                    .map(QuizEndPlayerInfo::userId)
                    .toList();
            // 자리만 예약하고 입장을 확정하지 못한 사용자는 참가자가 아니며, 제한 시간이 지나면 정리된다
            List<Long> roomUserIds = playerRepository.findAllByRoomId(roomId).stream()
                    .filter(Player::isActive)
                    .map(Player::getUserId)
                    .toList();

            assertThat(roomUserIds).containsExactlyInAnyOrder(hostUserId, readyGuestUserId);
            assertThat(snapshotUserIds).containsExactlyInAnyOrderElementsOf(roomUserIds);
            assertThat(gamePlayerRepository.getByGameId(gameStartEvent.gameId()))
                    .extracting(GamePlayer::getUserId)
                    .containsExactlyInAnyOrderElementsOf(roomUserIds);
        }
    }

    @Nested
    class RoomLeaveHostTransitionConcurrencyTests {
        @Test
        void 나가는_사용자와_들어오는_사용자가_겹쳐도_방_참가자_목록이_깨지지_않는다() throws InterruptedException {
            // given
            long hostUserId = loginGuest("hostSession").userId();
            long leavingGuestUserId = loginGuest("leavingGuestSession").userId();
            long joiningGuestUserId = loginGuest("joiningGuestSession").userId();
            RoomInfoResponse createdRoom = createActiveRoom("테스트 방", 3, hostUserId);
            String roomId = createdRoom.roomId();
            joinActiveRoom(roomId, leavingGuestUserId);

            // when
            List<Throwable> errors = runConcurrently(
                    () -> roomService.leaveRoom(roomId, leavingGuestUserId),
                    () -> joinActiveRoom(roomId, joiningGuestUserId)
            );

            // then
            assertThat(errors).isEmpty();
            List<Player> players = playerRepository.findAllByRoomId(roomId);
            assertThat(players).hasSize(2);
            assertThat(players).extracting(Player::getUserId).
                    containsExactlyInAnyOrder(hostUserId, joiningGuestUserId)
                    .doesNotContain(leavingGuestUserId);
        }

        @Test
        void 방_나가기_요청과_게임_시작_요청이_동시에_도착해도_게임_참가자와_방_인원_정보가_일치한다() throws InterruptedException {
            // given
            long hostUserId = loginGuest("hostSession").userId();
            long leavingGuestUserId = loginGuest("leavingGuestSession").userId();
            long stayingGuestUserId = loginGuest("stayingGuestSession").userId();

            RoomInfoResponse createdRoom = createActiveRoom("테스트 방", 3, hostUserId);
            String roomId = createdRoom.roomId();
            joinActiveRoom(roomId, leavingGuestUserId);
            joinActiveRoom(roomId, stayingGuestUserId);
            roomService.readyPlayer(roomId, leavingGuestUserId);
            roomService.readyPlayer(roomId, stayingGuestUserId);

            AtomicReference<GameStartEvent> gameStartEventRef = new AtomicReference<>();

            // when
            List<Throwable> errors = runConcurrently(
                    () -> gameStartEventRef.set(roomService.startGame(roomId, hostUserId)),
                    () -> roomService.leaveRoom(roomId, leavingGuestUserId)
            );

            // then
            GameStartEvent gameStartEvent = gameStartEventRef.get();
            assertThat(gameStartEvent).isNotNull();

            List<Long> gamePlayerUserIds = gamePlayerRepository.getByGameId(gameStartEvent.gameId()).stream()
                    .map(GamePlayer::getUserId)
                    .toList();
            List<Long> snapshotUserIds = gameStartEvent.payload().players().stream()
                    .map(QuizEndPlayerInfo::userId)
                    .toList();
            List<Long> roomUserIds = playerRepository.findAllByRoomId(roomId).stream()
                    .map(Player::getUserId)
                    .toList();

            assertThat(gamePlayerUserIds).containsExactlyInAnyOrderElementsOf(roomUserIds);
            assertThat(snapshotUserIds).containsExactlyInAnyOrderElementsOf(roomUserIds);

            if (errors.isEmpty()) {
                // 나가기가 먼저 처리됨
                assertThat(roomUserIds).containsExactlyInAnyOrder(hostUserId, stayingGuestUserId);
            } else {
                // 시작이 먼저 처리되면 게임 중이므로 나갈 수 없다
                assertThat(errors).extracting(ConsistencyRulesIntegrationTest::errorCodeOf)
                        .containsExactly(RoomErrorCode.CANNOT_LEAVE_DURING_GAME.name());
                assertThat(roomUserIds)
                        .containsExactlyInAnyOrder(hostUserId, leavingGuestUserId, stayingGuestUserId);
            }
        }

        @Test
        void 방장이_나가는_순간_게임_시작_요청이_겹쳐도_새_방장이_정상적으로_결정된다() throws InterruptedException {
            // given
            long hostUserId = loginGuest("hostSession").userId();
            long guest1UserId = loginGuest("guest1Session").userId();
            long guest2UserId = loginGuest("guest2Session").userId();

            RoomInfoResponse createdRoom = createActiveRoom("테스트 방", 3, hostUserId);
            String roomId = createdRoom.roomId();
            joinActiveRoom(roomId, guest1UserId);
            joinActiveRoom(roomId, guest2UserId);
            roomService.readyPlayer(roomId, guest1UserId);
            roomService.readyPlayer(roomId, guest2UserId);

            AtomicReference<GameStartEvent> gameStartEventRef = new AtomicReference<>();
            AtomicReference<LeaveRoomResult> leaveRoomResultRef = new AtomicReference<>();

            // when
            List<Throwable> errors = runConcurrently(
                    () -> leaveRoomResultRef.set(roomService.leaveRoom(roomId, hostUserId)),
                    () -> gameStartEventRef.set(roomService.startGame(roomId, hostUserId))
            );

            // then
            Room room = roomRepository.findById(roomId).orElseThrow();
            List<Player> players = playerRepository.findAllByRoomId(roomId);
            List<Long> remainingUserIds = players.stream()
                    .map(Player::getUserId)
                    .toList();
            GameStartEvent gameStartEvent = gameStartEventRef.get();
            LeaveRoomResult leaveRoomResult = leaveRoomResultRef.get();

            if (gameStartEvent == null) {
                // 나가기가 먼저 처리됨
                assertThat(errors).extracting(ConsistencyRulesIntegrationTest::errorCodeOf)
                        .containsExactly(PlayerErrorCode.PLAYER_NOT_IN_ANY_ROOM.name());
                assertThat(room.isInGame()).isFalse();
                assertThat(remainingUserIds).containsExactlyInAnyOrder(guest1UserId, guest2UserId);
                assertThat(remainingUserIds).contains(room.getHostId());
                assertThat(leaveRoomResult.hasHostChangedEvent()).isTrue();
            } else {
                // 시작이 먼저 처리되면 게임 중이므로 방장도 나갈 수 없다
                assertThat(errors).extracting(ConsistencyRulesIntegrationTest::errorCodeOf)
                        .containsExactly(RoomErrorCode.CANNOT_LEAVE_DURING_GAME.name());
                assertThat(room.isInGame()).isTrue();
                assertThat(room.getHostId()).isEqualTo(hostUserId);
                assertThat(remainingUserIds).containsExactlyInAnyOrder(hostUserId, guest1UserId, guest2UserId);
                assertThat(gamePlayerRepository.getByGameId(gameStartEvent.gameId()))
                        .extracting(GamePlayer::getUserId)
                        .containsExactlyInAnyOrder(hostUserId, guest1UserId, guest2UserId);
            }
        }

        @Test
        void 방장_퇴장과_자동_퇴장이_동시에_발생해도_방장_변경_안내는_한_번만_전달된다() throws InterruptedException {
            // given
            long hostId = loginGuest("host").userId();
            long guest1 = loginGuest("g1").userId();
            long guest2 = loginGuest("g2").userId();

            String roomId = createActiveRoom("방", 4, hostId).roomId();
            joinActiveRoom(roomId, guest1);
            joinActiveRoom(roomId, guest2);

            List<LeaveRoomResult> results = Collections.synchronizedList(new ArrayList<>());

            // when
            List<Throwable> errors = runConcurrently(
                    () -> results.add(roomService.leaveRoom(roomId, hostId)),
                    () -> results.add(roomService.leaveRoom(roomId, hostId))
            );

            // then
            assertThat(errors).hasSize(1);
            long hostChangedCount = results.stream().filter(LeaveRoomResult::hasHostChangedEvent).count();
            assertThat(hostChangedCount).isEqualTo(1);
        }
    }

    @Nested
    class ReadyStartBoundaryTests {
        @Test
        void 준비_완료와_퇴장이_동시에_일어나도_시작_가능_여부는_최종_참가자_기준으로_계산된다() throws InterruptedException {
            // given
            long hostUserId = loginGuest("hostSession").userId();
            long readyGuestUserId = loginGuest("readyGuestSession").userId();
            long leavingGuestUserId = loginGuest("leavingGuestSession").userId();

            RoomInfoResponse createdRoom = createActiveRoom("테스트 방", 3, hostUserId);
            String roomId = createdRoom.roomId();
            joinActiveRoom(roomId, readyGuestUserId);
            joinActiveRoom(roomId, leavingGuestUserId);
            AtomicReference<PlayerReadyEvent> readyEventRef = new AtomicReference<>();

            // when
            List<Throwable> errors = runConcurrently(
                    () -> readyEventRef.set(roomService.readyPlayer(roomId, readyGuestUserId)),
                    () -> roomService.leaveRoom(roomId, leavingGuestUserId)
            );

            // then
            assertThat(errors).isEmpty();
            List<Player> players = playerRepository.findAllByRoomId(roomId);
            assertThat(players).extracting(Player::getUserId)
                    .containsExactlyInAnyOrder(hostUserId, readyGuestUserId)
                    .doesNotContain(leavingGuestUserId);

            GameStartEvent gameStartEvent = roomService.startGame(roomId, hostUserId);
            assertThat(gameStartEvent.payload().players())
                    .extracting(QuizEndPlayerInfo::userId)
                    .containsExactlyInAnyOrder(hostUserId, readyGuestUserId);
        }

        @Test
        void 준비_취소와_게임_시작_요청이_동시에_일어나면_직렬화된_결과만_발생한다() throws InterruptedException {
            // given
            long hostUserId = loginGuest("hostSession").userId();
            long readyGuest1UserId = loginGuest("readyGuest1Session").userId();
            long readyGuest2UserId = loginGuest("readyGuest2Session").userId();

            RoomInfoResponse createdRoom = createActiveRoom("테스트 방", 3, hostUserId);
            String roomId = createdRoom.roomId();
            joinActiveRoom(roomId, readyGuest1UserId);
            joinActiveRoom(roomId, readyGuest2UserId);
            roomService.readyPlayer(roomId, readyGuest1UserId);
            roomService.readyPlayer(roomId, readyGuest2UserId);

            AtomicReference<GameStartEvent> gameStartEventRef = new AtomicReference<>();

            // when
            List<Throwable> errors = runConcurrently(
                    () -> roomService.unreadyPlayer(roomId, readyGuest1UserId),
                    () -> gameStartEventRef.set(roomService.startGame(roomId, hostUserId))
            );

            // then
            assertThat(errors).hasSize(1);
            assertThat(errors.get(0)).isInstanceOf(CustomException.class);

            Room room = roomRepository.findById(roomId).orElseThrow();
            String errorCode = ((CustomException) errors.get(0)).getErrorCode().getCode();
            GameStartEvent gameStartEvent = gameStartEventRef.get();

            if (gameStartEvent == null) {
                assertThat(errorCode).isEqualTo(RoomErrorCode.PLAYERS_NOT_READY.name());
                assertThat(room.isInGame()).isFalse();
            } else {
                assertThat(errorCode).isEqualTo(RoomErrorCode.ROOM_IN_GAME.name());
                assertThat(room.isInGame()).isTrue();
            }
        }
    }

    @Nested
    class GameLoadEndBoundaryTests {
        @Test
        void 참가자들이_동시에_게임_화면_로딩을_완료해도_전체_로딩_완료는_한_번만_확정된다() throws InterruptedException {
            // given
            long hostUserId = loginGuest("hostSession").userId();
            long guest1UserId = loginGuest("guest1Session").userId();
            long guest2UserId = loginGuest("guest2Session").userId();

            String roomId = createActiveRoom("테스트 방", 3, hostUserId).roomId();
            joinActiveRoom(roomId, guest1UserId);
            joinActiveRoom(roomId, guest2UserId);
            roomService.readyPlayer(roomId, guest1UserId);
            roomService.readyPlayer(roomId, guest2UserId);
            Long gameId = roomService.startGame(roomId, hostUserId).gameId();

            List<GameLoadEvent> loadEvents = Collections.synchronizedList(new ArrayList<>());

            // when
            List<Throwable> errors = runConcurrently(
                    () -> loadEvents.add(gameService.loadGame(hostUserId, gameId)),
                    () -> loadEvents.add(gameService.loadGame(guest1UserId, gameId)),
                    () -> loadEvents.add(gameService.loadGame(guest2UserId, gameId))
            );

            // then
            assertThat(errors).isEmpty();
            long allLoadedTrueCount = loadEvents.stream()
                    .filter(event -> event.payload().allLoaded())
                    .count();
            assertThat(allLoadedTrueCount).isEqualTo(1);
        }
    }

    @Nested
    class RoundTransitionConcurrencyTests {
        @Test
        void 라운드_종료와_다음_라운드_시작이_겹쳐도_문제_순서가_중복되거나_건너뛰지_않는다() throws InterruptedException {
            // given
            long hostUserId = loginGuest("hostSession").userId();
            long guest1UserId = loginGuest("guest1Session").userId();
            long guest2UserId = loginGuest("guest2Session").userId();

            String roomId = createActiveRoom("테스트 방", 3, hostUserId).roomId();
            joinActiveRoom(roomId, guest1UserId);
            joinActiveRoom(roomId, guest2UserId);
            roomService.readyPlayer(roomId, guest1UserId);
            roomService.readyPlayer(roomId, guest2UserId);

            Long gameId = roomService.startGame(roomId, hostUserId).gameId();
            gameService.startQuiz(hostUserId, roomId, gameId);

            long firstQuizId = gameRepository.findById(gameId).orElseThrow().getCurrentQuizId();
            var firstQuiz = quizRepository.findById(firstQuizId).orElseThrow();
            var choiceMapping = quizChoiceNumberMappingRepository.findByGameIdAndQuizId(gameId, firstQuizId)
                    .orElseThrow();
            int correctChoiceNumber = choiceMapping.getNumberToChoiceId().entrySet().stream()
                    .filter(entry -> entry.getValue().equals(firstQuiz.correctChoiceId()))
                    .findFirst()
                    .orElseThrow()
                    .getKey();

            gameService.submitChoice(hostUserId, gameId, firstQuizId, correctChoiceNumber);
            gameService.submitChoice(guest1UserId, gameId, firstQuizId, correctChoiceNumber);
            gameService.submitChoice(guest2UserId, gameId, firstQuizId, correctChoiceNumber);

            AtomicReference<QuizStartEvent> nextQuizStartEventRef = new AtomicReference<>();

            // when
            List<Throwable> errors = runConcurrently(
                    () -> gameService.endQuiz(hostUserId, roomId, gameId, firstQuizId),
                    () -> nextQuizStartEventRef.set(gameService.startQuiz(hostUserId, roomId, gameId))
            );

            // then
            assertThat(errors.size()).isLessThanOrEqualTo(1);
            assertThat(nextQuizStartEventRef.get()).isNotNull();

            var gameAfter = gameRepository.findById(gameId).orElseThrow();
            assertThat(gameAfter.getCurrentQuizIndex()).isEqualTo(1);
            assertThat(gameAfter.getCurrentQuizId()).isNotEqualTo(firstQuizId);
            assertThat(nextQuizStartEventRef.get().payload().quiz().quizId()).isEqualTo(gameAfter.getCurrentQuizId());
        }

        @Test
        void 같은_라운드의_종료_처리_요청이_중복되어도_결과_집계는_한_번만_수행된다() throws InterruptedException {
            // given
            long hostUserId = loginGuest("hostSession").userId();
            long guest1UserId = loginGuest("guest1Session").userId();
            long guest2UserId = loginGuest("guest2Session").userId();

            String roomId = createActiveRoom("테스트 방", 3, hostUserId).roomId();
            joinActiveRoom(roomId, guest1UserId);
            joinActiveRoom(roomId, guest2UserId);
            roomService.readyPlayer(roomId, guest1UserId);
            roomService.readyPlayer(roomId, guest2UserId);

            Long gameId = roomService.startGame(roomId, hostUserId).gameId();
            gameService.startQuiz(hostUserId, roomId, gameId);
            long quizId = gameRepository.findById(gameId).orElseThrow().getCurrentQuizId();

            var quiz = quizRepository.findById(quizId).orElseThrow();
            var mapping = quizChoiceNumberMappingRepository.findByGameIdAndQuizId(gameId, quizId).orElseThrow();
            int correctChoiceNumber = mapping.getNumberToChoiceId().entrySet().stream()
                    .filter(entry -> entry.getValue().equals(quiz.correctChoiceId()))
                    .findFirst()
                    .orElseThrow()
                    .getKey();

            gameService.submitChoice(hostUserId, gameId, quizId, correctChoiceNumber);
            gameService.submitChoice(guest1UserId, gameId, quizId, correctChoiceNumber);
            gameService.submitChoice(guest2UserId, gameId, quizId, correctChoiceNumber);
            List<EndQuizOrGameEvent> successEvents = Collections.synchronizedList(new ArrayList<>());

            // when
            List<Throwable> errors = runConcurrently(
                    () -> successEvents.add(gameService.endQuiz(hostUserId, roomId, gameId, quizId)),
                    () -> successEvents.add(gameService.endQuiz(hostUserId, roomId, gameId, quizId))
            );

            // then
            assertThat(successEvents).hasSize(1);
            assertThat(errors).hasSize(1);
            assertThat(gamePlayerRepository.getByGameId(gameId))
                    .extracting(GamePlayer::getScore)
                    .containsOnly(1);
        }
    }

    @Nested
    class SubmitScoringEndBoundaryTests {
        @Test
        void 한_사용자가_답을_연속으로_제출하면_가장_마지막_제출만_최종_답으로_인정된다() throws InterruptedException {
            // given
            long hostUserId = loginGuest("hostSession").userId();
            long guestUserId = loginGuest("guestSession").userId();

            String roomId = createActiveRoom("테스트 방", 2, hostUserId).roomId();
            joinActiveRoom(roomId, guestUserId);
            roomService.readyPlayer(roomId, guestUserId);

            Long gameId = roomService.startGame(roomId, hostUserId).gameId();
            gameService.startQuiz(hostUserId, roomId, gameId);
            long quizId = gameRepository.findById(gameId).orElseThrow().getCurrentQuizId();

            var quiz = quizRepository.findById(quizId).orElseThrow();
            var mapping = quizChoiceNumberMappingRepository.findByGameIdAndQuizId(gameId, quizId).orElseThrow();
            int correctChoiceNumber = mapping.getNumberToChoiceId().entrySet().stream()
                    .filter(entry -> entry.getValue().equals(quiz.correctChoiceId()))
                    .findFirst()
                    .orElseThrow()
                    .getKey();
            int wrongChoiceNumber = mapping.getNumberToChoiceId().keySet().stream()
                    .filter(number -> number != correctChoiceNumber)
                    .findFirst()
                    .orElseThrow();

            // when
            List<Throwable> errors = runConcurrently(
                    () -> gameService.submitChoice(hostUserId, gameId, quizId, wrongChoiceNumber),
                    () -> {
                        Thread.sleep(20);
                        gameService.submitChoice(hostUserId, gameId, quizId, correctChoiceNumber);
                    }
            );
            EndQuizOrGameEvent endQuizResult = gameService.endQuiz(hostUserId, roomId, gameId, quizId);

            // then
            assertThat(errors).isEmpty();
            QuizEndPlayerInfo hostResult = endQuizResult.quizEndEvent().payload().players().stream()
                    .filter(info -> info.userId().equals(hostUserId))
                    .findFirst()
                    .orElseThrow();
            assertThat(hostResult.quizResult()).isEqualTo(QuizResult.CORRECT);
        }

        @Test
        void 답_제출과_라운드_종료가_동시에_발생해도_채점_결과는_요청_순서에_따라_흔들리지_않는다() throws InterruptedException {
            // given
            long hostUserId = loginGuest("hostSession").userId();
            long guestUserId = loginGuest("guestSession").userId();

            String roomId = createActiveRoom("테스트 방", 2, hostUserId).roomId();
            joinActiveRoom(roomId, guestUserId);
            roomService.readyPlayer(roomId, guestUserId);

            Long gameId = roomService.startGame(roomId, hostUserId).gameId();
            gameService.startQuiz(hostUserId, roomId, gameId);
            long quizId = gameRepository.findById(gameId).orElseThrow().getCurrentQuizId();

            var quiz = quizRepository.findById(quizId).orElseThrow();
            var mapping = quizChoiceNumberMappingRepository.findByGameIdAndQuizId(gameId, quizId).orElseThrow();
            int correctChoiceNumber = mapping.getNumberToChoiceId().entrySet().stream()
                    .filter(entry -> entry.getValue().equals(quiz.correctChoiceId()))
                    .findFirst()
                    .orElseThrow()
                    .getKey();

            AtomicReference<Throwable> submitErrorRef = new AtomicReference<>();
            AtomicReference<EndQuizOrGameEvent> endQuizResultRef = new AtomicReference<>();

            // when
            List<Throwable> errors = runConcurrently(
                    () -> {
                        try {
                            gameService.submitChoice(hostUserId, gameId, quizId, correctChoiceNumber);
                        } catch (Throwable t) {
                            submitErrorRef.set(t);
                            throw t;
                        }
                    },
                    () -> endQuizResultRef.set(gameService.endQuiz(hostUserId, roomId, gameId, quizId))
            );

            // then
            assertThat(errors).hasSizeLessThanOrEqualTo(1);
            EndQuizOrGameEvent endQuizResult = endQuizResultRef.get();
            assertThat(endQuizResult).isNotNull();

            QuizEndPlayerInfo hostResult = endQuizResult.quizEndEvent().payload().players().stream()
                    .filter(info -> info.userId().equals(hostUserId))
                    .findFirst()
                    .orElseThrow();

            if (submitErrorRef.get() == null) {
                assertThat(hostResult.quizResult()).isEqualTo(QuizResult.CORRECT);
            }
        }

        @Test
        void 라운드_종료_시점과_제출_요청이_경계에서_겹쳐도_종료_이후_제출은_채점에_반영되지_않는다() throws InterruptedException {
            // given
            long hostUserId = loginGuest("hostSession").userId();
            long guestUserId = loginGuest("guestSession").userId();

            String roomId = createActiveRoom("테스트 방", 2, hostUserId).roomId();
            joinActiveRoom(roomId, guestUserId);
            roomService.readyPlayer(roomId, guestUserId);

            Long gameId = roomService.startGame(roomId, hostUserId).gameId();
            gameService.startQuiz(hostUserId, roomId, gameId);
            long quizId = gameRepository.findById(gameId).orElseThrow().getCurrentQuizId();

            var quiz = quizRepository.findById(quizId).orElseThrow();
            var mapping = quizChoiceNumberMappingRepository.findByGameIdAndQuizId(gameId, quizId).orElseThrow();
            int correctChoiceNumber = mapping.getNumberToChoiceId().entrySet().stream()
                    .filter(entry -> entry.getValue().equals(quiz.correctChoiceId()))
                    .findFirst()
                    .orElseThrow()
                    .getKey();

            gameService.submitChoice(guestUserId, gameId, quizId, correctChoiceNumber);
            AtomicReference<EndQuizOrGameEvent> endQuizResultRef = new AtomicReference<>();

            // when
            runConcurrently(
                    () -> endQuizResultRef.set(gameService.endQuiz(hostUserId, roomId, gameId, quizId)),
                    () -> {
                        Thread.sleep(20);
                        gameService.submitChoice(hostUserId, gameId, quizId, correctChoiceNumber);
                    }
            );

            // then
            QuizEndPlayerInfo hostResult = endQuizResultRef.get().quizEndEvent().payload().players().stream()
                    .filter(info -> info.userId().equals(hostUserId))
                    .findFirst()
                    .orElseThrow();
            assertThat(hostResult.quizResult()).isEqualTo(QuizResult.NO_SUBMISSION);
        }

        @Test
        void 게임_종료와_답_제출이_동시에_발생해도_종료된_gameId에_제출_데이터가_남지_않는다() throws InterruptedException {
            // given
            long hostUserId = loginGuest("hostSession").userId();
            long guestUserId = loginGuest("guestSession").userId();

            String roomId = createActiveRoom("테스트 방", 2, hostUserId).roomId();
            joinActiveRoom(roomId, guestUserId);
            roomService.readyPlayer(roomId, guestUserId);

            Long gameId = roomService.startGame(roomId, hostUserId).gameId();
            gameService.startQuiz(hostUserId, roomId, gameId);
            long quizId = gameRepository.findById(gameId).orElseThrow().getCurrentQuizId();

            var quiz = quizRepository.findById(quizId).orElseThrow();
            var mapping = quizChoiceNumberMappingRepository.findByGameIdAndQuizId(gameId, quizId).orElseThrow();
            int correctChoiceNumber = mapping.getNumberToChoiceId().entrySet().stream()
                    .filter(entry -> entry.getValue().equals(quiz.correctChoiceId()))
                    .findFirst()
                    .orElseThrow()
                    .getKey();

            gameService.submitChoice(guestUserId, gameId, quizId, correctChoiceNumber);
            gamePlayerRepository.getByGameId(gameId).stream()
                    .filter(gp -> gp.getUserId() == guestUserId)
                    .findFirst()
                    .orElseThrow()
                    .kill();

            // when
            List<Throwable> errors = runConcurrently(
                    () -> gameService.endGame(hostUserId, roomId, gameId),
                    () -> {
                        Thread.sleep(20);
                        gameService.submitChoice(hostUserId, gameId, quizId, correctChoiceNumber);
                    }
            );

            // then
            assertThat(errors.size()).isLessThanOrEqualTo(1);
            assertThat(selectedChoiceRepository.findByGameIdAndQuizId(gameId, quizId)).isEmpty();
            assertThat(quizChoiceNumberMappingRepository.findByGameIdAndQuizId(gameId, quizId)).isEmpty();
            assertThat(gameRepository.findById(gameId)).isEmpty();
        }
    }
}
