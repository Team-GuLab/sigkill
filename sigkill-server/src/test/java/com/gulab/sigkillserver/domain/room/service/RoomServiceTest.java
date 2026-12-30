package com.gulab.sigkillserver.domain.room.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.game.constant.GameConstants;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameResponseType;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameStartEvent;
import com.gulab.sigkillserver.domain.game.repository.GameRepository;
import com.gulab.sigkillserver.domain.game.repository.GamePlayerRepository;
import com.gulab.sigkillserver.domain.game.repository.QuizRepository;
import com.gulab.sigkillserver.domain.game.service.GameEventBuilder;
import com.gulab.sigkillserver.domain.game.service.GameService;
import com.gulab.sigkillserver.domain.lock.RoomLockManager;
import com.gulab.sigkillserver.domain.room.dto.rest.response.LeaveRoomResult;
import com.gulab.sigkillserver.domain.room.dto.rest.response.RoomListResponse;
import com.gulab.sigkillserver.domain.room.dto.rest.response.RoomResponse;
import com.gulab.sigkillserver.domain.room.dto.shared.PlayerRole;
import com.gulab.sigkillserver.domain.room.dto.shared.RoomInfoResponse;
import com.gulab.sigkillserver.domain.room.dto.stomp.event.RoomResponseType;
import com.gulab.sigkillserver.domain.room.dto.stomp.event.RoomSnapshotEvent;
import com.gulab.sigkillserver.domain.room.exception.PlayerErrorCode;
import com.gulab.sigkillserver.domain.room.exception.RoomErrorCode;
import com.gulab.sigkillserver.domain.room.model.JoinStatus;
import com.gulab.sigkillserver.domain.room.model.Player;
import com.gulab.sigkillserver.domain.room.model.ReadyStatus;
import com.gulab.sigkillserver.domain.room.model.Room;
import com.gulab.sigkillserver.domain.room.model.RoomStatus;
import com.gulab.sigkillserver.domain.room.repository.PlayerRepository;
import com.gulab.sigkillserver.domain.room.repository.RoomRepository;
import com.gulab.sigkillserver.domain.user.exception.UserErrorCode;
import com.gulab.sigkillserver.domain.user.model.User;
import com.gulab.sigkillserver.domain.user.model.UserRole;
import com.gulab.sigkillserver.domain.user.repository.UserRepository;
import java.util.List;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

class RoomServiceTest {

    // 테스트용 고정 데이터
    private static final String TEST_ROOM_ID = "1234";
    private static final String TEST_ROOM_TITLE = "테스트 방";
    private static final Integer TEST_CAPACITY = 10;
    private static final Long NON_EXISTENT_USER_ID = -1L;
    private UserRepository userRepository;
    private GameRepository gameRepository;
    private QuizRepository quizRepository;
    private PlayerRepository playerRepository;
    private RoomRepository roomRepository;
    private GamePlayerRepository gamePlayerRepository;
    private GameEventBuilder gameEventBuilder;
    private RoomLockManager roomLockManager;

    private RoomService roomService;
    private GameService gameService;

    @BeforeEach
    void setup() {
        userRepository = new UserRepository();
        gameRepository = new GameRepository();
        quizRepository = new QuizRepository(new ObjectMapper(),
                new ClassPathResource("quiz/quiz.json"));
        playerRepository = new PlayerRepository();
        roomRepository = new RoomRepository();
        gamePlayerRepository = new GamePlayerRepository();
        gameEventBuilder = new GameEventBuilder();
        roomLockManager = new RoomLockManager();

        gameService = new GameService(
                gameRepository,
                quizRepository,
                playerRepository,
                roomRepository,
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

    /**
     * User 생성 및 저장 헬퍼 메서드
     */
    private User createAndSaveUser(String sessionId, String nickname) {
        User user = User.create(sessionId, nickname, UserRole.GUEST);
        return userRepository.save(user);
    }

    private User createAndSaveBotUser(String nickname) {
        User user = User.create(null, nickname, UserRole.BOT);
        return userRepository.save(user);
    }

    private RoomInfoResponse createActiveRoom(String roomTitle, Integer capacity, Long userId) {
        RoomInfoResponse roomInfoResponse = roomService.createRoom(roomTitle, capacity, userId);
        roomService.confirmJoin(roomInfoResponse.roomId(), userId);
        return roomInfoResponse;
    }

    private RoomService.JoinRoomResult joinRoomResult(String roomId, Long userId) {
        return roomService.joinRoom(roomId, userId);
    }

    private RoomInfoResponse joinActiveRoom(String roomId, Long userId) {
        RoomInfoResponse roomInfoResponse = joinRoomResult(roomId, userId).roomInfoResponse();
        roomService.confirmJoin(roomId, userId);
        return roomInfoResponse;
    }

    private Player activePlayer(Long userId, String roomId, String nickname) {
        Player player = Player.create(userRepository.getOrThrow(userId), roomId);
        player.activate();
        return player;
    }

    /**
     * Room 생성 및 저장 + 호스트 Player 참가 헬퍼 메서드
     */
    private Room createAndSaveRoomWithHost(String roomId, String roomTitle, Integer capacity, User host) {
        Room room = Room.create(roomId, roomTitle, host.getUserId(), capacity);
        roomRepository.save(room);
        playerRepository.create(activePlayer(host.getUserId(), roomId, host.getNickname()));
        return room;
    }

    private void assertThrowsCustomExceptionWithCode(ThrowingCallable callable, String expectedCode) {
        assertThatThrownBy(callable)
                .isInstanceOf(CustomException.class)
                .satisfies(throwable ->
                        assertThat(((CustomException) throwable).getErrorCode().getCode()).isEqualTo(expectedCode));
    }

    @Nested
    class StartGameTests {
        @Test
        void 방장이_모든_게스트가_준비된_상태에서_게임을_시작할_수_있다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));
            roomService.readyPlayer(TEST_ROOM_ID, guest.getUserId());

            // when
            GameStartEvent result = roomService.startGame(TEST_ROOM_ID, host.getUserId());

            // then
            assertThat(result.type()).isEqualTo(GameResponseType.GAME_START);
            assertThat(result.roomId()).isEqualTo(TEST_ROOM_ID);
            assertThat(result.gameId()).isNotNull();
            assertThat(result.payload().quiz().currentQuizIndex()).isZero();
            assertThat(result.payload().quiz().totalQuizCount()).isPositive();
            assertThat(result.payload().players()).hasSize(2);
            assertThat(result.payload().players())
                    .extracting(actor -> actor.userId())
                    .containsExactlyInAnyOrder(host.getUserId(), guest.getUserId());
            assertThat(result.payload().players())
                    .extracting(actor -> actor.nickname())
                    .containsExactlyInAnyOrder(host.getNickname(), guest.getNickname());
            assertThat(room.isInGame()).isTrue();
            assertThat(gameRepository.findByRoomId(TEST_ROOM_ID))
                    .isPresent()
                    .get()
                    .extracting(game -> game.getGameId())
                    .isEqualTo(result.gameId());
        }

