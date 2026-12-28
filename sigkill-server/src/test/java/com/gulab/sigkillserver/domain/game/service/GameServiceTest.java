package com.gulab.sigkillserver.domain.game.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.game.constant.GameConstants;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.ChoiceSubmitEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.EndQuizOrGameEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameEndEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameLoadEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameResponseType;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameStartEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.QuizEndEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.QuizStartEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.shared.GameEndReason;
import com.gulab.sigkillserver.domain.game.dto.stomp.shared.QuizEndPlayerInfo;
import com.gulab.sigkillserver.domain.game.dto.stomp.shared.QuizResult;
import com.gulab.sigkillserver.domain.game.exception.GameErrorCode;
import com.gulab.sigkillserver.domain.game.exception.QuizErrorCode;
import com.gulab.sigkillserver.domain.game.model.Game;
import com.gulab.sigkillserver.domain.game.model.GamePlayerStatus;
import com.gulab.sigkillserver.domain.game.model.quiz.Quiz;
import com.gulab.sigkillserver.domain.game.model.quiz.QuizCategory;
import com.gulab.sigkillserver.domain.game.model.quiz.QuizChoiceNumberMapping;
import com.gulab.sigkillserver.domain.game.repository.GameMemoryRepository;
import com.gulab.sigkillserver.domain.game.repository.GamePlayerMemoryRepository;
import com.gulab.sigkillserver.domain.game.repository.GamePlayerRepository;
import com.gulab.sigkillserver.domain.game.repository.GameRepository;
import com.gulab.sigkillserver.domain.game.repository.QuizChoiceNumberMappingMemoryRepository;
import com.gulab.sigkillserver.domain.game.repository.QuizChoiceNumberMappingRepository;
import com.gulab.sigkillserver.domain.game.repository.QuizMemoryRepository;
import com.gulab.sigkillserver.domain.game.repository.QuizRepository;
import com.gulab.sigkillserver.domain.lock.RoomLockManager;
import com.gulab.sigkillserver.domain.room.exception.PlayerErrorCode;
import com.gulab.sigkillserver.domain.room.exception.RoomErrorCode;
import com.gulab.sigkillserver.domain.room.model.Player;
import com.gulab.sigkillserver.domain.room.model.Room;
import com.gulab.sigkillserver.domain.room.repository.PlayerMemoryRepository;
import com.gulab.sigkillserver.domain.room.repository.PlayerRepository;
import com.gulab.sigkillserver.domain.room.repository.RoomMemoryRepository;
import com.gulab.sigkillserver.domain.room.repository.RoomRepository;
import com.gulab.sigkillserver.domain.user.model.Look;
import com.gulab.sigkillserver.domain.user.model.User;
import com.gulab.sigkillserver.domain.user.model.UserRole;
import com.gulab.sigkillserver.domain.user.repository.UserMemoryRepository;
import com.gulab.sigkillserver.domain.user.repository.UserRepository;
import java.time.Instant;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;

class GameServiceTest {

    private UserRepository userRepository;
    private GameRepository gameRepository;
    private QuizRepository quizRepository;
    private PlayerRepository playerRepository;
    private RoomRepository roomRepository;
    private QuizChoiceNumberMappingRepository quizChoiceNumberMappingRepository;
    private GamePlayerRepository gamePlayerRepository;
    private GameEventBuilder gameEventBuilder;
    private RoomLockManager roomLockManager;
    private GameService gameService;

    @BeforeEach
    void setUp() {
        userRepository = new UserMemoryRepository();
        gameRepository = new GameMemoryRepository();
        quizRepository = new QuizMemoryRepository(new ObjectMapper(),
                new ClassPathResource("quiz/quiz.json"));
        playerRepository = new PlayerMemoryRepository();
        roomRepository = new RoomMemoryRepository();
        quizChoiceNumberMappingRepository = new QuizChoiceNumberMappingMemoryRepository();
        gamePlayerRepository = new GamePlayerMemoryRepository();
        gameEventBuilder = new GameEventBuilder();
        roomLockManager = new RoomLockManager();

        gameService = new GameService(
                userRepository,
                gameRepository,
                quizRepository,
                playerRepository,
                roomRepository,
                quizChoiceNumberMappingRepository,
                gamePlayerRepository,
                gameEventBuilder,
                roomLockManager
        );
    }

    private User saveUser(String sessionId, String nickname) {
        return userRepository.save(User.create(sessionId, nickname, UserRole.GUEST));
    }

    private User saveBotUser(String nickname) {
        return userRepository.save(User.create(null, nickname, UserRole.BOT));
    }

    private Room saveRoom(String roomId) {
        Room room = Room.create(roomId, "테스트 방", 1L, 6);
        roomRepository.save(room);
        return room;
    }

    private Player activePlayer(Long userId, String roomId, String nickname) {
        Player player = Player.create(userId, roomId, nickname, Look.random(UserRole.GUEST));
        player.activate();
        return player;
    }

    private Game saveGameWithQuizIds(String roomId, int quizCount) {
        List<Long> quizIds = quizRepository.findByCategories(QuizCategory.PLAYABLE, quizCount, Set.of())
                .stream()
                .map(Quiz::quizId)
                .toList();
        return gameRepository.save(Game.create(roomId, quizIds));
    }

    /**
     * 마지막 퀴즈까지 진행한 상태로 만든다
     */
    private void proceedToLastQuiz(Game game) {
        while (game.getCurrentQuizIndex() < game.getTotalQuizCount() - 1) {
            game.startNextQuiz(Instant.now().toEpochMilli());
        }
    }

    private void assertThrowsCustomExceptionWithCode(Runnable call, String code) {
        assertThatThrownBy(call::run)
                .isInstanceOf(CustomException.class)
                .satisfies(throwable ->
                        assertThat(((CustomException) throwable).getErrorCode().getCode()).isEqualTo(code));
    }

    private void replaceQuizRepository(Resource resource) {
        quizRepository = new QuizMemoryRepository(new ObjectMapper(), resource);
        gameService = new GameService(
                userRepository,
                gameRepository,
                quizRepository,
                playerRepository,
                roomRepository,
                quizChoiceNumberMappingRepository,
                gamePlayerRepository,
                gameEventBuilder,
                roomLockManager
        );
    }

    @Nested
    class StartGameTests {
        @Test
        void 메모리_저장소_기반으로_GAME_START를_생성하고_게임을_저장한다() {
            // given
            Room room = saveRoom("1234");
            User user1 = saveUser("start-game-session-1", "start-game-user-1");
            User user2 = saveUser("start-game-session-2", "start-game-user-2");
            playerRepository.create(activePlayer(user1.getUserId(), room.getRoomId(), user1.getNickname()));
            playerRepository.create(activePlayer(user2.getUserId(), room.getRoomId(), user2.getNickname()));

            // when
            GameStartEvent result = gameService.startGame(room);

            // then
            assertThat(result.type()).isEqualTo(GameResponseType.GAME_START);
            assertThat(result.roomId()).isEqualTo("1234");
            assertThat(result.gameId()).isNotNull();
            assertThat(result.payload().quiz().currentQuizIndex()).isZero();
            assertThat(result.payload().quiz().totalQuizCount()).isPositive();
            assertThat(result.payload().players()).hasSize(2);
            assertThat(result.payload().players())
                    .extracting(actor -> actor.userId())
                    .containsExactlyInAnyOrder(user1.getUserId(), user2.getUserId());
            assertThat(result.payload().players())
                    .extracting(actor -> actor.nickname())
                    .containsExactlyInAnyOrder(user1.getNickname(), user2.getNickname());
            // 방에서 보던 외형이 게임에서도 이어진다
            assertThat(result.payload().players()).allSatisfy(player -> {
                Look look = playerRepository.findById(player.userId()).orElseThrow().getLook();
                assertThat(player.look()).isEqualTo(look);
                assertThat(gamePlayerRepository.getByGameId(result.gameId()))
                        .filteredOn(gamePlayer -> gamePlayer.getUserId() == player.userId())
                        .singleElement()
                        .satisfies(gamePlayer -> assertThat(gamePlayer.getLook()).isEqualTo(look));
            });
            assertThat(room.isInGame()).isTrue();

            Game savedGame = gameRepository.findByRoomId("1234").orElseThrow();
            assertThat(savedGame.getGameId()).isEqualTo(result.gameId());
            assertThat(savedGame.getRoomId()).isEqualTo("1234");
            assertThat(savedGame.getQuizIds()).hasSize(result.payload().quiz().totalQuizCount());
        }

