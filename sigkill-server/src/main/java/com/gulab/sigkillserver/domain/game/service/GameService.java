package com.gulab.sigkillserver.domain.game.service;

import static com.gulab.sigkillserver.domain.game.constant.GameConstants.TEST_CATEGORY_ID;
import static com.gulab.sigkillserver.domain.game.exception.GameErrorCode.GAME_IN_PROGRESS;
import static com.gulab.sigkillserver.domain.game.exception.GameErrorCode.GAME_NOT_FOUND;
import static com.gulab.sigkillserver.domain.game.exception.GameErrorCode.GAME_PLAYER_NOT_FOUND;
import static com.gulab.sigkillserver.domain.game.exception.GameErrorCode.SUBMIT_CHOICE_IS_AFTER_DEADLINE;
import static com.gulab.sigkillserver.domain.game.exception.GameErrorCode.SUBMIT_CHOICE_NOT_CURRENT_QUIZ;
import static com.gulab.sigkillserver.domain.game.exception.QuizErrorCode.QUIZ_CHOICE_NUMBER_MAPPING_ERROR;
import static com.gulab.sigkillserver.domain.game.exception.QuizErrorCode.QUIZ_CHOICE_NUMBER_MAPPING_NOT_FOUND;
import static com.gulab.sigkillserver.domain.game.exception.QuizErrorCode.QUIZ_INDEX_OUT_OF_BOUNDS;
import static com.gulab.sigkillserver.domain.game.exception.QuizErrorCode.QUIZ_NOT_FOUND;
import static com.gulab.sigkillserver.domain.room.constant.RoomConstants.MAX_ROOM_NUMBER;
import static com.gulab.sigkillserver.domain.room.constant.RoomConstants.MIN_ROOM_NUMBER;
import static com.gulab.sigkillserver.domain.room.exception.PlayerErrorCode.PLAYER_NOT_IN_ANY_ROOM;
import static com.gulab.sigkillserver.domain.room.exception.PlayerErrorCode.PLAYER_NOT_IN_ROOM;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ROOM_ALREADY_STARTED;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ROOM_NOT_FOUND;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ROOM_NOT_STARTED;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ROOM_NUMBER_ERROR;
import static com.gulab.sigkillserver.domain.user.exception.UserErrorCode.USER_NOT_FOUND;