        @Test
        void 방장이_아닌_플레이어가_게임_시작을_요청하면_예외를_발생한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.startGame(TEST_ROOM_ID, guest.getUserId()),
                    RoomErrorCode.ONLY_HOST_CAN_START_GAME.name());
            assertThat(gameRepository.findByRoomId(TEST_ROOM_ID)).isEmpty();
        }

        @Test
        void 게임_시작_최소_인원_2명을_만족하지_못하면_예외를_발생한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host); // 호스트 1명만 존재

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.startGame(TEST_ROOM_ID, host.getUserId()),
                    RoomErrorCode.NOT_ENOUGH_PLAYERS_TO_START.name());
            assertThat(gameRepository.findByRoomId(TEST_ROOM_ID)).isEmpty();
        }

        @Test
        void 모든_게스트가_준비되지_않으면_게임_시작_요청시_예외를_발생한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest1 = createAndSaveUser("guest-session-1", "게스트유저1");
            User guest2 = createAndSaveUser("guest-session-2", "게스트유저2");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);
            playerRepository.create(activePlayer(guest1.getUserId(), TEST_ROOM_ID, guest1.getNickname()));
            playerRepository.create(activePlayer(guest2.getUserId(), TEST_ROOM_ID, guest2.getNickname()));
            roomService.readyPlayer(TEST_ROOM_ID, guest1.getUserId()); // guest2는 NOT_READY

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.startGame(TEST_ROOM_ID, host.getUserId()),
                    RoomErrorCode.PLAYERS_NOT_READY.name());
            assertThat(gameRepository.findByRoomId(TEST_ROOM_ID)).isEmpty();
        }

        @Test
        void 게임중인_방에서는_게임_시작_요청시_예외를_발생한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            Room room = createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);
            room.startGame();

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.startGame(TEST_ROOM_ID, host.getUserId()),
                    RoomErrorCode.ROOM_IN_GAME.name());
            assertThat(gameRepository.findByRoomId(TEST_ROOM_ID)).isEmpty();
        }

        @Test
        void roomId가_4자리_정수가_아니면_게임_시작_요청시_예외를_발생한다() {
            // given
            User host = createAndSaveUser("start-game-invalid-room-id-host-session", "호스트유저");

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.startGame("invalid", host.getUserId()),
                    RoomErrorCode.ROOM_NUMBER_ERROR.name());
            assertThat(gameRepository.findByRoomId(TEST_ROOM_ID)).isEmpty();
        }

        @Test
        void pending_호스트는_게임을_시작할_수_없다() {
            // given
            User host = createAndSaveUser("pending-host-session", "호스트유저");
            User guest = createAndSaveUser("active-guest-session", "게스트유저");
            String roomId = roomService.createRoom(TEST_ROOM_TITLE, TEST_CAPACITY, host.getUserId()).roomId();
            playerRepository.create(activePlayer(guest.getUserId(), roomId, guest.getNickname()));
            roomService.readyPlayer(roomId, guest.getUserId());

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.startGame(roomId, host.getUserId()),
                    PlayerErrorCode.PLAYER_NOT_ACTIVE.name());
            assertThat(gameRepository.findByRoomId(roomId)).isEmpty();
        }

        @Test
        void game_start_payload에는_active_플레이어만_포함된다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User activeGuest = createAndSaveUser("active-guest-session", "게스트유저");
            User pendingGuest = createAndSaveUser("pending-guest-session", "대기게스트");
            String roomId = createActiveRoom(TEST_ROOM_TITLE, TEST_CAPACITY, host.getUserId()).roomId();
            joinActiveRoom(roomId, activeGuest.getUserId());
            joinRoomResult(roomId, pendingGuest.getUserId());
            roomService.readyPlayer(roomId, activeGuest.getUserId());

            // when
            GameStartEvent result = roomService.startGame(roomId, host.getUserId());

            // then
            assertThat(result.payload().players())
                    .extracting(actor -> actor.userId())
                    .containsExactlyInAnyOrder(host.getUserId(), activeGuest.getUserId());
        }
    }

    @Nested
    class FetchRoomsTests {

        @Test
        void 방_목록을_정상적으로_조회한다() {
            // given
            User host1 = createAndSaveUser("session-1", "호스트1");
            User host2 = createAndSaveUser("session-2", "호스트2");
            createAndSaveRoomWithHost("1111", "방1", 6, host1);
            createAndSaveRoomWithHost("2222", "방2", 6, host2);

            int page = 0;
            int size = 10;

            // when
            RoomListResponse response = roomService.fetchRooms(page, size);

            // then
            assertThat(response).isNotNull();
            assertThat(response.rooms()).hasSize(2);
            assertThat(response.totalPages()).isEqualTo(1);
            assertThat(response.totalElements()).isEqualTo(2);
            assertThat(response.hasNext()).isFalse();
            assertThat(response.page()).isEqualTo(page);
            assertThat(response.size()).isEqualTo(size);

            RoomResponse roomResponse = response.rooms().getFirst();
            assertThat(roomResponse.roomId()).isIn("1111", "2222");
            assertThat(roomResponse.roomTitle()).isIn("방1", "방2");
            assertThat(roomResponse.canJoin()).isTrue();
            assertThat(roomResponse.capacity()).isEqualTo(6);
            assertThat(roomResponse.status()).isEqualTo("WAITING");
            assertThat(roomResponse.playerCount()).isOne();
        }

        @Test
        void 방이_없을_때_빈_리스트를_반환한다() {
            // given
            int page = 0;
            int size = 10;

            // when
            RoomListResponse response = roomService.fetchRooms(page, size);

            // then
            assertThat(response).isNotNull();
            assertThat(response.rooms()).isEmpty();
            assertThat(response.totalPages()).isZero();
            assertThat(response.totalElements()).isZero();
            assertThat(response.hasNext()).isFalse();
            assertThat(response.page()).isEqualTo(page);
            assertThat(response.size()).isEqualTo(size);
        }

        @Test
        void 페이징이_정상적으로_작동한다() {
            // given
            for (int i = 0; i < 25; i++) {
                User host = createAndSaveUser("session-" + i, "호스트" + i);
                createAndSaveRoomWithHost(String.format("%04d", 1000 + i), "방" + i, 6, host);
            }
            int page = 0;
            int size = 10;

            // when
            RoomListResponse response = roomService.fetchRooms(page, size);

            // then
            assertThat(response).isNotNull();
            assertThat(response.rooms()).hasSize(10);
            assertThat(response.totalPages()).isEqualTo(3);
            assertThat(response.totalElements()).isEqualTo(25);
            assertThat(response.hasNext()).isTrue();

            Set<String> roomIds = new HashSet<>();
            response.rooms().forEach(room -> roomIds.add(room.roomId()));

            page = 1;
            response = roomService.fetchRooms(page, size);
            response.rooms().forEach(room -> roomIds.add(room.roomId()));

            page = 2;
            response = roomService.fetchRooms(page, size);
            assertThat(response.hasNext()).isFalse();
            response.rooms().forEach(room -> roomIds.add(room.roomId()));
            assertThat(roomIds).hasSize(25);
        }

        @Test
        void 입장_가능한_방이_먼저_정렬되고_최신순으로_조회된다() {
            // given
            User host1 = createAndSaveUser("session-1", "호스트1");
            User host2 = createAndSaveUser("session-2", "호스트2");
            User host3 = createAndSaveUser("session-3", "호스트3");
            User host4 = createAndSaveUser("session-4", "호스트4");

            createAndSaveRoomWithHost("1111", "방1", 6, host1); // 입장 가능

            Room room2 = createAndSaveRoomWithHost("2222", "방2", 6, host2); // 입장 불가 (풀)
            // 호스트 포함 총 6명으로 방을 가득 채움
            for (int i = 0; i < 5; i++) {
                User player = createAndSaveUser("player-2-" + i, "플레이어" + i);
                playerRepository.create(activePlayer(player.getUserId(), room2.getRoomId(), player.getNickname()));
            }

            createAndSaveRoomWithHost("3333", "방3", 6, host3); // 입장 가능

            Room room4 = createAndSaveRoomWithHost("4444", "방4", 6, host4); // 입장 불가 (게임 중)
            room4.startGame();

            int page = 0;
            int size = 10;

            // when
            RoomListResponse response = roomService.fetchRooms(page, size);

            // then
            assertThat(response).isNotNull();
            assertThat(response.rooms()).hasSize(4);
            assertThat(response.rooms().get(0).roomId()).isEqualTo("3333"); // 입장 가능한 방 중에 최신 방이 먼저 옴
            assertThat(response.rooms().get(1).roomId()).isEqualTo("1111");
            assertThat(response.rooms().get(2).roomId()).isEqualTo("4444"); // 그 다음 입장 불가 방
            assertThat(response.rooms().get(3).roomId()).isEqualTo("2222");
        }

        @Test
        void closing_상태_방은_목록에서_canJoin이_false다() {
            // given
            User host = createAndSaveUser("closing-room-host-session", "호스트");
            Room room = createAndSaveRoomWithHost("5555", "닫히는 방", 6, host);
            User bot = User.create(null, "봇", UserRole.BOT).withUserId(999L);
            room.updateClosing(List.of(Player.create(bot, room.getRoomId())));

            // when
            RoomListResponse response = roomService.fetchRooms(0, 10);

            // then
            assertThat(response.rooms()).hasSize(1);
            assertThat(response.rooms().getFirst().roomId()).isEqualTo("5555");
            assertThat(response.rooms().getFirst().canJoin()).isFalse();
        }

        @Test
        void 정렬된_결과를_기준으로_페이지를_자른다() {
            // given
            User host1 = createAndSaveUser("page-sort-session-1", "호스트1");
            User host2 = createAndSaveUser("page-sort-session-2", "호스트2");
            User host3 = createAndSaveUser("page-sort-session-3", "호스트3");
            User host4 = createAndSaveUser("page-sort-session-4", "호스트4");

            createAndSaveRoomWithHost("1111", "방1", 6, host1); // 입장 가능

            Room fullRoom = createAndSaveRoomWithHost("2222", "방2", 2, host2); // 입장 불가 (풀)
            User fullRoomGuest = createAndSaveUser("page-sort-full-guest", "가득찬방게스트");
            playerRepository.create(activePlayer(fullRoomGuest.getUserId(), fullRoom.getRoomId(), fullRoomGuest.getNickname()));

            createAndSaveRoomWithHost("3333", "방3", 6, host3); // 입장 가능

            Room inGameRoom = createAndSaveRoomWithHost("4444", "방4", 6, host4); // 입장 불가 (게임 중)
            inGameRoom.startGame();

            // when
            RoomListResponse firstPage = roomService.fetchRooms(0, 2);
            RoomListResponse secondPage = roomService.fetchRooms(1, 2);

            // then
            assertThat(firstPage.rooms())
                    .extracting(RoomResponse::roomId)
                    .containsExactly("3333", "1111");
            assertThat(secondPage.rooms())
                    .extracting(RoomResponse::roomId)
                    .containsExactly("4444", "2222");
        }

        @Test
        void 페이징_변수가_유효하지_않을_경우_예외를_발생한다() {
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.fetchRooms(-1, 10),
                    RoomErrorCode.ROOM_PAGING_PARAMETER_INVALID.name());
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.fetchRooms(0, 0),
                    RoomErrorCode.ROOM_PAGING_PARAMETER_INVALID.name());
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.fetchRooms(0, -1),
                    RoomErrorCode.ROOM_PAGING_PARAMETER_INVALID.name());
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.fetchRooms(0, 101),
                    RoomErrorCode.ROOM_PAGING_PARAMETER_INVALID.name());
        }

        @Test
        void 페이징_경계값은_정상적으로_조회된다() {
            assertThatCode(() -> roomService.fetchRooms(0, 1))
                    .doesNotThrowAnyException();
            assertThatCode(() -> roomService.fetchRooms(0, 100))
                    .doesNotThrowAnyException();
        }

        @Test
        void 페이지_범위를_초과하면_빈_리스트를_반환한다() {
            // given
            for (int i = 0; i < 3; i++) {
                User host = createAndSaveUser("overflow-session-" + i, "호스트" + i);
                createAndSaveRoomWithHost(String.format("%04d", 1000 + i), "방" + i, 6, host);
            }

            // when
            RoomListResponse response = roomService.fetchRooms(2, 2);

            // then
            assertThat(response.rooms()).isEmpty();
            assertThat(response.page()).isEqualTo(2);
            assertThat(response.size()).isEqualTo(2);
            assertThat(response.totalElements()).isEqualTo(3);
            assertThat(response.totalPages()).isEqualTo(2);
            assertThat(response.hasNext()).isFalse();
        }
    }

    @Nested
    class CreateRoomTests {

        @Test
        void 방을_정상적으로_생성한다() {
            // given
            User host = createAndSaveUser("test-session", "호스트");

            // when
            var response = roomService.createRoom("방1", 6, host.getUserId());

            // then
            assertThat(roomRepository.findAll()).hasSize(1);
            Room room = roomRepository.findAll().getFirst();
            assertThat(room.getRoomId()).matches("\\d{4}");
            assertThat(room.getRoomTitle()).isEqualTo("방1");
            assertThat(room.getCapacity()).isEqualTo(6);
            assertThat(room.getHostId()).isEqualTo(host.getUserId());
            assertThat(room.getStatus()).isEqualTo(RoomStatus.WAITING);

            // 호스트가 Player로 자동 참가되었는지 확인
            assertThat(playerRepository.countByRoomId(room.getRoomId())).isEqualTo(1);
            assertThat(playerRepository.getInRoomOrThrow(host.getUserId(), room.getRoomId())).isNotNull();

            // 응답 DTO 확인
            assertThat(response.roomId()).isEqualTo(room.getRoomId());
            assertThat(response.roomTitle()).isEqualTo("방1");
            assertThat(response.hostId()).isEqualTo(host.getUserId());
            assertThat(response.capacity()).isEqualTo(6);
            assertThat(response.status()).isEqualTo(RoomStatus.WAITING);
        }

        @Test
        void 수용_인원수가_null이면_기본값으로_방을_생성한다() {
            // given
            User host = createAndSaveUser("test-session-default-capacity", "호스트");

            // when
            var response = roomService.createRoom("기본 정원 방", null, host.getUserId());

            // then
            Room room = roomRepository.findAll().getFirst();
            assertThat(room.getCapacity()).isEqualTo(6);
            assertThat(response.capacity()).isEqualTo(6);
        }

        @Test
        void 제목_앞뒤_공백은_제거되어_저장된다() {
            // given
            User host = createAndSaveUser("test-session-title-trim", "호스트");

            // when
            var response = roomService.createRoom("   공백 포함 제목   ", TEST_CAPACITY, host.getUserId());

            // then
            Room room = roomRepository.findAll().getFirst();
            assertThat(room.getRoomTitle()).isEqualTo("공백 포함 제목");
            assertThat(response.roomTitle()).isEqualTo("공백 포함 제목");
        }

        @Test
        void 존재하지_않는_유저로_방을_생성할_경우_예외를_발생한다() {
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.createRoom(TEST_ROOM_TITLE, TEST_CAPACITY, NON_EXISTENT_USER_ID),
                    UserErrorCode.USER_NOT_FOUND.name());
            assertThat(roomRepository.findAll()).isEmpty();
            assertThat(playerRepository.findAll()).isEmpty();
        }

        @Test
        void 이미_방에_참가중인_유저로_방을_생성할_경우_예외를_발생한다() {
            // given
            User host = createAndSaveUser("test-session-already-in-room", "호스트");
            createAndSaveRoomWithHost("9999", "기존 방", TEST_CAPACITY, host);

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.createRoom(TEST_ROOM_TITLE, TEST_CAPACITY, host.getUserId()),
                    RoomErrorCode.USER_ALREADY_IN_ROOM.name());

            // 기존 데이터 유지
            assertThat(roomRepository.findAll()).hasSize(1);
            assertThat(playerRepository.findAll()).hasSize(1);
            assertThat(playerRepository.getInRoomOrThrow(host.getUserId(), "9999")).isNotNull();
        }

        @Test
        void 제목_경계값을_검증한다() {
            User host = createAndSaveUser("test-session", "호스트");
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.createRoom("   ", TEST_CAPACITY, host.getUserId()),
                    RoomErrorCode.ROOM_TITLE_INVALID.name());

            String maxLengthTitle = "A".repeat(20);
            User boundaryHost = createAndSaveUser("test-session-boundary", "호스트2");
            assertThatCode(() -> roomService.createRoom(maxLengthTitle, TEST_CAPACITY, boundaryHost.getUserId()))
                    .doesNotThrowAnyException();

            String overMaxLengthTitle = "A".repeat(21);
            User overLimitHost = createAndSaveUser("test-session-over-limit", "호스트3");
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.createRoom(overMaxLengthTitle, TEST_CAPACITY, overLimitHost.getUserId()),
                    RoomErrorCode.ROOM_TITLE_INVALID.name());

            String overMaxLengthTitleWithPadding = "   " + "A".repeat(21) + "   ";
            User paddedOverLimitHost = createAndSaveUser("test-session-padded-over-limit", "호스트4");
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.createRoom(overMaxLengthTitleWithPadding, TEST_CAPACITY,
                            paddedOverLimitHost.getUserId()),
                    RoomErrorCode.ROOM_TITLE_INVALID.name());
        }

        @Test
        void 수용_인원수_경계값을_검증한다() {
            User host = createAndSaveUser("test-session", "호스트");
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.createRoom(TEST_ROOM_TITLE, 1, host.getUserId()),
                    RoomErrorCode.ROOM_CAPACITY_INVALID.name());

            User minCapacityHost = createAndSaveUser("test-session-min-capacity", "호스트2");
            assertThatCode(() -> roomService.createRoom(TEST_ROOM_TITLE, 2, minCapacityHost.getUserId()))
                    .doesNotThrowAnyException();

            User maxCapacityHost = createAndSaveUser("test-session-max-capacity", "호스트3");
            assertThatCode(() -> roomService.createRoom(TEST_ROOM_TITLE, 10, maxCapacityHost.getUserId()))
                    .doesNotThrowAnyException();

            User overCapacityHost = createAndSaveUser("test-session-over-capacity", "호스트4");
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.createRoom(TEST_ROOM_TITLE, 11, overCapacityHost.getUserId()),
                    RoomErrorCode.ROOM_CAPACITY_INVALID.name());
        }

        @Test
        void 유효하지_않은_요청이면_방과_플레이어가_생성되지_않는다() {
            // given
            User host = createAndSaveUser("test-session-invalid-request", "호스트");

            // when
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.createRoom("   ", TEST_CAPACITY, host.getUserId()),
                    RoomErrorCode.ROOM_TITLE_INVALID.name());
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.createRoom(TEST_ROOM_TITLE, 11, host.getUserId()),
                    RoomErrorCode.ROOM_CAPACITY_INVALID.name());

            // then
            assertThat(roomRepository.findAll()).isEmpty();
            assertThat(playerRepository.findAll()).isEmpty();
        }

        @Test
        void 방번호_중복_예외가_발생하면_재시도하여_방_생성에_성공한다() {
            // given
            User host = createAndSaveUser("test-session-retry-on-duplicate", "호스트");
            RoomRepository retryingRoomRepository = mock(RoomRepository.class);
            AtomicBoolean firstCall = new AtomicBoolean(true);
            when(retryingRoomRepository.save(any(Room.class))).thenAnswer(invocation -> {
                Room room = invocation.getArgument(0);
                if (firstCall.getAndSet(false)) {
                    throw new CustomException(RoomErrorCode.ROOM_ID_ALREADY_EXISTS);
                }
                return roomRepository.save(room);
            });
            RoomService retryingRoomService = new RoomService(
                    retryingRoomRepository,
                    userRepository,
                    playerRepository,
                    roomLockManager,
                    gameService
            );

            // when
            var response = retryingRoomService.createRoom("재시도 방", TEST_CAPACITY, host.getUserId());

            // then
            assertThat(response.roomId()).matches("\\d{4}");
            assertThat(response.roomTitle()).isEqualTo("재시도 방");
            assertThat(playerRepository.getInRoomOrThrow(host.getUserId(), response.roomId())).isNotNull();
        }
    }

    @Nested
    class JoinRoomTests {
        @Test
        void 플레이어가_방에_정상적으로_참가한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);

            // when
            RoomService.JoinRoomResult result = joinRoomResult(TEST_ROOM_ID, guest.getUserId());

            // then
            assertThat(result).isNotNull();
            assertThat(result.isNew()).isTrue();
            assertThat(result.roomInfoResponse().roomId()).isEqualTo(TEST_ROOM_ID);
            assertThat(result.roomInfoResponse().roomTitle()).isEqualTo(TEST_ROOM_TITLE);
            assertThat(result.roomInfoResponse().hostId()).isEqualTo(host.getUserId());
            Player player = playerRepository.findById(guest.getUserId()).orElseThrow();
            assertThat(player.getRoomId()).isEqualTo(TEST_ROOM_ID);
            assertThat(player.getLook()).isEqualTo(guest.getLook());
        }

        @Test
        void 존재하지_않는_유저일_경우_예외를_발생한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);

            assertThrowsCustomExceptionWithCode(
                    () -> roomService.joinRoom(TEST_ROOM_ID, NON_EXISTENT_USER_ID),
                    UserErrorCode.USER_NOT_FOUND.name());
        }

        @Test
        void 존재하지_않는_방일_경우_예외를_발생한다() {
            // given
            User guest = createAndSaveUser("guest-session", "게스트유저");

            assertThrowsCustomExceptionWithCode(
                    () -> roomService.joinRoom(TEST_ROOM_ID, guest.getUserId()),
                    RoomErrorCode.ROOM_NOT_FOUND.name());
        }

        @Test
        void 방_아이디가_유효하지_않을경우_예외를_발생한다() {
            // given
            User guest = createAndSaveUser("guest-session-invalid-room-id", "게스트유저");

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.joinRoom("12AB", guest.getUserId()),
                    RoomErrorCode.ROOM_NUMBER_ERROR.name());
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.joinRoom("999", guest.getUserId()),
                    RoomErrorCode.ROOM_NUMBER_ERROR.name());
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.joinRoom("10000", guest.getUserId()),
                    RoomErrorCode.ROOM_NUMBER_ERROR.name());
        }

        @Test
        void 이미_현재_방에_참가한_pending_플레이어일_경우_성공을_재응답한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);
            joinRoomResult(TEST_ROOM_ID, guest.getUserId());

            // when
            RoomService.JoinRoomResult result = joinRoomResult(TEST_ROOM_ID, guest.getUserId());

            // then
            assertThat(result.isNew()).isFalse();
            assertThat(result.roomInfoResponse().roomId()).isEqualTo(TEST_ROOM_ID);
            assertThat(playerRepository.countByRoomId(TEST_ROOM_ID)).isEqualTo(2);
        }

        @Test
        void 이미_현재_방에_참가한_active_플레이어일_경우_성공을_재응답한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);
            joinActiveRoom(TEST_ROOM_ID, guest.getUserId());

            // when
            RoomService.JoinRoomResult result = joinRoomResult(TEST_ROOM_ID, guest.getUserId());

            // then
            assertThat(result.isNew()).isFalse();
            assertThat(result.roomInfoResponse().roomId()).isEqualTo(TEST_ROOM_ID);
            assertThat(playerRepository.countByRoomId(TEST_ROOM_ID)).isEqualTo(2);
        }

        @Test
        void 다른_방에_참가한_유저일_경우_예외를_발생한다() {
            // given
            User host1 = createAndSaveUser("host-session-1", "호스트1");
            User host2 = createAndSaveUser("host-session-2", "호스트2");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host1);
            createAndSaveRoomWithHost("9999", "다른 방", TEST_CAPACITY, host2);
            joinRoomResult(TEST_ROOM_ID, guest.getUserId());

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.joinRoom("9999", guest.getUserId()),
                    RoomErrorCode.USER_ALREADY_IN_ROOM.name());
        }

        @Test
        void 방이_가득_찬_경우_예외를_발생한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);

            // 호스트 포함 방을 가득 채움
            for (int i = 1; i < TEST_CAPACITY; i++) {
                User player = createAndSaveUser("player-" + i, "플레이어" + i);
                playerRepository.create(activePlayer(player.getUserId(), room.getRoomId(), player.getNickname()));
            }

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.joinRoom(TEST_ROOM_ID, guest.getUserId()),
                    RoomErrorCode.ROOM_FULL.name());
        }

        @Test
        void 같은_방_replay는_방이_가득_차도_성공한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, 2, host);
            joinActiveRoom(TEST_ROOM_ID, guest.getUserId());

            // when
            RoomService.JoinRoomResult result = joinRoomResult(room.getRoomId(), guest.getUserId());

            // then
            assertThat(result.isNew()).isFalse();
            assertThat(result.roomInfoResponse().roomId()).isEqualTo(room.getRoomId());
            assertThat(playerRepository.countByRoomId(room.getRoomId())).isEqualTo(2);
        }

        @Test
        void 게임_중인_방일_경우_예외를_발생한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);
            room.startGame();

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.joinRoom(TEST_ROOM_ID, guest.getUserId()),
                    RoomErrorCode.ROOM_IN_GAME.name());
        }

        @Test
        void 같은_방_replay는_이미_게임중이어도_성공한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);
            joinActiveRoom(TEST_ROOM_ID, guest.getUserId());
            room.startGame();

            // when
            RoomService.JoinRoomResult result = joinRoomResult(TEST_ROOM_ID, guest.getUserId());

            // then
            assertThat(result.isNew()).isFalse();
            assertThat(result.roomInfoResponse().status()).isEqualTo(RoomStatus.INGAME);
            assertThat(playerRepository.countByRoomId(room.getRoomId())).isEqualTo(2);
        }
    }

    @Nested
    class SnapshotTests {
        @Test
        void snapshot은_방과_플레이어_스냅샷을_반환한다() {
            // given
            User host = createAndSaveUser("snapshot-host-session", "호스트유저");
            User guest = createAndSaveUser("snapshot-guest-session", "게스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);
            joinActiveRoom(TEST_ROOM_ID, guest.getUserId());

            // when
            RoomSnapshotEvent result = roomService.snapshot(TEST_ROOM_ID, guest.getUserId());

            // then
            assertThat(result.type()).isEqualTo(RoomResponseType.ROOM_SNAPSHOT);
            assertThat(result.room().roomId()).isEqualTo(TEST_ROOM_ID);
            assertThat(result.players()).hasSize(2);
            assertThat(result.players())
                    .extracting("userId")
                    .containsExactlyInAnyOrder(host.getUserId(), guest.getUserId());
        }

        @Test
        void snapshot은_요청자가_방에_없으면_예외를_발생한다() {
            // given
            User host = createAndSaveUser("snapshot-host-session-2", "호스트유저");
            User outsider = createAndSaveUser("snapshot-outsider-session", "외부유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.snapshot(TEST_ROOM_ID, outsider.getUserId()),
                    PlayerErrorCode.PLAYER_NOT_IN_ANY_ROOM.name());
        }
    }

    @Nested
    class LeaveRoomTests {
        @Test
        void 방장은_자신이나_게임중인_플레이어를_내보낼_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);
            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.kickPlayer(TEST_ROOM_ID, host.getUserId(), host.getUserId()),
                    RoomErrorCode.HOST_CANNOT_KICK_SELF.name());
            room.startGame();
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.kickPlayer(TEST_ROOM_ID, host.getUserId(), guest.getUserId()),
                    RoomErrorCode.ROOM_IN_GAME.name());
            assertThat(playerRepository.countByRoomId(TEST_ROOM_ID)).isEqualTo(2);
            assertThat(room.hasKicked(guest.getUserId())).isFalse();
        }

        @Test
        void 플레이어가_방에서_정상적으로_퇴장한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));

            // when
            var result = roomService.leaveRoom(TEST_ROOM_ID, guest.getUserId());

            // then
            assertThat(result).isNotNull();
            assertThat(result.playerLeftEvent().type()).isEqualTo(RoomResponseType.PLAYER_LEFT);
            assertThat(result.playerLeftEvent().player().userId()).isEqualTo(guest.getUserId());
            assertThat(result.playerLeftEvent().player().role()).isEqualTo(PlayerRole.GUEST);
            assertThat(result.hostChangedEvent()).isNull();
        }

        @Test
        void 게임중인_방에서는_퇴장할_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));
            room.startGame();

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.leaveRoom(TEST_ROOM_ID, guest.getUserId()),
                    RoomErrorCode.CANNOT_LEAVE_DURING_GAME.name());
            assertThat(roomRepository.findById(TEST_ROOM_ID)).isPresent();
            assertThat(roomRepository.findById(TEST_ROOM_ID).orElseThrow().isInGame()).isTrue();
            assertThat(playerRepository.countByRoomId(TEST_ROOM_ID)).isEqualTo(2);
        }

        @Test
        void 게임중이라도_연결을_끊고_떠난_방장은_방에서_빠지고_방장이_바뀐다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));
            room.startGame();

            // when
            roomService.abandonRoom(TEST_ROOM_ID, host.getUserId());

            // then
            assertThat(playerRepository.findById(host.getUserId())).isEmpty();
            assertThat(room.getHostId()).isEqualTo(guest.getUserId());
            assertThat(room.isInGame()).isTrue();
        }

        @Test
        void 게임중에_모두_떠나면_하던_게임도_지워져_같은_번호로_다시_시작할_수_있다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            startGameWith(host, guest);
            Long abandonedGameId = gameRepository.findByRoomId(TEST_ROOM_ID).orElseThrow().getGameId();

            // when
            roomService.abandonRoom(TEST_ROOM_ID, host.getUserId());
            roomService.abandonRoom(TEST_ROOM_ID, guest.getUserId());

            // then
            assertThat(roomRepository.findById(TEST_ROOM_ID)).isEmpty();
            assertThat(gameRepository.findById(abandonedGameId)).isEmpty();
            assertThat(gamePlayerRepository.getByGameId(abandonedGameId)).isEmpty();
            startGameWith(host, guest);
            assertThat(gameRepository.findByRoomId(TEST_ROOM_ID)).isPresent();
        }

        private void startGameWith(User host, User guest) {
            Room room = roomRepository.save(
                    Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY));
            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));
            gameService.startGame(room);
        }

        @Test
        void 들어갈_수_있는지는_이미_그_방에_있는_사람을_빼고_확인한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            User other = createAndSaveUser("other-session", "다른유저");
            startGameWith(host, guest);

            // when & then
            roomService.validateRoomJoinable(TEST_ROOM_ID, guest.getUserId());
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.validateRoomJoinable(TEST_ROOM_ID, other.getUserId()),
                    RoomErrorCode.ROOM_IN_GAME.name());
        }

        @Test
        void 플레이어_정보가_없으면_퇴장할_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);

            assertThrowsCustomExceptionWithCode(
                    () -> roomService.leaveRoom(TEST_ROOM_ID, NON_EXISTENT_USER_ID),
                    PlayerErrorCode.PLAYER_NOT_IN_ANY_ROOM.name());
        }

        @Test
        void 존재하지_않는_방일_경우_예외를_발생한다() {
            // given
            User guest = createAndSaveUser("guest-session", "게스트유저");

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.leaveRoom(TEST_ROOM_ID, guest.getUserId()),
                    RoomErrorCode.ROOM_NOT_FOUND.name());
        }

        @Test
        void roomId가_4자리_정수가_아니면_퇴장할_수_없다() {
            // given
            User guest = createAndSaveUser("leave-invalid-room-id-guest-session", "게스트유저");

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.leaveRoom("invalid", guest.getUserId()),
                    RoomErrorCode.ROOM_NUMBER_ERROR.name());
        }

        @Test
        void 유저는_존재하지만_어떤_방에도_참가하지_않으면_퇴장할_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest1 = createAndSaveUser("guest-session-1", "게스트유저1");
            User guest2 = createAndSaveUser("guest-session-2", "게스트유저2");

            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);
            playerRepository.create(activePlayer(guest1.getUserId(), TEST_ROOM_ID, guest1.getNickname()));

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.leaveRoom(TEST_ROOM_ID, guest2.getUserId()),
                    PlayerErrorCode.PLAYER_NOT_IN_ANY_ROOM.name());
        }

        @Test
        void 다른_방에_참가한_플레이어가_퇴장요청하면_예외를_발생한다() {
            // given
            User host1 = createAndSaveUser("host-session-1", "호스트1");
            User host2 = createAndSaveUser("host-session-2", "호스트2");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host1);
            createAndSaveRoomWithHost("9999", "다른 방", TEST_CAPACITY, host2);
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.leaveRoom("9999", guest.getUserId()),
                    PlayerErrorCode.PLAYER_NOT_IN_ROOM.name());
        }

        @Test
        void 호스트가_퇴장할_경우_HostChangedEvent를_반환하고_다음_플레이어가_호스트가_된다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest1 = createAndSaveUser("guest-session-1", "게스트유저1");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(guest1.getUserId(), TEST_ROOM_ID, guest1.getNickname()));

            // when
            var result = roomService.leaveRoom(TEST_ROOM_ID, host.getUserId());

            // then
            assertThat(result.playerLeftEvent().type()).isEqualTo(RoomResponseType.PLAYER_LEFT);
            assertThat(result.playerLeftEvent().player().userId()).isEqualTo(host.getUserId());
            assertThat(result.playerLeftEvent().player().role()).isEqualTo(PlayerRole.HOST);
            assertThat(result.hostChangedEvent()).isNotNull();
            assertThat(result.hostChangedEvent().type()).isEqualTo(RoomResponseType.HOST_CHANGED);
            assertThat(result.hostChangedEvent().oldHost().userId()).isEqualTo(host.getUserId());
            assertThat(result.hostChangedEvent().oldHost().role()).isEqualTo(PlayerRole.GUEST);
            assertThat(result.hostChangedEvent().newHost().userId()).isEqualTo(guest1.getUserId());
            assertThat(result.hostChangedEvent().newHost().role()).isEqualTo(PlayerRole.HOST);
            assertThat(result.hostChangedEvent().reason()).isEqualTo("HOST_LEFT");

            Room updatedRoom = roomRepository.findById(TEST_ROOM_ID).orElseThrow();
            assertThat(updatedRoom.getHostId()).isEqualTo(guest1.getUserId());
        }

        @Test
        void 준비완료_상태의_게스트가_방장이_되면_준비상태가_NOT_READY로_초기화된다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));
            roomService.readyPlayer(TEST_ROOM_ID, guest.getUserId());

            Player readyGuest = playerRepository.findById(guest.getUserId()).orElseThrow();
            assertThat(readyGuest.getReadyStatus()).isEqualTo(ReadyStatus.READY);

            // when
            var result = roomService.leaveRoom(TEST_ROOM_ID, host.getUserId());

            // then
            Player newHost = playerRepository.findById(guest.getUserId()).orElseThrow();
            assertThat(newHost.getReadyStatus()).isEqualTo(ReadyStatus.NOT_READY);
            assertThat(result.hostChangedEvent()).isNotNull();
            assertThat(result.hostChangedEvent().newHost().status()).isEqualTo(ReadyStatus.NOT_READY);
        }

        @Test
        void 호스트_퇴장시_봇보다_사람_플레이어를_우선해서_새_방장으로_선출한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User bot = createAndSaveBotUser("[봇] 테스트봇");
            User humanGuest = createAndSaveUser("guest-session", "게스트유저");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(bot.getUserId(), TEST_ROOM_ID, bot.getNickname()));
            playerRepository.create(activePlayer(humanGuest.getUserId(), TEST_ROOM_ID, humanGuest.getNickname()));

            // when
            LeaveRoomResult result = roomService.leaveRoom(TEST_ROOM_ID, host.getUserId());

            // then
            assertThat(result.hostChangedEvent()).isNotNull();
            assertThat(result.hostChangedEvent().newHost().userId()).isEqualTo(humanGuest.getUserId());
            assertThat(roomRepository.findById(TEST_ROOM_ID)).isPresent();
            assertThat(roomRepository.findById(TEST_ROOM_ID).orElseThrow().getHostId()).isEqualTo(humanGuest.getUserId());
        }

        @Test
        void 마지막_사람이_퇴장해_봇만_남은_waiting_방은_closing_상태가_되어_새_입장을_막는다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User bot = createAndSaveBotUser("[봇] 테스트봇");
            User lateGuest = createAndSaveUser("late-guest-session", "늦은손님");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(bot.getUserId(), TEST_ROOM_ID, bot.getNickname()));

            // when
            roomService.leaveRoom(TEST_ROOM_ID, host.getUserId());

            // then
            assertThat(roomRepository.findById(TEST_ROOM_ID)).isPresent();
            assertThat(roomRepository.findById(TEST_ROOM_ID).orElseThrow().isClosing()).isTrue();
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.joinRoom(TEST_ROOM_ID, lateGuest.getUserId()),
                    RoomErrorCode.ROOM_CLOSING.name()
            );
        }

        @Test
        void 마지막_플레이어가_퇴장할_경우_방이_삭제된다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));

            // when
            var result = roomService.leaveRoom(TEST_ROOM_ID, host.getUserId());

            // then
            assertThat(result.playerLeftEvent().type()).isEqualTo(RoomResponseType.PLAYER_LEFT);
            assertThat(result.playerLeftEvent().player().userId()).isEqualTo(host.getUserId());
            assertThat(result.playerLeftEvent().player().role()).isEqualTo(PlayerRole.HOST);
            assertThat(result.hostChangedEvent()).isNull();
            assertThat(roomRepository.findById(TEST_ROOM_ID)).isEmpty();
            assertThat(playerRepository.countByRoomId(TEST_ROOM_ID)).isZero();
        }
    }

    @Nested
    class MovePlayerTests {
        @Test
        void 입장하면_임의의_칸에_서고_대기방에서_옮길_수_있다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);
            joinActiveRoom(TEST_ROOM_ID, guest.getUserId());
            Player player = playerRepository.findById(guest.getUserId()).orElseThrow();
            assertThat(player.getChoiceNumber()).isBetween(1, GameConstants.CHOICE_COUNT);

            // when
            var result = roomService.movePlayer(TEST_ROOM_ID, guest.getUserId(), 4);

            // then
            assertThat(result.player().choiceNumber()).isEqualTo(4);
            assertThat(player.getChoiceNumber()).isEqualTo(4);
        }

        @Test
        void 게임_중에는_대기방_이동을_할_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host).startGame();

            // when & then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.movePlayer(TEST_ROOM_ID, host.getUserId(), 1),
                    RoomErrorCode.ROOM_IN_GAME.name());
        }
    }

    @Nested
    class ReadyPlayerTests {
        @Test
        void 플레이어가_정상적으로_준비_완료_상태가_된다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));

            // when
            var result = roomService.readyPlayer(TEST_ROOM_ID, guest.getUserId());

            // then
            assertThat(result).isNotNull();
            assertThat(result.type()).isEqualTo(RoomResponseType.PLAYER_READY);
            assertThat(result.player().userId()).isEqualTo(guest.getUserId());
            assertThat(result.player().nickname()).isEqualTo("게스트유저");
            assertThat(result.player().role()).isEqualTo(PlayerRole.GUEST);
            assertThat(result.allReady()).isTrue(); // 호스트는 준비 상태가 아니여도 모든 게스트가 준비 상태이므로 true
        }

        @Test
        void 플레이어_정보가_없으면_준비_완료할_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);

            assertThrowsCustomExceptionWithCode(
                    () -> roomService.readyPlayer(TEST_ROOM_ID, NON_EXISTENT_USER_ID),
                    PlayerErrorCode.PLAYER_NOT_IN_ANY_ROOM.name());
        }

        @Test
        void 존재하지_않는_방일_경우_예외를_발생한다() {
            // given
            User guest = createAndSaveUser("guest-session", "게스트유저");

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.readyPlayer(TEST_ROOM_ID, guest.getUserId()),
                    RoomErrorCode.ROOM_NOT_FOUND.name());
        }

        @Test
        void roomId가_4자리_정수가_아니면_준비_완료할_수_없다() {
            // given
            User guest = createAndSaveUser("ready-invalid-room-id-guest-session", "게스트유저");

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.readyPlayer("invalid", guest.getUserId()),
                    RoomErrorCode.ROOM_NUMBER_ERROR.name());
        }

        @Test
        void 유저는_존재하지만_어떤_방에도_참가하지_않으면_준비_완료할_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            User otherPlayer = createAndSaveUser("other-session", "다른플레이어");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.readyPlayer(TEST_ROOM_ID, otherPlayer.getUserId()),
                    PlayerErrorCode.PLAYER_NOT_IN_ANY_ROOM.name());
        }

        @Test
        void 다른_방에_참가중인_플레이어가_준비_요청하면_예외를_발생한다() {
            // given
            User host1 = createAndSaveUser("ready-host-session-1", "호스트1");
            User host2 = createAndSaveUser("ready-host-session-2", "호스트2");
            User guest = createAndSaveUser("ready-guest-session", "게스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host1);
            createAndSaveRoomWithHost("9999", "다른 방", TEST_CAPACITY, host2);
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.readyPlayer("9999", guest.getUserId()),
                    PlayerErrorCode.PLAYER_NOT_IN_ROOM.name());
        }

        @Test
        void 호스트는_준비_완료_할_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.readyPlayer(TEST_ROOM_ID, host.getUserId()),
                    RoomErrorCode.HOST_CANNOT_READY.name());
        }

        @Test
        void 이미_준비_완료_상태일_경우에도_예외를_발생하지_않는다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));

            roomService.readyPlayer(TEST_ROOM_ID, guest.getUserId());

            // when then
            assertThatCode(() -> roomService.readyPlayer(TEST_ROOM_ID, guest.getUserId()))
                    .doesNotThrowAnyException();
        }

        @Test
        void 게임_중에는_준비_완료_할_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            room.startGame();
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.readyPlayer(TEST_ROOM_ID, guest.getUserId()),
                    RoomErrorCode.ROOM_IN_GAME.name());
        }

        @Test
        void pending_플레이어는_준비_완료할_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User pendingGuest = createAndSaveUser("pending-guest-session", "게스트유저");
            String roomId = createActiveRoom(TEST_ROOM_TITLE, TEST_CAPACITY, host.getUserId()).roomId();
            joinRoomResult(roomId, pendingGuest.getUserId());

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.readyPlayer(roomId, pendingGuest.getUserId()),
                    PlayerErrorCode.PLAYER_NOT_ACTIVE.name());
        }
    }

    @Nested
    class UnreadyPlayerTests {
        @Test
        void 플레이어가_정상적으로_준비_취소_상태가_된다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));

            roomService.readyPlayer(TEST_ROOM_ID, guest.getUserId());

            // when
            var result = roomService.unreadyPlayer(TEST_ROOM_ID, guest.getUserId());

            // then
            assertThat(result).isNotNull();
            assertThat(result.type()).isEqualTo(RoomResponseType.PLAYER_UNREADY);
            assertThat(result.player().userId()).isEqualTo(guest.getUserId());
            assertThat(result.player().nickname()).isEqualTo("게스트유저");
            assertThat(result.player().role()).isEqualTo(PlayerRole.GUEST);
        }

        @Test
        void 플레이어_정보가_없으면_준비_취소할_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host);

            assertThrowsCustomExceptionWithCode(
                    () -> roomService.unreadyPlayer(TEST_ROOM_ID, NON_EXISTENT_USER_ID),
                    PlayerErrorCode.PLAYER_NOT_IN_ANY_ROOM.name());
        }

        @Test
        void 존재하지_않는_방일_경우_예외를_발생한다() {
            // given
            User guest = createAndSaveUser("guest-session", "게스트유저");

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.unreadyPlayer(TEST_ROOM_ID, guest.getUserId()),
                    RoomErrorCode.ROOM_NOT_FOUND.name());
        }

        @Test
        void roomId가_4자리_정수가_아니면_준비_취소할_수_없다() {
            // given
            User guest = createAndSaveUser("unready-invalid-room-id-guest-session", "게스트유저");

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.unreadyPlayer("invalid", guest.getUserId()),
                    RoomErrorCode.ROOM_NUMBER_ERROR.name());
        }

        @Test
        void 유저는_존재하지만_어떤_방에도_참가하지_않으면_준비_취소할_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            User otherPlayer = createAndSaveUser("other-session", "다른플레이어");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));

            roomService.readyPlayer(TEST_ROOM_ID, guest.getUserId());

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.unreadyPlayer(TEST_ROOM_ID, otherPlayer.getUserId()),
                    PlayerErrorCode.PLAYER_NOT_IN_ANY_ROOM.name());
        }

        @Test
        void 다른_방에_참가중인_플레이어가_준비_취소_요청하면_예외를_발생한다() {
            // given
            User host1 = createAndSaveUser("unready-host-session-1", "호스트1");
            User host2 = createAndSaveUser("unready-host-session-2", "호스트2");
            User guest = createAndSaveUser("unready-guest-session", "게스트유저");
            createAndSaveRoomWithHost(TEST_ROOM_ID, TEST_ROOM_TITLE, TEST_CAPACITY, host1);
            createAndSaveRoomWithHost("9999", "다른 방", TEST_CAPACITY, host2);
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.unreadyPlayer("9999", guest.getUserId()),
                    PlayerErrorCode.PLAYER_NOT_IN_ROOM.name());
        }

        @Test
        void 호스트는_준비_취소_할_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.unreadyPlayer(TEST_ROOM_ID, host.getUserId()),
                    RoomErrorCode.HOST_CANNOT_READY.name());
        }

        @Test
        void 준비_완료_상태가_아닐_경우에도_예외를_발생하지_않는다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));

            // when then (준비하지 않은 상태에서 준비 취소 시도)
            assertThatCode(() -> roomService.unreadyPlayer(TEST_ROOM_ID, guest.getUserId()))
                    .doesNotThrowAnyException();
        }

        @Test
        void 게임_중에는_준비_취소_할_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User guest = createAndSaveUser("guest-session", "게스트유저");
            Room room = Room.create(TEST_ROOM_ID, TEST_ROOM_TITLE, host.getUserId(), TEST_CAPACITY);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), TEST_ROOM_ID, host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), TEST_ROOM_ID, guest.getNickname()));

            roomService.readyPlayer(TEST_ROOM_ID, guest.getUserId());
            room.startGame();

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.unreadyPlayer(TEST_ROOM_ID, guest.getUserId()),
                    RoomErrorCode.ROOM_IN_GAME.name());
        }

        @Test
        void pending_플레이어는_준비_취소할_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트유저");
            User pendingGuest = createAndSaveUser("pending-guest-session", "게스트유저");
            String roomId = createActiveRoom(TEST_ROOM_TITLE, TEST_CAPACITY, host.getUserId()).roomId();
            joinRoomResult(roomId, pendingGuest.getUserId());

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.unreadyPlayer(roomId, pendingGuest.getUserId()),
                    PlayerErrorCode.PLAYER_NOT_ACTIVE.name());
        }
    }

    @Nested
    class PendingJoinFlowTests {
        @Test
        void pending_호스트_방도_목록에_노출된다() {
            // given
            User pendingHost = createAndSaveUser("pending-host-session", "대기호스트");
            User activeHost = createAndSaveUser("active-host-session", "활성호스트");
            roomService.createRoom("보이는 대기 방", TEST_CAPACITY, pendingHost.getUserId());
            createAndSaveRoomWithHost("9999", "보이는 방", TEST_CAPACITY, activeHost);

            // when
            RoomListResponse response = roomService.fetchRooms(0, 10);

            // then
            assertThat(response.rooms())
                    .extracting(RoomResponse::roomTitle)
                    .contains("보이는 대기 방", "보이는 방");
        }

        @Test
        void pending_호스트_방에도_direct_join_할_수_있다() {
            // given
            User host = createAndSaveUser("pending-host-session", "호스트");
            User guest = createAndSaveUser("pending-guest-session", "게스트");
            String roomId = roomService.createRoom(TEST_ROOM_TITLE, TEST_CAPACITY, host.getUserId()).roomId();

            // when
            RoomInfoResponse result = joinRoomResult(roomId, guest.getUserId()).roomInfoResponse();

            // then
            assertThat(result.roomId()).isEqualTo(roomId);
            assertThat(playerRepository.getInRoomOrThrow(guest.getUserId(), roomId)).isNotNull();
        }

        @Test
        void confirmJoin_호출시_pending_플레이어가_active로_전환되고_최초_1회만_이벤트를_반환한다() {
            // given
            User host = createAndSaveUser("pending-host-session", "호스트");
            String roomId = roomService.createRoom(TEST_ROOM_TITLE, TEST_CAPACITY, host.getUserId()).roomId();
            Player pendingHost = playerRepository.findById(host.getUserId()).orElseThrow();

            // when
            var firstResult = roomService.confirmJoin(roomId, host.getUserId());
            var secondResult = roomService.confirmJoin(roomId, host.getUserId());

            // then
            assertThat(pendingHost.getJoinStatus()).isEqualTo(JoinStatus.ACTIVE);
            assertThat(firstResult).isPresent();
            assertThat(firstResult.orElseThrow().type()).isEqualTo(RoomResponseType.PLAYER_JOIN);
            assertThat(secondResult).isEmpty();
        }

        @Test
        void pending_플레이어도_snapshot_요청을_할_수_있지만_응답에서는_숨겨진다() {
            // given
            User host = createAndSaveUser("pending-host-session", "호스트");
            String roomId = roomService.createRoom(TEST_ROOM_TITLE, TEST_CAPACITY, host.getUserId()).roomId();

            // when
            RoomSnapshotEvent result = roomService.snapshot(roomId, host.getUserId());

            // then
            assertThat(result.room().roomId()).isEqualTo(roomId);
            assertThat(result.players()).isEmpty();
        }

        @Test
        void snapshot은_pending_플레이어를_제외한다() {
            // given
            User host = createAndSaveUser("snapshot-active-host-session", "호스트");
            User guest = createAndSaveUser("snapshot-pending-guest-session", "게스트");
            String roomId = createActiveRoom(TEST_ROOM_TITLE, TEST_CAPACITY, host.getUserId()).roomId();
            joinRoomResult(roomId, guest.getUserId());

            // when
            RoomSnapshotEvent result = roomService.snapshot(roomId, host.getUserId());

            // then
            assertThat(result.players())
                    .extracting("userId")
                    .containsExactly(host.getUserId());
        }

        @Test
        void active_호스트가_나가고_pending_플레이어만_남으면_방은_유지되고_HOST_CHANGED는_생략된다() {
            // given
            User host = createAndSaveUser("host-session", "호스트");
            User pendingGuest = createAndSaveUser("pending-guest-session", "게스트");
            String roomId = createActiveRoom(TEST_ROOM_TITLE, TEST_CAPACITY, host.getUserId()).roomId();
            joinRoomResult(roomId, pendingGuest.getUserId());

            // when
            LeaveRoomResult result = roomService.leaveRoom(roomId, host.getUserId());

            // then
            assertThat(roomRepository.findById(roomId)).isPresent();
            assertThat(roomRepository.findById(roomId).orElseThrow().getHostId()).isEqualTo(pendingGuest.getUserId());
            assertThat(playerRepository.findById(pendingGuest.getUserId())).isPresent();
            assertThat(result.hostChangedEvent()).isNull();
            assertThat(roomService.confirmJoin(roomId, pendingGuest.getUserId()))
                    .isPresent()
                    .get()
                    .extracting(event -> event.player().role())
                    .isEqualTo(PlayerRole.HOST);
        }

        @Test
        void active_봇이_있으면_pending_사람보다_우선해_방장을_이관한다() {
            // given
            User host = createAndSaveUser("host-session", "호스트");
            User activeBot = createAndSaveBotUser("[봇] 활성봇");
            User pendingGuest = createAndSaveUser("pending-guest-session", "게스트");
            String roomId = createActiveRoom(TEST_ROOM_TITLE, TEST_CAPACITY, host.getUserId()).roomId();
            playerRepository.create(activePlayer(activeBot.getUserId(), roomId, activeBot.getNickname()));
            joinRoomResult(roomId, pendingGuest.getUserId());

            // when
            LeaveRoomResult result = roomService.leaveRoom(roomId, host.getUserId());

            // then
            assertThat(roomRepository.findById(roomId)).isPresent();
            assertThat(roomRepository.findById(roomId).orElseThrow().getHostId()).isEqualTo(activeBot.getUserId());
            assertThat(result.hostChangedEvent()).isNotNull();
            assertThat(result.hostChangedEvent().newHost().userId()).isEqualTo(activeBot.getUserId());
        }

        @Test
        void 게임_시작후_pending_플레이어는_confirmJoin할_수_없다() {
            // given
            User host = createAndSaveUser("host-session", "호스트");
            User activeGuest = createAndSaveUser("active-guest-session", "활성게스트");
            User pendingGuest = createAndSaveUser("pending-guest-session", "게스트");
            String roomId = createActiveRoom(TEST_ROOM_TITLE, TEST_CAPACITY, host.getUserId()).roomId();
            joinActiveRoom(roomId, activeGuest.getUserId());
            joinRoomResult(roomId, pendingGuest.getUserId());
            roomService.readyPlayer(roomId, activeGuest.getUserId());
            roomService.startGame(roomId, host.getUserId());

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> roomService.confirmJoin(roomId, pendingGuest.getUserId()),
                    RoomErrorCode.ROOM_IN_GAME.name());
        }
    }
}