        @Test
        void 이미_게임이_시작된_방에서_startGame을_호출하면_ROOM_ALREADY_STARTED_예외가_발생한다() {
            // given
            Room room = saveRoom("1234");
            room.startGame();

            // when then
            assertThatThrownBy(() -> gameService.startGame(room))
                    .isInstanceOf(CustomException.class)
                    .satisfies(throwable -> assertThat(((CustomException) throwable).getErrorCode().getCode())
                            .isEqualTo(RoomErrorCode.ROOM_ALREADY_STARTED.name()));
        }
    }

    @Nested
    class LoadGameTests {
        @Test
        void 게임_로드시_요청한_플레이어의_isLoaded가_true가되고_allLoaded는_미완료상태면_false다() {
            // given
            LoadGameFixture fixture = prepareLoadGameFixture("1434");

            // when
            GameLoadEvent result = gameService.loadGame(fixture.host().getUserId(), fixture.game().getGameId());

            // then
            assertThat(result.type()).isEqualTo(GameResponseType.GAME_LOADED);
            assertThat(result.roomId()).isEqualTo(fixture.room().getRoomId());
            assertThat(result.gameId()).isEqualTo(fixture.game().getGameId());
            assertThat(result.payload().allLoaded()).isFalse();
            assertThat(result.payload().players())
                    .filteredOn(player -> player.userId() == fixture.host().getUserId())
                    .singleElement()
                    .satisfies(player -> assertThat(player.isLoaded()).isTrue());
            assertThat(result.payload().players())
                    .filteredOn(player -> player.userId() == fixture.guest().getUserId())
                    .singleElement()
                    .satisfies(player -> assertThat(player.isLoaded()).isFalse());
        }

        @Test
        void 모든_플레이어가_로드를_완료하면_allLoaded가_true다() {
            // given
            LoadGameFixture fixture = prepareLoadGameFixture("1534");
            gameService.loadGame(fixture.host().getUserId(), fixture.game().getGameId());

            // when
            GameLoadEvent result = gameService.loadGame(fixture.guest().getUserId(), fixture.game().getGameId());

            // then
            assertThat(result.payload().allLoaded()).isTrue();
            assertThat(result.payload().players())
                    .extracting(player -> player.isLoaded())
                    .containsOnly(true);
        }

        @Test
        void 중도_퇴장한_플레이어는_GAME_LOADED_목록과_allLoaded_계산에서_제외된다() {
            // given
            LoadGameFixture fixture = prepareLoadGameFixture("1544");
            playerRepository.deleteById(fixture.host().getUserId());

            // when
            GameLoadEvent result = gameService.loadGame(fixture.guest().getUserId(), fixture.game().getGameId());

            // then
            assertThat(result.payload().allLoaded()).isTrue();
            assertThat(result.payload().players())
                    .extracting(player -> player.userId())
                    .containsExactly(fixture.guest().getUserId());
            assertThat(gamePlayerRepository.getByGameId(fixture.game().getGameId()))
                    .extracting(gamePlayer -> gamePlayer.getUserId())
                    .containsExactly(fixture.guest().getUserId());
        }

        @Test
        void 존재하지_않는_게임을_로드하면_GAME_NOT_FOUND_예외가_발생한다() {
            // when
            Runnable call = () -> gameService.loadGame(1L, 9999L);

            // then
            assertThrowsCustomExceptionWithCode(call, GameErrorCode.GAME_NOT_FOUND.name());
        }

        @Test
        void 플레이어가_어떤_방에도_없으면_게임을_로드하지_못한다() {
            // given
            LoadGameFixture fixture = prepareLoadGameFixture("1634");
            User outsider = saveUser("load-game-outsider-session", "load-game-outsider");

            // when
            Runnable call = () -> gameService.loadGame(outsider.getUserId(), fixture.game().getGameId());

            // then
            assertThrowsCustomExceptionWithCode(call, PlayerErrorCode.PLAYER_NOT_IN_ANY_ROOM.name());
        }

        @Test
        void 게임이_진행중이_아니면_게임을_로드하지_못한다() {
            // given
            User host = saveUser("load-game-not-started-host-session", "load-game-not-started-host");
            Room room = Room.create("1734", "테스트 방", host.getUserId(), 6);
            roomRepository.save(room);
            playerRepository.create(activePlayer(host.getUserId(), room.getRoomId(), host.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);

            // when
            Runnable call = () -> gameService.loadGame(host.getUserId(), game.getGameId());

            // then
            assertThrowsCustomExceptionWithCode(call, RoomErrorCode.ROOM_NOT_STARTED.name());
        }

        @Test
        void 로딩하지_못한_플레이어가_있어도_로딩을_끝낼_수_있다() {
            // given
            LoadGameFixture fixture = prepareLoadGameFixture("1564");
            gameService.loadGame(fixture.host().getUserId(), fixture.game().getGameId());

            // when
            GameLoadEvent result = gameService.completeLoading(fixture.game().getGameId());

            // then
            assertThat(result.payload().allLoaded()).isTrue();
            assertThat(gamePlayerRepository.getByGameId(fixture.game().getGameId())).hasSize(2);
        }

        private LoadGameFixture prepareLoadGameFixture(String roomId) {
            User host = saveUser(roomId + "-host-session", roomId + "-host");
            User guest = saveUser(roomId + "-guest-session", roomId + "-guest");
            Room room = Room.create(roomId, "테스트 방", host.getUserId(), 6);
            roomRepository.save(room);
            playerRepository.create(activePlayer(host.getUserId(), room.getRoomId(), host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), room.getRoomId(), guest.getNickname()));

            gameService.startGame(room);
            Game game = gameRepository.findByRoomId(room.getRoomId()).orElseThrow();

            return new LoadGameFixture(host, guest, room, game);
        }

        private record LoadGameFixture(
                User host,
                User guest,
                Room room,
                Game game
        ) {
        }
    }

