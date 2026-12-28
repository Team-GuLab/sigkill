package com.gulab.sigkillserver.domain.game.service;

import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.game.constant.GameConstants;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.EndQuizOrGameEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameLoadEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameStartEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.QuizStartEvent;
import com.gulab.sigkillserver.domain.room.model.Room;
import com.gulab.sigkillserver.domain.room.repository.RoomRepository;
import java.time.Instant;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class GameFlowOrchestrator {

    private final GameService gameService;
    private final RoomRepository roomRepository;
    private final SimpMessagingTemplate messagingTemplate;
    @Qualifier("gameTaskScheduler")
    private final TaskScheduler gameTaskScheduler;
    private final ApplicationEventPublisher applicationEventPublisher;

    private final Set<Long> initialQuizStartTriggeredGames = ConcurrentHashMap.newKeySet();

    @EventListener
    public void onGameStarted(GameStartEvent event) {
        gameTaskScheduler.schedule(
                () -> handleLoadTimeout(event.gameId()),
                Instant.now().plusMillis(GameConstants.LOAD_TIMEOUT_MILLIS)
        );
    }

    private void handleLoadTimeout(Long gameId) {
        if (initialQuizStartTriggeredGames.contains(gameId)) {
            return;
        }
        try {
            GameLoadEvent gameLoadEvent = gameService.completeLoading(gameId);
            log.info("game.flow action=load-timeout, roomId={}, gameId={}", gameLoadEvent.roomId(), gameId);
            messagingTemplate.convertAndSend("/topic/game/" + gameId, gameLoadEvent);
            onAllPlayersLoaded(gameLoadEvent.roomId(), gameId);
        } catch (CustomException e) {
            log.warn("game.flow load-timeout skipped - gameId={}, code={}", gameId, e.getErrorCode().getCode());
        } catch (RuntimeException e) {
            log.error("game.flow load-timeout unexpected failure - gameId={}", gameId, e);
        }
    }

    public void onAllPlayersLoaded(String roomId, Long gameId) {
        if (!initialQuizStartTriggeredGames.add(gameId)) {
            log.debug("game.flow initial quiz-start already scheduled - roomId={}, gameId={}", roomId, gameId);
            return;
        }
        scheduleQuizStart(roomId, gameId, GameConstants.INITIAL_QUIZ_START_DELAY_MILLIS);
    }

    private void scheduleQuizStart(String roomId, Long gameId, long delayMillis) {
        gameTaskScheduler.schedule(
                () -> handleQuizStart(roomId, gameId),
                Instant.now().plusMillis(delayMillis)
        );
        log.debug("game.flow action=quiz-start-scheduled, roomId={}, roomTitle={}, gameId={}, delayMillis={}",
                roomId, resolveRoomTitle(roomId), gameId, delayMillis);
    }

    private void handleQuizStart(String roomId, Long gameId) {
        try {
            QuizStartEvent quizStartEvent = gameService.startQuiz(roomId, gameId);
            messagingTemplate.convertAndSend("/topic/game/" + gameId, quizStartEvent);
            applicationEventPublisher.publishEvent(quizStartEvent);
            scheduleQuizEnd(roomId, gameId, quizStartEvent.payload().quiz().quizId(),
                    quizStartEvent.payload().quiz().endTime());

            log.info("'{}' 방 퀴즈 시작됨 - action=quiz-started, roomId={}, gameId={}, quizId={}, quizOrder={}/{}",
                    resolveRoomTitle(roomId),
                    roomId,
                    gameId,
                    quizStartEvent.payload().quiz().quizId(),
                    quizStartEvent.payload().quiz().currentQuizIndex() + 1,
                    quizStartEvent.payload().quiz().totalQuizCount());
        } catch (CustomException e) {
            log.warn("'{}' 방 퀴즈 시작 실패 - action=quiz-start-failed, roomId={}, gameId={}, code={}, message={}",
                    resolveRoomTitle(roomId), roomId, gameId, e.getErrorCode().getCode(), e.getErrorCode().getMessage());
            initialQuizStartTriggeredGames.remove(gameId);
        } catch (RuntimeException e) {
            log.error("game.flow quiz-start unexpected failure - gameId={}", gameId, e);
            initialQuizStartTriggeredGames.remove(gameId);
        }
    }

    private void scheduleQuizEnd(String roomId, Long gameId, Long quizId, long quizEndAtMillis) {
        gameTaskScheduler.schedule(
                () -> handleQuizEnd(roomId, gameId, quizId),
                Instant.ofEpochMilli(quizEndAtMillis)
        );
        log.debug("game.flow action=quiz-end-scheduled, roomId={}, roomTitle={}, gameId={}, quizId={}, endAt={}",
                roomId, resolveRoomTitle(roomId), gameId, quizId, quizEndAtMillis);
    }

    private void handleQuizEnd(String roomId, Long gameId, Long quizId) {
        try {
            EndQuizOrGameEvent endQuizOrGameEvent = gameService.endQuiz(roomId, gameId, quizId);
            messagingTemplate.convertAndSend("/topic/game/" + gameId, endQuizOrGameEvent.quizEndEvent());
            log.info("'{}' 방 퀴즈 종료됨 - action=quiz-ended, roomId={}, gameId={}, quizId={}",
                    resolveRoomTitle(roomId), roomId, gameId, quizId);

            if (endQuizOrGameEvent.hasGameEnd()) {
                messagingTemplate.convertAndSend("/topic/game/" + gameId, endQuizOrGameEvent.gameEndEvent());
                applicationEventPublisher.publishEvent(endQuizOrGameEvent.gameEndEvent());
                initialQuizStartTriggeredGames.remove(gameId);
                log.info("'{}' 방 게임 종료됨 - action=game-ended, roomId={}, gameId={}, quizId={}, reason={}",
                        resolveRoomTitle(roomId),
                        roomId,
                        gameId,
                        quizId,
                        endQuizOrGameEvent.gameEndEvent().payload().reason());
                return;
            }

            scheduleQuizStart(roomId, gameId, GameConstants.NEXT_QUIZ_START_DELAY_MILLIS);
            log.debug("game.flow action=next-quiz-scheduled, roomId={}, roomTitle={}, gameId={}, quizId={}",
                    roomId, resolveRoomTitle(roomId), gameId, quizId);
        } catch (CustomException e) {
            log.warn("'{}' 방 퀴즈 종료 실패 - action=quiz-end-failed, roomId={}, gameId={}, quizId={}, code={}, message={}",
                    resolveRoomTitle(roomId),
                    roomId,
                    gameId,
                    quizId,
                    e.getErrorCode().getCode(),
                    e.getErrorCode().getMessage());
        } catch (RuntimeException e) {
            log.error("game.flow quiz-end unexpected failure - gameId={}, quizId={}", gameId, quizId, e);
        }
    }

    private String resolveRoomTitle(String roomId) {
        return roomRepository.findById(roomId)
                .map(Room::getRoomTitle)
                .orElse("알 수 없는");
    }
}