import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.game.constant.GameConstants;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.ChoiceSubmitEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.EndQuizOrGameEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameEndEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameLoadEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameStartEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.QuizStartEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.shared.GameEndReason;
import com.gulab.sigkillserver.domain.game.dto.stomp.shared.GameRankingInfo;
import com.gulab.sigkillserver.domain.game.dto.stomp.shared.QuizChoiceInfo;
import com.gulab.sigkillserver.domain.game.dto.stomp.shared.QuizEndPlayerInfo;
import com.gulab.sigkillserver.domain.game.dto.stomp.shared.QuizResult;
import com.gulab.sigkillserver.domain.game.model.Game;
import com.gulab.sigkillserver.domain.game.model.GamePlayer;
import com.gulab.sigkillserver.domain.game.model.SelectedChoice;
import com.gulab.sigkillserver.domain.game.model.quiz.Quiz;
import com.gulab.sigkillserver.domain.game.model.quiz.QuizChoice;
import com.gulab.sigkillserver.domain.game.model.quiz.QuizChoiceNumberMapping;
import com.gulab.sigkillserver.domain.game.repository.GamePlayerRepository;
import com.gulab.sigkillserver.domain.game.repository.GameRepository;
import com.gulab.sigkillserver.domain.game.repository.QuizChoiceNumberMappingRepository;
import com.gulab.sigkillserver.domain.game.repository.QuizRepository;
import com.gulab.sigkillserver.domain.game.repository.SelectedChoiceRepository;
import com.gulab.sigkillserver.domain.lock.RoomLockManager;
import com.gulab.sigkillserver.domain.room.model.Player;
import com.gulab.sigkillserver.domain.room.model.Room;
import com.gulab.sigkillserver.domain.room.repository.PlayerRepository;
import com.gulab.sigkillserver.domain.room.repository.RoomRepository;
import com.gulab.sigkillserver.domain.room.service.RoomClosingStateManager;
import com.gulab.sigkillserver.domain.user.model.User;
import com.gulab.sigkillserver.domain.user.repository.UserRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class GameService {

    private final UserRepository userRepository;
    private final GameRepository gameRepository;
    private final QuizRepository quizRepository;
    private final PlayerRepository playerRepository;
    private final RoomRepository roomRepository;
    private final SelectedChoiceRepository selectedChoiceRepository;
    private final QuizChoiceNumberMappingRepository quizChoiceNumberMappingRepository;
    private final GamePlayerRepository gamePlayerRepository;
    private final GameEventBuilder gameEventBuilder;
    private final RoomLockManager roomLockManager;

    /**
     * 게임 시작. RoomService 에서 호출
     */
    public GameStartEvent startGame(Room room) {
        return roomLockManager.executeWithLock(room.getRoomId(), () -> {
            Room lockedRoom = getRoomOrThrow(room.getRoomId());

            // 검증
            validateGameNotInProgress(lockedRoom);

            String quizCategoryId = GameConstants.DEFAULT_CATEGORY_ID;
            if (lockedRoom.getRoomTitle().startsWith(GameConstants.TEST_ROOM_TITLE_PREFIX)) {
                quizCategoryId = TEST_CATEGORY_ID;
            }

            // 퀴즈 정보 가져오기
            List<Long> quizIds = pickQuizIds(lockedRoom, quizCategoryId);

            // Game 객체 생성
            Game game = Game.create(lockedRoom.getRoomId(), quizIds);
            game = gameRepository.save(game);

            // Player 객체 생성
            List<Player> players = playerRepository.findAllByRoomId(lockedRoom.getRoomId()).stream()
                    .filter(Player::isActive)
                    .toList();
            for (Player p : players) {
                GamePlayer gp = GamePlayer.create(p.getUserId(), game.getGameId(), p.getNickname());
                gamePlayerRepository.save(gp);
            }

            // 게임 시작
            lockedRoom.startGame();

            return gameEventBuilder.toGameStartEvent(lockedRoom, game, players);
        });
    }

    /**
     * 게임 로드. 클라이언트에서 호출
     */
    public GameLoadEvent loadGame(Long userId, Long gameId) {
        Game game = getGameOrThrow(gameId);
        return roomLockManager.executeWithLock(game.getRoomId(), () -> {
            // 검증
            Game latestGame = getGameOrThrow(gameId);
            String roomId = latestGame.getRoomId();
            getPlayerInRoomOrThrow(userId, roomId);
            Room room = getRoomOrThrow(roomId);
            validateGameInProgress(room, latestGame);

            List<GamePlayer> gamePlayers = pruneDepartedGamePlayers(
                    roomId,
                    latestGame.getGameId(),
                    gamePlayerRepository.getByGameId(gameId)
            );
            gamePlayers.stream().filter(gp -> userId.equals(gp.getUserId()))
                    .findFirst()
                    .orElseThrow(() -> new CustomException(GAME_PLAYER_NOT_FOUND))
                    .markAsLoaded();

            // 게임 정보 반환
            return gameEventBuilder.toGameLoadEvent(room, latestGame, gamePlayers);
        });
    }

    /**
     * 아직 로딩하지 못한 플레이어를 기다리지 않고 로딩을 끝낸다. 서버에서 호출
     */
    public GameLoadEvent completeLoading(Long gameId) {
        Game game = getGameOrThrow(gameId);
        return roomLockManager.executeWithLock(game.getRoomId(), () -> {
            // 검증
            Game latestGame = getGameOrThrow(gameId);
            Room room = getRoomOrThrow(latestGame.getRoomId());
            validateGameInProgress(room, latestGame);

            List<GamePlayer> gamePlayers = pruneDepartedGamePlayers(
                    room.getRoomId(),
                    gameId,
                    gamePlayerRepository.getByGameId(gameId)
            );
            gamePlayers.forEach(GamePlayer::markAsLoaded);
            return gameEventBuilder.toGameLoadEvent(room, latestGame, gamePlayers);
        });
    }

    /**
     * 게임 중 다음 퀴즈 시작. 클라이언트에서 호출
     */
    public QuizStartEvent startQuiz(Long userId, String roomId, Long gameId) {
        validateRoomId(roomId);
        return roomLockManager.executeWithLock(roomId, () -> {
            // 검증
            getPlayerInRoomOrThrow(userId, roomId);
            Room room = getRoomOrThrow(roomId);
            Game game = getGameOrThrow(gameId);
            validateGameInProgress(room, game);

            if (isLastQuiz(game)) {
                throw new CustomException(QUIZ_INDEX_OUT_OF_BOUNDS);
            }

            // 퀴즈 시작
            long quizStartTime = Instant.now().toEpochMilli();
            long quizId = game.startNextQuiz(quizStartTime);
            Quiz quiz = getQuizOrThrow(quizId);

            // 퀴즈 정보 불러오기 및 퀴즈 선택지 ID - 번호 매핑 정보 생성
            List<QuizChoice> shuffled = new ArrayList<>(quiz.choices());
            Collections.shuffle(shuffled);
            Map<Integer, Long> numberToChoiceId = new LinkedHashMap<>();
            List<QuizChoiceInfo> quizChoiceInfos = new ArrayList<>();

            for (int i = 0; i < shuffled.size(); i++) {
                int number = i + 1;
                QuizChoice c = shuffled.get(i);
                numberToChoiceId.put(number, c.choiceId());
                quizChoiceInfos.add(new QuizChoiceInfo(number, c.text()));
            }

            // 퀴즈 선택지 ID - 번호 매핑 정보 저장
            quizChoiceNumberMappingRepository.save(
                    QuizChoiceNumberMapping.create(gameId, quizId, numberToChoiceId)
            );

            return gameEventBuilder.toQuizStartEvent(room, game, quiz, quizStartTime, quizChoiceInfos);
        });
    }

    /**
     * 퀴즈에 대한 선택지 제출. 클라이언트에서 호출
     */
    public ChoiceSubmitEvent submitChoice(Long userId, Long gameId, Long quizId, Integer choiceNumber) {
        Game game = getGameOrThrow(gameId);
        return roomLockManager.executeWithLock(game.getRoomId(), () -> {
            // 시간 측정
            long submitTime = Instant.now().toEpochMilli();

            // 검증
            Game latestGame = getGameOrThrow(gameId);
            String roomId = latestGame.getRoomId();
            Player player = getPlayerInRoomOrThrow(userId, roomId);
            Room room = getRoomOrThrow(roomId);
            validateGameInProgress(room, latestGame);
            validateSubmitChoiceIsForCurrentQuiz(latestGame, quizId);
            validateDeadline(latestGame, submitTime);

            // 선택지 번호 -> 선택지 ID 변환
            long choiceId = getChoiceIdFromNumber(gameId, quizId, choiceNumber);
            Quiz quiz = getQuizOrThrow(quizId);

            // 선택 정보 덮어쓰기
            SelectedChoice selectedChoice = SelectedChoice.create(gameId, quizId, userId, choiceId, submitTime);
            selectedChoiceRepository.save(selectedChoice);
            return gameEventBuilder.toChoiceSubmitEvent(room, latestGame, quiz, player, choiceNumber, submitTime);
        });
    }

    private void validateDeadline(Game game, long submitTime) {
        if (game.hasExceededDeadline(submitTime)) {
            throw new CustomException(SUBMIT_CHOICE_IS_AFTER_DEADLINE);
        }
    }

    private long getChoiceIdFromNumber(Long gameId, Long quizId, Integer choiceNumber) {
        return quizChoiceNumberMappingRepository.findByGameIdAndQuizId(gameId, quizId)
                .orElseThrow(() -> new CustomException(QUIZ_CHOICE_NUMBER_MAPPING_NOT_FOUND))
                .findChoiceIdByNumber(choiceNumber)
                .orElseThrow(() -> new CustomException(QUIZ_CHOICE_NUMBER_MAPPING_ERROR));
    }

    private int getChoiceNumberFromId(Long gameId, Long quizId, Long choiceId) {
        return quizChoiceNumberMappingRepository.findByGameIdAndQuizId(gameId, quizId)
                .orElseThrow(() -> new CustomException(QUIZ_CHOICE_NUMBER_MAPPING_NOT_FOUND))
                .getNumberToChoiceId()
                .entrySet()
                .stream()
                .filter(entry -> entry.getValue().equals(choiceId))
                .map(Map.Entry::getKey)
                .findFirst()
                .orElseThrow(() -> new CustomException(QUIZ_CHOICE_NUMBER_MAPPING_ERROR));
    }

    private void validateSubmitChoiceIsForCurrentQuiz(Game game, Long quizId) {
        if (game.getCurrentQuizId() != quizId) {
            throw new CustomException(SUBMIT_CHOICE_NOT_CURRENT_QUIZ);
        }
    }

    private QuizResult resolveQuizResult(SelectedChoice selectedChoice, long correctChoiceId) {
        if (selectedChoice == null) {
            return QuizResult.NO_SUBMISSION;
        }
        return selectedChoice.choiceId() == correctChoiceId
                ? QuizResult.CORRECT
                : QuizResult.WRONG;
    }

    /**
     * 퀴즈 종료. 서버 에서 호출
     */
    public EndQuizOrGameEvent endQuiz(Long userId, String roomId, Long gameId, Long quizId) {
        validateRoomId(roomId);
        return roomLockManager.executeWithLock(roomId, () -> {
            // 검증
            Player player = getPlayerInRoomOrThrow(userId, roomId);
            Room room = getRoomOrThrow(roomId);
            Game game = getGameOrThrow(gameId);
            validateGameInProgress(room, game);
            validateSubmitChoiceIsForCurrentQuiz(game, quizId);
            Quiz quiz = getQuizOrThrow(quizId);

            // 정답 번호 가져오기
            long correctChoiceId = quiz.correctChoiceId();
            int correctChoiceNumber = getChoiceNumberFromId(gameId, quizId, quiz.correctChoiceId());

            // 선택 정보 가져오기
            List<SelectedChoice> selectedChoices = selectedChoiceRepository.findByGameIdAndQuizId(gameId, quizId);
            Map<Long, SelectedChoice> userIdToSelectedChoice = selectedChoices.stream()
                    .collect(Collectors.toMap(
                            SelectedChoice::userId,
                            Function.identity()
                    ));

            // GamePlayer 객체 가져오기
            List<GamePlayer> gamePlayers = gamePlayerRepository.getByGameId(gameId);

            List<QuizEndPlayerInfo> quizAnswerInfoList = new ArrayList<>();

            // 정답 판별, 점수 계산
            for (GamePlayer gp : gamePlayers) {
                SelectedChoice selectedChoice = userIdToSelectedChoice.get(gp.getUserId());
                QuizResult quizResult = resolveQuizResult(selectedChoice, correctChoiceId);

                // 탈락한 사람도 계속 풀고 결과를 받지만, 순위를 정하는 점수는 오르지 않는다
                if (gp.isAlive()) {
                    if (quizResult == QuizResult.CORRECT) {
                        gp.addScore(1);
                    } else {
                        gp.kill();
                    }
                }

                quizAnswerInfoList.add(gameEventBuilder.toQuizEndPlayerInfo(gp, quizResult));
            }

            long quizEndedAt = Instant.now().toEpochMilli();
            var quizEndEvent = gameEventBuilder.toQuizEndEvent(
                    room,
                    game,
                    quiz,
                    quizAnswerInfoList,
                    correctChoiceNumber,
                    quizEndedAt
            );

            // 게임 종료 판별
            GameEndEvent gameEndEvent = null;
            if (isLastQuiz(game)) {
                gameEndEvent = endGame(player.getUserId(), room.getRoomId(), game.getGameId());
            }

            // 선지 제출 정보 삭제
            selectedChoiceRepository.deleteByGameIdAndQuizId(gameId, quizId);
            quizChoiceNumberMappingRepository.deleteByGameIdAndQuizId(gameId, quizId);

            // 결과 반환
            return new EndQuizOrGameEvent(quizEndEvent, gameEndEvent);
        });
    }

    /**
     * 게임 종료. 서버 에서 호출
     */
    public GameEndEvent endGame(Long userId, String roomId, Long gameId) {
        validateRoomId(roomId);
        return roomLockManager.executeWithLock(roomId, () -> {
            // 검증
            getPlayerInRoomOrThrow(userId, roomId);
            Room room = getRoomOrThrow(roomId);
            Game game = getGameOrThrow(gameId);
            validateGameInProgress(room, game);

            if (!isLastQuiz(game)) {
                throw new CustomException(GAME_IN_PROGRESS);
            }

            // 게임 결과 확인
            List<GamePlayer> gamePlayers = gamePlayerRepository.getByGameId(gameId);
            GameEndReason reason = determineGameEndReason(gamePlayers);
            List<GameRankingInfo> rankings = gameEventBuilder.buildRankings(gamePlayers);
            long occurredAt = Instant.now().toEpochMilli();
            GameEndEvent gameEndEvent = gameEventBuilder.toGameEndEvent(room, game, reason, rankings, occurredAt);

            // 데이터 정리 - 게임플레이어, 게임, 퀴즈 선택지 매핑, 제출한 선지 정보 등
            room.endGame();
            selectedChoiceRepository.deleteByGameId(gameId);
            quizChoiceNumberMappingRepository.deleteByGameId(gameId);
            gamePlayerRepository.deleteByGameId(gameId);
            gameRepository.deleteById(gameId);

            // player 모두 준비 해제
            playerRepository.findAllByRoomId(roomId).forEach(Player::unready);
            RoomClosingStateManager.updateClosingState(room, playerRepository, userRepository);

            return gameEndEvent;
        });
    }

    /**
     * 이 방에서 아직 내지 않은 퀴즈를 뽑는다. 남은 퀴즈가 모자라면 기록을 비우고 처음부터 다시 돈다
     */
    private List<Long> pickQuizIds(Room room, String categoryId) {
        Set<Long> askedQuizIds = room.getAskedQuizIds();
        List<Long> quizIds = quizRepository.findByCategoryId(categoryId, GameConstants.QUIZ_COUNT, askedQuizIds)
                .stream()
                .map(Quiz::quizId)
                .toList();

        if (quizIds.stream().anyMatch(askedQuizIds::contains)) {
            room.clearAskedQuizzes();
        }
        room.addAskedQuizzes(quizIds);
        return quizIds;
    }

    private boolean isLastQuiz(Game game) {
        return game.getCurrentQuizIndex() >= game.getTotalQuizCount() - 1;
    }

    private GameEndReason determineGameEndReason(List<GamePlayer> gamePlayers) {
        long aliveCount = gamePlayers.stream()
                .filter(GamePlayer::isAlive)
                .count();

        if (aliveCount == 0) {
            return GameEndReason.ALL_DEAD;
        }
        if (aliveCount == 1) {
            return GameEndReason.ONE_SURVIVOR;
        }
        return GameEndReason.QUIZ_EXHAUSTED;
    }

    private void validateRoomId(String roomId) {
        int roomIdInt;
        try {
            roomIdInt = Integer.parseInt(roomId);
        } catch (NumberFormatException e) {
            throw new CustomException(ROOM_NUMBER_ERROR);
        }
        if (roomIdInt < MIN_ROOM_NUMBER || roomIdInt > MAX_ROOM_NUMBER) {
            throw new CustomException(ROOM_NUMBER_ERROR);
        }
    }

    private Player getPlayerInRoomOrThrow(Long userId, String roomId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new CustomException(USER_NOT_FOUND));
        Player player = playerRepository.findById(user.getUserId())
                .orElseThrow(() -> new CustomException(PLAYER_NOT_IN_ANY_ROOM));

        if (!player.getRoomId().equals(roomId)) {
            throw new CustomException(PLAYER_NOT_IN_ROOM);
        }

        return player;
    }

    private Room getRoomOrThrow(String roomId) {
        return roomRepository.findById(roomId)
                .orElseThrow(() -> new CustomException(ROOM_NOT_FOUND));
    }

    private List<GamePlayer> pruneDepartedGamePlayers(String roomId, Long gameId, List<GamePlayer> gamePlayers) {
        Set<Long> currentPlayerIds = new HashSet<>();
        playerRepository.findAllByRoomId(roomId).stream()
                .map(Player::getUserId)
                .forEach(currentPlayerIds::add);

        gamePlayers.stream()
                .map(GamePlayer::getUserId)
                .filter(gamePlayerUserId -> !currentPlayerIds.contains(gamePlayerUserId))
                .forEach(gamePlayerUserId -> gamePlayerRepository.deleteByGameIdAndUserId(gameId, gamePlayerUserId));

        return gamePlayers.stream()
                .filter(gamePlayer -> currentPlayerIds.contains(gamePlayer.getUserId()))
                .toList();
    }

    private Game getGameOrThrow(Long gameId) {
        return gameRepository.findById(gameId)
                .orElseThrow(() -> new CustomException(GAME_NOT_FOUND));
    }

    private Quiz getQuizOrThrow(Long quizId) {
        return quizRepository.findById(quizId).orElseThrow(() -> new CustomException(QUIZ_NOT_FOUND));
    }

    private void validateGameInProgress(Room room, Game game) {
        if (!room.isInGame()) {
            throw new CustomException(ROOM_NOT_STARTED);
        }

        if (!game.getRoomId().equals(room.getRoomId())) {
            throw new CustomException(GAME_NOT_FOUND);
        }
    }

    private void validateGameNotInProgress(Room room) {
        if (room.isInGame()) {
            throw new CustomException(ROOM_ALREADY_STARTED);
        }
    }
}