    @Nested
    class StartQuizTests {
        @Test
        void 퀴즈가_시작되면_퀴즈정보와_번호매핑이_생성된다() {
            // given
            User user = saveUser("session-1", "tester");
            Room room = saveRoom("1234");
            room.startGame();

            playerRepository.create(activePlayer(user.getUserId(), room.getRoomId(), user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);

            // when
            QuizStartEvent result = gameService.startQuiz(user.getUserId(), room.getRoomId(), game.getGameId());

            // then
            assertThat(result.type()).isEqualTo(GameResponseType.QUIZ_START);
            assertThat(result.roomId()).isEqualTo(room.getRoomId());
            assertThat(result.gameId()).isEqualTo(game.getGameId());

            assertThat(result.payload().quiz().currentQuizIndex()).isEqualTo(1);
            assertThat(result.payload().quiz().totalQuizCount()).isEqualTo(game.getTotalQuizCount());
            assertThat(result.payload().quiz().endTime() - result.payload().quiz().startTime())
                    .isEqualTo(GameConstants.QUIZ_COUNTDOWN_MILLIS);

            Quiz quiz = quizRepository.findById(result.payload().quiz().quizId()).orElseThrow();
            assertThat(result.payload().quiz().choices()).hasSize(quiz.choices().size());
            assertThat(result.payload().quiz().choices())
                    .extracting(choice -> choice.number())
                    .containsExactlyInAnyOrder(1, 2, 3, 4);

            QuizChoiceNumberMapping mapping = quizChoiceNumberMappingRepository
                    .findByGameIdAndQuizId(game.getGameId(), quiz.quizId())
                    .orElseThrow();

            assertThat(mapping.getNumberToChoiceId().keySet()).containsExactlyInAnyOrder(1, 2, 3, 4);
            assertThat(mapping.getNumberToChoiceId().values())
                    .containsExactlyInAnyOrderElementsOf(
                            quiz.choices().stream().map(choice -> choice.choiceId()).toList()
                    );
        }

        @Test
        void roomId가_4자리_정수가_아니면_퀴즈를_시작하지_못한다() {
            // given
            User user = saveUser("start-quiz-invalid-room-id-session", "start-quiz-invalid-room-id-user");
            Room room = saveRoom("1235");
            room.startGame();
            playerRepository.create(activePlayer(user.getUserId(), room.getRoomId(), user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);

            // when
            Throwable thrown = catchThrowable(
                    () -> gameService.startQuiz(user.getUserId(), "invalid", game.getGameId()));

            // then
            assertCustomErrorCode(thrown, RoomErrorCode.ROOM_NUMBER_ERROR.name());
        }

        @Test
        void 게임이_진행중이지_않은_방에서_퀴즈를_시작하지_못한다() {
            // given
            User user = saveUser("session-2", "tester2");
            Room room = saveRoom("2234");
            playerRepository.create(activePlayer(user.getUserId(), room.getRoomId(), user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);

            // when
            Throwable thrown = catchThrowable(
                    () -> gameService.startQuiz(user.getUserId(), room.getRoomId(), game.getGameId()));

            // then
            assertCustomErrorCode(thrown, RoomErrorCode.ROOM_NOT_STARTED.name());
        }

        @Test
        void 플레이어가_어떤_방에도_없으면_퀴즈를_시작하지_못한다() {
            // given
            User user = saveUser("session-3", "tester3");
            Room room = saveRoom("3234");
            room.startGame();
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);

            // when
            Throwable thrown = catchThrowable(
                    () -> gameService.startQuiz(user.getUserId(), room.getRoomId(), game.getGameId()));

            // then
            assertCustomErrorCode(thrown, PlayerErrorCode.PLAYER_NOT_IN_ANY_ROOM.name());
        }

        @Test
        void 플레이어가_다른_방에_있으면_퀴즈를_시작하지_못한다() {
            // given
            User user = saveUser("session-4", "tester4");
            Room room = saveRoom("4234");
            room.startGame();
            playerRepository.create(activePlayer(user.getUserId(), "9999", user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);

            // when
            Throwable thrown = catchThrowable(
                    () -> gameService.startQuiz(user.getUserId(), room.getRoomId(), game.getGameId()));

            // then
            assertCustomErrorCode(thrown, PlayerErrorCode.PLAYER_NOT_IN_ROOM.name());
        }

        @Test
        void 방과_게임의_roomId가_불일치하면_퀴즈를_시작하지_못한다() {
            // given
            User user = saveUser("session-4-1", "tester4-1");
            Room userRoom = saveRoom("4235");
            userRoom.startGame();
            playerRepository.create(activePlayer(user.getUserId(), userRoom.getRoomId(), user.getNickname()));

            Room gameRoom = saveRoom("4236");
            gameRoom.startGame();
            Game game = saveGameWithQuizIds(gameRoom.getRoomId(), 3);

            // when
            Throwable thrown = catchThrowable(
                    () -> gameService.startQuiz(user.getUserId(), userRoom.getRoomId(), game.getGameId()));

            // then
            assertCustomErrorCode(thrown, GameErrorCode.GAME_NOT_FOUND.name());
        }

        @Test
        void 퀴즈_인덱스가_범위를_벗어나면_예외가_발생한다() {
            // given
            User user = saveUser("session-5", "tester5");
            Room room = saveRoom("5234");
            room.startGame();
            playerRepository.create(activePlayer(user.getUserId(), room.getRoomId(), user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);
            game.startNextQuiz(Instant.now().toEpochMilli());
            game.startNextQuiz(Instant.now().toEpochMilli());
            game.startNextQuiz(Instant.now().toEpochMilli());

            // when
            Throwable thrown = catchThrowable(
                    () -> gameService.startQuiz(user.getUserId(), room.getRoomId(), game.getGameId()));

            // then
            assertCustomErrorCode(thrown, QuizErrorCode.QUIZ_INDEX_OUT_OF_BOUNDS.name());
        }

        @Test
        void startNextQuiz는_마지막_문제_이후_호출시_도메인_예외를_발생한다() {
            // given
            Game game = saveGameWithQuizIds("5235", 1);
            game.startNextQuiz(Instant.now().toEpochMilli());

            // when
            Throwable thrown = catchThrowable(() -> game.startNextQuiz(Instant.now().toEpochMilli()));

            // then
            assertCustomErrorCode(thrown, QuizErrorCode.QUIZ_INDEX_OUT_OF_BOUNDS.name());
        }

        private Throwable catchThrowable(ThrowingCall call) {
            try {
                call.run();
                return null;
            } catch (Throwable throwable) {
                return throwable;
            }
        }

        private void assertCustomErrorCode(Throwable thrown, String code) {
            assertThat(thrown).isInstanceOf(CustomException.class);
            assertThat(((CustomException) thrown).getErrorCode().getCode()).isEqualTo(code);
        }

        @FunctionalInterface
        private interface ThrowingCall {
            void run();
        }
    }

    @Nested
    class SubmitChoiceTests {
        @Test
        void 퀴즈_시작시_생성된_번호와_실제_choiceId_매핑이_정합하다() {
            // given
            User user = saveUser("submit-map-session-1", "submit-map-user");
            Room room = saveRoom("6134");
            room.startGame();
            playerRepository.create(activePlayer(user.getUserId(), room.getRoomId(), user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 4);

            // startQuiz 사전 조건 충족(현재 구현 기준)
            game.startNextQuiz(Instant.now().toEpochMilli());

            // when
            QuizStartEvent startEvent = gameService.startQuiz(user.getUserId(), room.getRoomId(), game.getGameId());
            Long startedQuizId = startEvent.payload().quiz().quizId();
            QuizChoiceNumberMapping mapping = quizChoiceNumberMappingRepository
                    .findByGameIdAndQuizId(game.getGameId(), startedQuizId)
                    .orElseThrow();
            Quiz startedQuiz = quizRepository.findById(startedQuizId).orElseThrow();

            // then
            Map<Long, String> choiceIdToText = startedQuiz.choices().stream()
                    .collect(Collectors.toMap(choice -> choice.choiceId(), choice -> choice.text()));

            Set<Long> mappedChoiceIds = startEvent.payload().quiz().choices().stream()
                    .map(choiceInfo -> mapping.findChoiceIdByNumber(choiceInfo.number()).orElseThrow())
                    .collect(Collectors.toSet());

            // number -> choiceId -> text가 이벤트의 number/text와 1:1로 일치해야 한다.
            for (var choiceInfo : startEvent.payload().quiz().choices()) {
                Long mappedChoiceId = mapping.findChoiceIdByNumber(choiceInfo.number()).orElseThrow();
                assertThat(choiceIdToText.get(mappedChoiceId)).isEqualTo(choiceInfo.text());
            }

            assertThat(mappedChoiceIds)
                    .containsExactlyInAnyOrderElementsOf(
                            startedQuiz.choices().stream().map(choice -> choice.choiceId()).toList()
                    );
        }

        @Test
        void 퀴즈_시작시_생성된_모든_번호로_submitChoice가_성공한다() {
            // given
            User user = saveUser("submit-map-session-2", "submit-map-user-2");
            Room room = saveRoom("6144");
            room.startGame();
            playerRepository.create(activePlayer(user.getUserId(), room.getRoomId(), user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 4);

            // startQuiz 사전 조건 충족(현재 구현 기준)
            game.startNextQuiz(Instant.now().toEpochMilli());
            QuizStartEvent startEvent = gameService.startQuiz(user.getUserId(), room.getRoomId(), game.getGameId());
            Long startedQuizId = startEvent.payload().quiz().quizId();

            // when then
            for (var choiceInfo : startEvent.payload().quiz().choices()) {
                ChoiceSubmitEvent submitEvent = gameService.submitChoice(
                        user.getUserId(),
                        game.getGameId(),
                        startedQuizId,
                        choiceInfo.number()
                );

                assertThat(submitEvent.type()).isEqualTo(GameResponseType.CHOICE_SUBMIT);
                assertThat(submitEvent.payload().quiz().quizId()).isEqualTo(startedQuizId);
                assertThat(submitEvent.payload().choiceNumber()).isEqualTo(choiceInfo.number());
            }
        }

        @Test
        void 플레이어가_현재_퀴즈의_선택지를_정상적으로_제출한다() {
            // given
            User user = saveUser("submit-session-1", "submitter");
            Room room = saveRoom("6234");
            room.startGame();
            playerRepository.create(activePlayer(user.getUserId(), room.getRoomId(), user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);
            long currentQuizId = game.startNextQuiz(Instant.now().toEpochMilli());
            Quiz quiz = quizRepository.findById(currentQuizId).orElseThrow();
            Map<Integer, Long> numberToChoiceId = new LinkedHashMap<>();
            for (int i = 0; i < quiz.choices().size(); i++) {
                numberToChoiceId.put(i + 1, quiz.choices().get(i).choiceId());
            }
            quizChoiceNumberMappingRepository.save(
                    QuizChoiceNumberMapping.create(game.getGameId(), quiz.quizId(), numberToChoiceId)
            );

            // when
            ChoiceSubmitEvent result = gameService.submitChoice(
                    user.getUserId(),
                    game.getGameId(),
                    quiz.quizId(),
                    1
            );

            // then
            assertThat(result.type()).isEqualTo(GameResponseType.CHOICE_SUBMIT);
            assertThat(result.roomId()).isEqualTo(room.getRoomId());
            assertThat(result.gameId()).isEqualTo(game.getGameId());
            assertThat(result.occurredAt()).isPositive();
            assertThat(result.payload().quiz().quizId()).isEqualTo(quiz.quizId());
            assertThat(result.payload().quiz().currentQuizIndex()).isEqualTo(game.getCurrentQuizIndex() + 1);
            assertThat(result.payload().quiz().totalQuizCount()).isEqualTo(game.getTotalQuizCount());
            assertThat(result.payload().actor().userId()).isEqualTo(user.getUserId());
            assertThat(result.payload().actor().nickname()).isEqualTo(user.getNickname());
            assertThat(result.payload().choiceNumber()).isEqualTo(1);
        }

        @Test
        void 플레이어가_현재_퀴즈의_선택지를_여러개_제출한다() {
            // given
            User user = saveUser("submit-session-multi", "submitter-multi");
            Room room = saveRoom("6334");
            room.startGame();
            playerRepository.create(activePlayer(user.getUserId(), room.getRoomId(), user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);
            long currentQuizId = game.startNextQuiz(Instant.now().toEpochMilli());
            Quiz quiz = quizRepository.findById(currentQuizId).orElseThrow();
            Map<Integer, Long> numberToChoiceId = new LinkedHashMap<>();
            for (int i = 0; i < quiz.choices().size(); i++) {
                numberToChoiceId.put(i + 1, quiz.choices().get(i).choiceId());
            }
            quizChoiceNumberMappingRepository.save(
                    QuizChoiceNumberMapping.create(game.getGameId(), quiz.quizId(), numberToChoiceId)
            );

            // when
            ChoiceSubmitEvent firstSubmit = gameService.submitChoice(
                    user.getUserId(),
                    game.getGameId(),
                    quiz.quizId(),
                    1
            );
            ChoiceSubmitEvent secondSubmit = gameService.submitChoice(
                    user.getUserId(),
                    game.getGameId(),
                    quiz.quizId(),
                    2
            );

            // then
            assertThat(firstSubmit.payload().choiceNumber()).isEqualTo(1);
            assertThat(secondSubmit.payload().choiceNumber()).isEqualTo(2);
            assertThat(secondSubmit.payload().quiz().quizId()).isEqualTo(quiz.quizId());
            assertThat(secondSubmit.payload().actor().userId()).isEqualTo(user.getUserId());
        }

        @Test
        void 제출_마감시간이_지나면_선택지를_제출하지_못한다() {
            // given
            User user = saveUser("submit-session-deadline", "submitter-deadline");
            Room room = saveRoom("7334");
            room.startGame();
            playerRepository.create(activePlayer(user.getUserId(), room.getRoomId(), user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);

            long startedAt = Instant.now().toEpochMilli()
                    - GameConstants.QUIZ_COUNTDOWN_MILLIS
                    - GameConstants.QUIZ_ANSWER_ALLOWANCE_MILLIS
                    - 1L;

            long currentQuizId = game.startNextQuiz(startedAt);
            Quiz quiz = quizRepository.findById(currentQuizId).orElseThrow();
            Map<Integer, Long> numberToChoiceId = new LinkedHashMap<>();
            for (int i = 0; i < quiz.choices().size(); i++) {
                numberToChoiceId.put(i + 1, quiz.choices().get(i).choiceId());
            }
            quizChoiceNumberMappingRepository.save(
                    QuizChoiceNumberMapping.create(game.getGameId(), quiz.quizId(), numberToChoiceId)
            );

            // when
            Runnable call = () -> gameService.submitChoice(
                    user.getUserId(),
                    game.getGameId(),
                    quiz.quizId(),
                    1
            );

            // then
            assertThrowsCustomExceptionWithCode(call, GameErrorCode.SUBMIT_CHOICE_IS_AFTER_DEADLINE.name());
        }

        @Test
        void 게임이_진행중이지_않은_방에서_선택지를_제출하지_못한다() {
            // given
            User user = saveUser("submit-session-2", "submitter2");
            Room room = saveRoom("7234");
            playerRepository.create(activePlayer(user.getUserId(), room.getRoomId(), user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);
            long currentQuizId = game.startNextQuiz(Instant.now().toEpochMilli());

            // when
            Runnable call = () -> gameService.submitChoice(
                    user.getUserId(),
                    game.getGameId(),
                    currentQuizId,
                    1
            );

            // then
            assertThrowsCustomExceptionWithCode(call, RoomErrorCode.ROOM_NOT_STARTED.name());
        }

        @Test
        void 현재_퀴즈가_아닌_quizId를_제출하면_예외가_발생한다() {
            // given
            User user = saveUser("submit-session-3", "submitter3");
            Room room = saveRoom("8234");
            room.startGame();
            playerRepository.create(activePlayer(user.getUserId(), room.getRoomId(), user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);
            long currentQuizId = game.startNextQuiz(Instant.now().toEpochMilli());
            Quiz currentQuiz = quizRepository.findById(currentQuizId).orElseThrow();
            Map<Integer, Long> numberToChoiceId = new LinkedHashMap<>();
            for (int i = 0; i < currentQuiz.choices().size(); i++) {
                numberToChoiceId.put(i + 1, currentQuiz.choices().get(i).choiceId());
            }
            quizChoiceNumberMappingRepository.save(
                    QuizChoiceNumberMapping.create(game.getGameId(), currentQuiz.quizId(), numberToChoiceId)
            );
            Long nonCurrentQuizId = game.getQuizIds().stream()
                    .filter(id -> !id.equals(currentQuizId))
                    .findFirst()
                    .orElseThrow();

            // when
            Runnable call = () -> gameService.submitChoice(
                    user.getUserId(),
                    game.getGameId(),
                    nonCurrentQuizId,
                    1
            );

            // then
            assertThrowsCustomExceptionWithCode(call, GameErrorCode.SUBMIT_CHOICE_NOT_CURRENT_QUIZ.name());
        }

        @Test
        void 선택지_번호_매핑이_없으면_예외가_발생한다() {
            // given
            User user = saveUser("submit-session-4", "submitter4");
            Room room = saveRoom("9234");
            room.startGame();
            playerRepository.create(activePlayer(user.getUserId(), room.getRoomId(), user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);
            long currentQuizId = game.startNextQuiz(Instant.now().toEpochMilli());

            // when
            Runnable call = () -> gameService.submitChoice(
                    user.getUserId(),
                    game.getGameId(),
                    currentQuizId,
                    1
            );

            // then
            assertThrowsCustomExceptionWithCode(call, QuizErrorCode.QUIZ_CHOICE_NUMBER_MAPPING_NOT_FOUND.name());
        }

        @Test
        void 매핑에_없는_선택지_번호를_제출하면_예외가_발생한다() {
            // given
            User user = saveUser("submit-session-5", "submitter5");
            Room room = saveRoom("1034");
            room.startGame();
            playerRepository.create(activePlayer(user.getUserId(), room.getRoomId(), user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);
            long currentQuizId = game.startNextQuiz(Instant.now().toEpochMilli());
            Quiz quiz = quizRepository.findById(currentQuizId).orElseThrow();
            quizChoiceNumberMappingRepository.save(
                    QuizChoiceNumberMapping.create(
                            game.getGameId(),
                            quiz.quizId(),
                            Map.of(1, quiz.choices().get(0).choiceId())
                    )
            );

            // when
            Runnable call = () -> gameService.submitChoice(
                    user.getUserId(),
                    game.getGameId(),
                    quiz.quizId(),
                    999
            );

            // then
            assertThrowsCustomExceptionWithCode(call, QuizErrorCode.QUIZ_CHOICE_NUMBER_MAPPING_ERROR.name());
        }
    }

    @Nested
    class EndQuizTests {
        @Test
        void 방을_떠난_플레이어는_정답을_골랐어도_탈락한다() {
            // given
            EndQuizFixture fixture = prepareEndQuizFixture("2034");
            gameService.submitChoice(
                    fixture.host().getUserId(),
                    fixture.game().getGameId(),
                    fixture.quiz().quizId(),
                    fixture.correctNumber()
            );
            gameService.submitChoice(
                    fixture.secondPlayer().getUserId(),
                    fixture.game().getGameId(),
                    fixture.quiz().quizId(),
                    fixture.wrongNumber()
            );
            gameService.submitChoice(
                    fixture.thirdPlayer().getUserId(),
                    fixture.game().getGameId(),
                    fixture.quiz().quizId(),
                    fixture.correctNumber()
            );
            playerRepository.deleteById(fixture.thirdPlayer().getUserId());

            // when
            QuizEndEvent result = gameService.endQuiz(
                    fixture.host().getUserId(),
                    fixture.room().getRoomId(),
                    fixture.game().getGameId(),
                    fixture.quiz().quizId()
            ).quizEndEvent();

            // then
            assertThat(result.type()).isEqualTo(GameResponseType.QUIZ_END);
            assertThat(result.payload().quiz().quizId()).isEqualTo(fixture.quiz().quizId());
            assertThat(result.payload().answer().correctChoiceNumber()).isEqualTo(fixture.correctNumber());

            Map<Long, QuizEndPlayerInfo> playersByUserId = result.payload().players().stream()
                    .collect(Collectors.toMap(QuizEndPlayerInfo::userId, info -> info));
            assertThat(playersByUserId).hasSize(3);

            assertThat(playersByUserId.get(fixture.host().getUserId()).status()).isEqualTo(GamePlayerStatus.ALIVE);
            assertThat(playersByUserId.get(fixture.host().getUserId()).quizResult()).isEqualTo(QuizResult.CORRECT);
            assertThat(playersByUserId.get(fixture.host().getUserId()).score()).isEqualTo(1);

            assertThat(playersByUserId.get(fixture.secondPlayer().getUserId()).status()).isEqualTo(
                    GamePlayerStatus.DEAD);
            assertThat(playersByUserId.get(fixture.secondPlayer().getUserId()).quizResult()).isEqualTo(
                    QuizResult.WRONG);
            assertThat(playersByUserId.get(fixture.secondPlayer().getUserId()).score()).isZero();

            assertThat(playersByUserId.get(fixture.thirdPlayer().getUserId()).status()).isEqualTo(
                    GamePlayerStatus.DEAD);
            assertThat(playersByUserId.get(fixture.thirdPlayer().getUserId()).quizResult())
                    .isEqualTo(QuizResult.WRONG);
            assertThat(playersByUserId.get(fixture.thirdPlayer().getUserId()).score()).isZero();
        }

        @Test
        void 같은_플레이어가_여러번_제출하면_마지막_제출로_채점된다() {
            // given
            EndQuizFixture fixture = prepareEndQuizFixture("2134");
            gameService.submitChoice(
                    fixture.host().getUserId(),
                    fixture.game().getGameId(),
                    fixture.quiz().quizId(),
                    fixture.wrongNumber()
            );
            gameService.submitChoice(
                    fixture.host().getUserId(),
                    fixture.game().getGameId(),
                    fixture.quiz().quizId(),
                    fixture.correctNumber()
            );

            // when
            QuizEndEvent result = gameService.endQuiz(
                    fixture.host().getUserId(),
                    fixture.room().getRoomId(),
                    fixture.game().getGameId(),
                    fixture.quiz().quizId()
            ).quizEndEvent();

            // then
            assertThat(result.payload().players())
                    .filteredOn(player -> player.userId().equals(fixture.host().getUserId()))
                    .singleElement()
                    .satisfies(player -> {
                        assertThat(player.status()).isEqualTo(GamePlayerStatus.ALIVE);
                        assertThat(player.quizResult()).isEqualTo(QuizResult.CORRECT);
                        assertThat(player.score()).isEqualTo(1);
                    });
        }

        @Test
        void 게임이_진행중이지_않은_방에서_퀴즈를_종료하지_못한다() {
            // given
            User user = saveUser("end-quiz-not-started-session", "end-quiz-not-started");
            Room room = saveRoom("2234");
            playerRepository.create(activePlayer(user.getUserId(), room.getRoomId(), user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);
            Long quizId = game.getQuizIds().get(0);

            // when
            Runnable call = () -> gameService.endQuiz(
                    user.getUserId(),
                    room.getRoomId(),
                    game.getGameId(),
                    quizId
            );

            // then
            assertThrowsCustomExceptionWithCode(call, RoomErrorCode.ROOM_NOT_STARTED.name());
        }

        @Test
        void roomId가_4자리_정수가_아니면_퀴즈를_종료하지_못한다() {
            // given
            EndQuizFixture fixture = prepareEndQuizFixture("2244");

            // when
            Runnable call = () -> gameService.endQuiz(
                    fixture.host().getUserId(),
                    "invalid",
                    fixture.game().getGameId(),
                    fixture.quiz().quizId()
            );

            // then
            assertThrowsCustomExceptionWithCode(call, RoomErrorCode.ROOM_NUMBER_ERROR.name());
        }

        @Test
        void 게임이_종료된_방에서_퀴즈를_종료하지_못한다() {
            // given
            EndQuizFixture fixture = prepareEndQuizFixture("2334");
            fixture.room().endGame();

            // when
            Runnable call = () -> gameService.endQuiz(
                    fixture.host().getUserId(),
                    fixture.room().getRoomId(),
                    fixture.game().getGameId(),
                    fixture.quiz().quizId()
            );

            // then
            assertThrowsCustomExceptionWithCode(call, RoomErrorCode.ROOM_NOT_STARTED.name());
        }

        @Test
        void 현재_퀴즈가_아닌_quizId로_퀴즈를_종료하지_못한다() {
            // given
            EndQuizFixture fixture = prepareEndQuizFixture("2434");
            Long nonCurrentQuizId = fixture.game().getQuizIds().stream()
                    .filter(id -> !id.equals(fixture.quiz().quizId()))
                    .findFirst()
                    .orElseThrow();

            // when
            Runnable call = () -> gameService.endQuiz(
                    fixture.host().getUserId(),
                    fixture.room().getRoomId(),
                    fixture.game().getGameId(),
                    nonCurrentQuizId
            );

            // then
            assertThrowsCustomExceptionWithCode(call, GameErrorCode.SUBMIT_CHOICE_NOT_CURRENT_QUIZ.name());
        }

        @Test
        void 마지막_퀴즈가_끝나면_생존자가_여러명이어도_endGame을_호출한다() {
            // given
            User host = saveUser("last-quiz-host-session", "last-quiz-host");
            User second = saveUser("last-quiz-second-session", "last-quiz-second");
            User third = saveUser("last-quiz-third-session", "last-quiz-third");
            Room room = Room.create("2454", "테스트 방", host.getUserId(), 6);
            roomRepository.save(room);
            playerRepository.create(activePlayer(host.getUserId(), room.getRoomId(), host.getNickname()));
            playerRepository.create(activePlayer(second.getUserId(), room.getRoomId(), second.getNickname()));
            playerRepository.create(activePlayer(third.getUserId(), room.getRoomId(), third.getNickname()));
            gameService.startGame(room);

            Game game = gameRepository.findByRoomId(room.getRoomId()).orElseThrow();
            long lastQuizId = -1L;
            for (int i = 0; i < game.getTotalQuizCount(); i++) {
                lastQuizId = game.startNextQuiz(Instant.now().toEpochMilli());
            }
            Quiz lastQuiz = quizRepository.findById(lastQuizId).orElseThrow();
            Map<Integer, Long> numberToChoiceId = createNumberToChoiceIdMap(lastQuiz);
            quizChoiceNumberMappingRepository.save(
                    QuizChoiceNumberMapping.create(game.getGameId(), lastQuiz.quizId(), numberToChoiceId)
            );
            int correctNumber = findChoiceNumber(numberToChoiceId, lastQuiz.correctChoiceId());

            GameService spyGameService = spy(gameService);
            spyGameService.submitChoice(host.getUserId(), game.getGameId(), lastQuiz.quizId(), correctNumber);
            spyGameService.submitChoice(second.getUserId(), game.getGameId(), lastQuiz.quizId(), correctNumber);
            spyGameService.submitChoice(third.getUserId(), game.getGameId(), lastQuiz.quizId(), correctNumber);

            // when
            EndQuizOrGameEvent result = spyGameService.endQuiz(
                    host.getUserId(),
                    room.getRoomId(),
                    game.getGameId(),
                    lastQuiz.quizId()
            );

            // then
            verify(spyGameService).endGame(host.getUserId(), room.getRoomId(), game.getGameId());
            assertThat(result.quizEndEvent()).isNotNull();
            assertThat(result.hasGameEnd()).isTrue();
            assertThat(result.gameEndEvent().occurredAt())
                    .isGreaterThanOrEqualTo(result.quizEndEvent().occurredAt());
        }

        private EndQuizFixture prepareEndQuizFixture(String roomId) {
            User host = saveUser(roomId + "-host-session", roomId + "-host");
            User secondPlayer = saveUser(roomId + "-second-session", roomId + "-second");
            User thirdPlayer = saveUser(roomId + "-third-session", roomId + "-third");

            Room room = Room.create(roomId, "테스트 방", host.getUserId(), 6);
            roomRepository.save(room);

            playerRepository.create(activePlayer(host.getUserId(), room.getRoomId(), host.getNickname()));
            playerRepository.create(activePlayer(secondPlayer.getUserId(), room.getRoomId(), secondPlayer.getNickname()));
            playerRepository.create(activePlayer(thirdPlayer.getUserId(), room.getRoomId(), thirdPlayer.getNickname()));

            gameService.startGame(room);

            Game game = gameRepository.findByRoomId(roomId).orElseThrow();
            long quizId = game.startNextQuiz(Instant.now().toEpochMilli());
            Quiz quiz = quizRepository.findById(quizId).orElseThrow();

            Map<Integer, Long> numberToChoiceId = createNumberToChoiceIdMap(quiz);
            quizChoiceNumberMappingRepository.save(
                    QuizChoiceNumberMapping.create(game.getGameId(), quiz.quizId(), numberToChoiceId)
            );

            int correctNumber = findChoiceNumber(numberToChoiceId, quiz.correctChoiceId());
            int wrongNumber = findWrongChoiceNumber(numberToChoiceId, quiz.correctChoiceId());

            return new EndQuizFixture(host, secondPlayer, thirdPlayer, room, game, quiz, correctNumber, wrongNumber);
        }

        private Map<Integer, Long> createNumberToChoiceIdMap(Quiz quiz) {
            Map<Integer, Long> numberToChoiceId = new LinkedHashMap<>();
            for (int i = 0; i < quiz.choices().size(); i++) {
                numberToChoiceId.put(i + 1, quiz.choices().get(i).choiceId());
            }
            return numberToChoiceId;
        }

        private int findChoiceNumber(Map<Integer, Long> numberToChoiceId, long choiceId) {
            return numberToChoiceId.entrySet().stream()
                    .filter(entry -> entry.getValue().equals(choiceId))
                    .map(Map.Entry::getKey)
                    .findFirst()
                    .orElseThrow();
        }

        private int findWrongChoiceNumber(Map<Integer, Long> numberToChoiceId, long correctChoiceId) {
            return numberToChoiceId.entrySet().stream()
                    .filter(entry -> !entry.getValue().equals(correctChoiceId))
                    .map(Map.Entry::getKey)
                    .findFirst()
                    .orElseThrow();
        }

        private record EndQuizFixture(
                User host,
                User secondPlayer,
                User thirdPlayer,
                Room room,
                Game game,
                Quiz quiz,
                int correctNumber,
                int wrongNumber
        ) {
        }
    }

    @Nested
    class ChoiceIdBehaviorTests {
        @Test
        void choiceId가_전역으로_유일해도_번호매핑_제출_채점이_정상동작한다() {
            // given
            replaceQuizRepository(new ByteArrayResource("""
                    [
                      {
                        "quizId": 9001,
                        "category": "WEB",
                        "question": "유일 choiceId 테스트 1",
                        "explanation": "정답은 1001이다.",
                        "correctChoiceId": 1001,
                        "difficulty": 1,
                        "choices": [
                          { "choiceId": 1001, "text": "정답" },
                          { "choiceId": 1002, "text": "오답1" },
                          { "choiceId": 1003, "text": "오답2" },
                          { "choiceId": 1004, "text": "오답3" }
                        ]
                      },
                      {
                        "quizId": 9002,
                        "category": "WEB",
                        "question": "유일 choiceId 테스트 2",
                        "explanation": "정답은 2004이다.",
                        "correctChoiceId": 2004,
                        "difficulty": 2,
                        "choices": [
                          { "choiceId": 2001, "text": "오답1" },
                          { "choiceId": 2002, "text": "오답2" },
                          { "choiceId": 2003, "text": "오답3" },
                          { "choiceId": 2004, "text": "정답" }
                        ]
                      }
                    ]
                    """.getBytes(StandardCharsets.UTF_8)));

            User host = saveUser("choice-id-unique-host-session", "choice-id-unique-host");
            User guest = saveUser("choice-id-unique-guest-session", "choice-id-unique-guest");
            Room room = Room.create("2634", "테스트 방", host.getUserId(), 6);
            roomRepository.save(room);
            playerRepository.create(activePlayer(host.getUserId(), room.getRoomId(), host.getNickname()));
            playerRepository.create(activePlayer(guest.getUserId(), room.getRoomId(), guest.getNickname()));
            gameService.startGame(room);
            Game game = gameRepository.findByRoomId(room.getRoomId()).orElseThrow();

            // when
            QuizStartEvent startEvent = gameService.startQuiz(host.getUserId(), room.getRoomId(), game.getGameId());
            QuizChoiceNumberMapping mapping = quizChoiceNumberMappingRepository
                    .findByGameIdAndQuizId(game.getGameId(), startEvent.payload().quiz().quizId())
                    .orElseThrow();
            int correctNumber = mapping.getNumberToChoiceId().entrySet().stream()
                    .filter(entry -> entry.getValue().equals(1001L))
                    .map(Map.Entry::getKey)
                    .findFirst()
                    .orElseThrow();

            gameService.submitChoice(host.getUserId(), game.getGameId(), 9001L, correctNumber);
            QuizEndEvent result = gameService.endQuiz(
                    host.getUserId(),
                    room.getRoomId(),
                    game.getGameId(),
                    9001L
            ).quizEndEvent();

            // then
            assertThat(result.payload().quiz().quizId()).isEqualTo(9001L);
            assertThat(result.payload().answer().correctChoiceNumber()).isEqualTo(correctNumber);
            assertThat(result.payload().players())
                    .filteredOn(player -> player.userId().equals(host.getUserId()))
                    .singleElement()
                    .satisfies(player -> {
                        assertThat(player.quizResult()).isEqualTo(QuizResult.CORRECT);
                        assertThat(player.score()).isEqualTo(1);
                    });
        }
    }

    @Nested
    class EndGameTests {
        @Test
        void 게임이_종료된다() {
            // given
            User host = saveUser("end-game-host-session", "end-game-host");
            User second = saveUser("end-game-second-session", "end-game-second");
            User third = saveUser("end-game-third-session", "end-game-third");
            Room room = Room.create("2534", "테스트 방", host.getUserId(), 6);
            roomRepository.save(room);
            playerRepository.create(activePlayer(host.getUserId(), room.getRoomId(), host.getNickname()));
            playerRepository.create(activePlayer(second.getUserId(), room.getRoomId(), second.getNickname()));
            playerRepository.create(activePlayer(third.getUserId(), room.getRoomId(), third.getNickname()));
            gameService.startGame(room);

            Game game = gameRepository.findByRoomId(room.getRoomId()).orElseThrow();
            proceedToLastQuiz(game);
            List<Long> quizIds = game.getQuizIds();
            Long quizId = quizIds.get(0);
            quizChoiceNumberMappingRepository.save(
                    QuizChoiceNumberMapping.create(game.getGameId(), quizId, Map.of(1, 1L))
            );

            gamePlayerRepository.getByGameId(game.getGameId()).forEach(gp -> {
                if (gp.getUserId() == host.getUserId()) {
                    gp.addScore(5);
                    return;
                }
                if (gp.getUserId() == second.getUserId()) {
                    gp.addScore(2);
                    gp.kill();
                    return;
                }
                gp.addScore(1);
                gp.kill();
            });

            // when
            GameEndEvent result = gameService.endGame(host.getUserId(), room.getRoomId(), game.getGameId());

            // then
            assertThat(result.type()).isEqualTo(GameResponseType.GAME_END);
            assertThat(result.roomId()).isEqualTo(room.getRoomId());
            assertThat(result.gameId()).isEqualTo(game.getGameId());
            assertThat(result.payload().reason()).isEqualTo(GameEndReason.ONE_SURVIVOR);
            assertThat(result.payload().rankings())
                    .extracting(ranking -> ranking.userId())
                    .containsExactly(host.getUserId(), second.getUserId(), third.getUserId());

            assertThat(room.isInGame()).isFalse();
            assertThat(gameRepository.findById(game.getGameId())).isEmpty();
            assertThat(gamePlayerRepository.getByGameId(game.getGameId())).isEmpty();
            assertThat(quizChoiceNumberMappingRepository.findByGameIdAndQuizId(game.getGameId(), quizId)).isEmpty();
        }

        @Test
        void 게임이_진행중이지_않은_방에서_게임을_종료하지_못한다() {
            // given
            User user = saveUser("end-game-not-started-session", "end-game-not-started");
            Room room = saveRoom("2634");
            playerRepository.create(activePlayer(user.getUserId(), room.getRoomId(), user.getNickname()));
            Game game = saveGameWithQuizIds(room.getRoomId(), 3);

            // when
            Runnable call = () -> gameService.endGame(
                    user.getUserId(),
                    room.getRoomId(),
                    game.getGameId()
            );

            // then
            assertThrowsCustomExceptionWithCode(call, RoomErrorCode.ROOM_NOT_STARTED.name());
        }

        @Test
        void roomId가_4자리_정수가_아니면_게임을_종료하지_못한다() {
            // given
            User host = saveUser("end-game-invalid-room-id-host-session", "end-game-invalid-room-id-host");
            User second = saveUser("end-game-invalid-room-id-second-session", "end-game-invalid-room-id-second");
            Room room = Room.create("2644", "테스트 방", host.getUserId(), 6);
            roomRepository.save(room);
            playerRepository.create(activePlayer(host.getUserId(), room.getRoomId(), host.getNickname()));
            playerRepository.create(activePlayer(second.getUserId(), room.getRoomId(), second.getNickname()));
            gameService.startGame(room);
            Game game = gameRepository.findByRoomId(room.getRoomId()).orElseThrow();

            // when
            Runnable call = () -> gameService.endGame(
                    host.getUserId(),
                    "invalid",
                    game.getGameId()
            );

            // then
            assertThrowsCustomExceptionWithCode(call, RoomErrorCode.ROOM_NUMBER_ERROR.name());
        }

        @Test
        void 게임이_종료된_방에서_게임을_종료하지_못한다() {
            // given
            User host = saveUser("end-game-finished-host-session", "end-game-finished-host");
            User second = saveUser("end-game-finished-second-session", "end-game-finished-second");
            Room room = Room.create("2734", "테스트 방", host.getUserId(), 6);
            roomRepository.save(room);
            playerRepository.create(activePlayer(host.getUserId(), room.getRoomId(), host.getNickname()));
            playerRepository.create(activePlayer(second.getUserId(), room.getRoomId(), second.getNickname()));
            gameService.startGame(room);
            Game game = gameRepository.findByRoomId(room.getRoomId()).orElseThrow();
            room.endGame();

            // when
            Runnable call = () -> gameService.endGame(
                    host.getUserId(),
                    room.getRoomId(),
                    game.getGameId()
            );

            // then
            assertThrowsCustomExceptionWithCode(call, RoomErrorCode.ROOM_NOT_STARTED.name());
        }

        @Test
        void 생존자가_둘_이상이고_마지막_퀴즈이면_QUIZ_EXHAUSTED_사유로_종료된다() {
            // given
            User host = saveUser("end-game-exhaust-host-session", "end-game-exhaust-host");
            User second = saveUser("end-game-exhaust-second-session", "end-game-exhaust-second");
            Room room = Room.create("2834", "테스트 방", host.getUserId(), 6);
            roomRepository.save(room);
            playerRepository.create(activePlayer(host.getUserId(), room.getRoomId(), host.getNickname()));
            playerRepository.create(activePlayer(second.getUserId(), room.getRoomId(), second.getNickname()));
            gameService.startGame(room);
            Game game = gameRepository.findByRoomId(room.getRoomId()).orElseThrow();

            proceedToLastQuiz(game);

            // when
            GameEndEvent result = gameService.endGame(host.getUserId(), room.getRoomId(), game.getGameId());

            // then
            assertThat(result.payload().reason()).isEqualTo(GameEndReason.QUIZ_EXHAUSTED);
        }

        @Test
        void 종료_조건이_충족되지_않으면_게임을_종료하지_못한다() {
            // given
            User host = saveUser("end-game-guard-host-session", "end-game-guard-host");
            User second = saveUser("end-game-guard-second-session", "end-game-guard-second");
            Room room = Room.create("2844", "테스트 방", host.getUserId(), 6);
            roomRepository.save(room);
            playerRepository.create(activePlayer(host.getUserId(), room.getRoomId(), host.getNickname()));
            playerRepository.create(activePlayer(second.getUserId(), room.getRoomId(), second.getNickname()));
            gameService.startGame(room);
            Game game = gameRepository.findByRoomId(room.getRoomId()).orElseThrow();

            // when
            Runnable call = () -> gameService.endGame(host.getUserId(), room.getRoomId(), game.getGameId());

            // then
            assertThrowsCustomExceptionWithCode(call, GameErrorCode.GAME_IN_PROGRESS.name());
        }

        @Test
        void 동점자는_같은_rank를_부여한다() {
            // given
            User host = saveUser("end-game-tie-host-session", "end-game-tie-host");
            User second = saveUser("end-game-tie-second-session", "end-game-tie-second");
            User third = saveUser("end-game-tie-third-session", "end-game-tie-third");
            Room room = Room.create("2934", "테스트 방", host.getUserId(), 6);
            roomRepository.save(room);
            playerRepository.create(activePlayer(host.getUserId(), room.getRoomId(), host.getNickname()));
            playerRepository.create(activePlayer(second.getUserId(), room.getRoomId(), second.getNickname()));
            playerRepository.create(activePlayer(third.getUserId(), room.getRoomId(), third.getNickname()));
            gameService.startGame(room);
            Game game = gameRepository.findByRoomId(room.getRoomId()).orElseThrow();
            proceedToLastQuiz(game);

            gamePlayerRepository.getByGameId(game.getGameId()).forEach(gp -> {
                if (gp.getUserId() == host.getUserId()) {
                    gp.addScore(5);
                    return;
                }
                if (gp.getUserId() == second.getUserId()) {
                    gp.addScore(5);
                    gp.kill();
                    return;
                }
                gp.addScore(1);
                gp.kill();
            });

            // when
            GameEndEvent result = gameService.endGame(host.getUserId(), room.getRoomId(), game.getGameId());

            // then
            assertThat(result.payload().rankings())
                    .extracting(ranking -> ranking.rank())
                    .containsExactly(1, 1, 3);
        }

        @Test
        void 게임_종료후_방에_봇만_남아있으면_room이_closing_상태가_된다() {
            // given
            User botHost = saveBotUser("[봇] host");
            User botGuest = saveBotUser("[봇] guest");
            Room room = Room.create("3034", "봇 방", botHost.getUserId(), 6);
            roomRepository.save(room);
            playerRepository.create(activePlayer(botHost.getUserId(), room.getRoomId(), botHost.getNickname()));
            playerRepository.create(activePlayer(botGuest.getUserId(), room.getRoomId(), botGuest.getNickname()));
            gameService.startGame(room);
            Game game = gameRepository.findByRoomId(room.getRoomId()).orElseThrow();
            proceedToLastQuiz(game);

            gamePlayerRepository.getByGameId(game.getGameId()).forEach(gamePlayer -> {
                if (gamePlayer.getUserId() == botGuest.getUserId()) {
                    gamePlayer.kill();
                }
            });

            // when
            gameService.endGame(botHost.getUserId(), room.getRoomId(), game.getGameId());

            // then
            assertThat(room.isInGame()).isFalse();
            assertThat(room.isClosing()).isTrue();
        }
    }

    @Nested
    class FreshQuizTests {

        private int gamesUntilExhausted;

        @BeforeEach
        void countGames() {
            int quizCount = quizRepository.findByCategories(QuizCategory.PLAYABLE, Integer.MAX_VALUE, Set.of()).size();
            // 마지막 게임까지 딱 맞게 쓰도록 문제 수는 QUIZ_COUNT의 배수로 둔다
            assertThat(quizCount % GameConstants.QUIZ_COUNT).isZero();
            gamesUntilExhausted = quizCount / GameConstants.QUIZ_COUNT;
        }

        @Test
        void 퀴즈를_다_쓸_때까지_같은_방에서는_같은_퀴즈가_나오지_않는다() {
            // given
            Room room = saveRoomWithTwoPlayers("4034");

            // when
            List<Long> askedQuizIds = new ArrayList<>();
            for (int i = 0; i < gamesUntilExhausted; i++) {
                askedQuizIds.addAll(playGame(room));
            }

            // then
            assertThat(askedQuizIds)
                    .hasSize(gamesUntilExhausted * GameConstants.QUIZ_COUNT)
                    .doesNotHaveDuplicates();
        }

        @Test
        void 퀴즈를_다_쓴_뒤에는_처음부터_다시_뽑는다() {
            // given
            Room room = saveRoomWithTwoPlayers("4134");
            for (int i = 0; i < gamesUntilExhausted; i++) {
                playGame(room);
            }

            // when
            List<Long> quizIds = playGame(room);

            // then
            assertThat(quizIds).hasSize(GameConstants.QUIZ_COUNT);
            assertThat(room.getAskedQuizIds()).containsExactlyInAnyOrderElementsOf(quizIds);
        }

        /**
         * @return 이번 게임에 나온 퀴즈
         */
        private List<Long> playGame(Room room) {
            Long gameId = gameService.startGame(room).gameId();
            Game game = gameRepository.findById(gameId).orElseThrow();
            proceedToLastQuiz(game);
            gameService.endGame(room.getHostId(), room.getRoomId(), gameId);
            return game.getQuizIds();
        }
    }

    @Nested
    class ChoiceNumberTests {

        @Test
        void 대기방에서_서_있던_칸이_첫_퀴즈의_답으로_이어진다() {
            // given
            Room room = saveRoomWithTwoPlayers("4434");
            playerRepository.findAllByRoomId(room.getRoomId()).forEach(player -> player.moveTo(2));
            Long gameId = gameService.startGame(room).gameId();

            // when
            QuizStartEvent event = gameService.startQuiz(room.getHostId(), room.getRoomId(), gameId);

            // then
            assertThat(event.payload().players())
                    .hasSize(2)
                    .allSatisfy(player -> assertThat(player.choiceNumber()).isEqualTo(2));
        }

        @Test
        void 고르지_않으면_직전에_고른_번호가_다음_퀴즈의_답이_된다() {
            // given
            Room room = saveRoomWithTwoPlayers("4534");
            Long hostId = room.getHostId();
            Long gameId = gameService.startGame(room).gameId();
            Long firstQuizId = gameService.startQuiz(hostId, room.getRoomId(), gameId).payload().quiz().quizId();
            gameService.submitChoice(hostId, gameId, firstQuizId, 3);
            // 한 명은 살아남아야 다음 퀴즈로 이어진다
            gameService.submitChoice(findGuestId(room), gameId, firstQuizId, findCorrectNumber(gameId, firstQuizId));
            gameService.endQuiz(hostId, room.getRoomId(), gameId, firstQuizId);

            // when
            QuizStartEvent secondQuiz = gameService.startQuiz(hostId, room.getRoomId(), gameId);
            QuizEndEvent result = gameService.endQuiz(
                    hostId, room.getRoomId(), gameId, secondQuiz.payload().quiz().quizId()
            ).quizEndEvent();

            // then
            assertThat(secondQuiz.payload().players())
                    .filteredOn(player -> player.userId().equals(hostId))
                    .singleElement()
                    .satisfies(player -> assertThat(player.choiceNumber()).isEqualTo(3));
            QuizResult expected =
                    result.payload().answer().correctChoiceNumber() == 3 ? QuizResult.CORRECT : QuizResult.WRONG;
            assertThat(result.payload().players())
                    .filteredOn(player -> player.userId().equals(hostId))
                    .singleElement()
                    .satisfies(player -> assertThat(player.quizResult()).isEqualTo(expected));
        }
    }

    @Nested
    class DeadPlayerTests {

        @Test
        void 모두_탈락하면_문제가_남아도_게임이_끝난다() {
            // given
            Room room = saveRoomWithTwoPlayers("4234");
            Long gameId = gameService.startGame(room).gameId();

            // when
            EndQuizOrGameEvent result = playQuiz(room, gameId, Set.of());

            // then
            assertThat(result.hasGameEnd()).isTrue();
            assertThat(result.gameEndEvent().payload().reason()).isEqualTo(GameEndReason.ALL_DEAD);
            assertThat(room.isInGame()).isFalse();
        }

        @Test
        void 생존자가_한_명이면_마지막_퀴즈까지_진행한다() {
            // given
            Room room = saveRoomWithTwoPlayers("4244");
            Long gameId = gameService.startGame(room).gameId();

            // when
            List<Boolean> hasGameEnd = new ArrayList<>();
            for (int i = 0; i < GameConstants.QUIZ_COUNT; i++) {
                hasGameEnd.add(playQuiz(room, gameId, Set.of(room.getHostId())).hasGameEnd());
            }

            // then
            assertThat(hasGameEnd).containsExactly(false, false, false, false, true);
        }

        @Test
        void 탈락한_뒤에_맞히면_정답으로_알려주지만_점수와_생존_상태는_그대로다() {
            // given
            Room room = saveRoomWithTwoPlayers("4334");
            Long hostId = room.getHostId();
            Long gameId = gameService.startGame(room).gameId();
            Long guestId = findGuestId(room);
            playQuiz(room, gameId, Set.of(guestId));

            // when
            EndQuizOrGameEvent result = playQuiz(room, gameId, Set.of(hostId, guestId));

            // then
            assertThat(result.quizEndEvent().payload().players())
                    .filteredOn(player -> player.userId().equals(hostId))
                    .singleElement()
                    .satisfies(player -> {
                        assertThat(player.quizResult()).isEqualTo(QuizResult.CORRECT);
                        assertThat(player.status()).isEqualTo(GamePlayerStatus.DEAD);
                        assertThat(player.score()).isZero();
                    });
        }

        /**
         * 다음 퀴즈를 내고, 지정한 사람만 정답을, 나머지는 오답을 고른 뒤 끝낸다
         */
        private EndQuizOrGameEvent playQuiz(Room room, Long gameId, Set<Long> correctUserIds) {
            Long hostId = room.getHostId();
            Long quizId = gameService.startQuiz(hostId, room.getRoomId(), gameId).payload().quiz().quizId();
            int correctNumber = findCorrectNumber(gameId, quizId);
            int wrongNumber = correctNumber == 1 ? 2 : 1;
            playerRepository.findAllByRoomId(room.getRoomId()).stream()
                    .map(Player::getUserId)
                    .forEach(userId -> gameService.submitChoice(
                            userId, gameId, quizId, correctUserIds.contains(userId) ? correctNumber : wrongNumber));
            return gameService.endQuiz(hostId, room.getRoomId(), gameId, quizId);
        }
    }

    private int findCorrectNumber(Long gameId, Long quizId) {
        Long correctChoiceId = quizRepository.findById(quizId).orElseThrow().correctChoiceId();
        return quizChoiceNumberMappingRepository.findByGameIdAndQuizId(gameId, quizId)
                .orElseThrow()
                .getNumberToChoiceId().entrySet().stream()
                .filter(entry -> entry.getValue().equals(correctChoiceId))
                .findFirst()
                .orElseThrow()
                .getKey();
    }

    private Long findGuestId(Room room) {
        return playerRepository.findAllByRoomId(room.getRoomId()).stream()
                .map(Player::getUserId)
                .filter(userId -> !userId.equals(room.getHostId()))
                .findFirst()
                .orElseThrow();
    }

    private Room saveRoomWithTwoPlayers(String roomId) {
        User host = saveUser("two-players-host-session", "two-players-host");
        User guest = saveUser("two-players-guest-session", "two-players-guest");
        Room room = Room.create(roomId, "테스트 방", host.getUserId(), 6);
        roomRepository.save(room);
        playerRepository.create(activePlayer(host.getUserId(), roomId, host.getNickname()));
        playerRepository.create(activePlayer(guest.getUserId(), roomId, guest.getNickname()));
        return room;
    }
}
