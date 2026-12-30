package com.gulab.sigkillserver.domain.game.model;

import static com.gulab.sigkillserver.domain.game.exception.QuizErrorCode.QUIZ_CHOICE_NUMBER_MAPPING_NOT_FOUND;
import static com.gulab.sigkillserver.domain.game.exception.QuizErrorCode.QUIZ_INDEX_OUT_OF_BOUNDS;

import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.game.constant.GameConstants;
import com.gulab.sigkillserver.domain.game.model.quiz.QuizChoiceNumberMapping;
import java.util.List;
import lombok.Getter;
import lombok.With;

@Getter
public class Game {
    @With
    private final Long gameId;
    private final String roomId;

    private final List<Long> quizIds;
    private Integer currentQuizIndex;
    private Long quizStartTime;
    /**
     * 진행 중인 퀴즈의 선택지 번호. 퀴즈가 끝나면 비운다. 봇은 락 밖에서 읽는다
     */
    private volatile QuizChoiceNumberMapping choiceNumberMapping;

    private Game(Long gameId, String roomId, List<Long> quizIds, int currentQuizIndex,
                 Long quizStartTime, QuizChoiceNumberMapping choiceNumberMapping) {
        this.gameId = gameId;
        this.roomId = roomId;
        this.quizIds = List.copyOf(quizIds);
        this.currentQuizIndex = currentQuizIndex;
        this.quizStartTime = quizStartTime;
        this.choiceNumberMapping = choiceNumberMapping;
    }

    public static Game create(String roomId, List<Long> quizIds) {
        return new Game(null, roomId, quizIds, -1, null, null);
    }

    public boolean isQuizIndexOutOfBounds() {
        return currentQuizIndex < 0 || currentQuizIndex >= quizIds.size();
    }

    public boolean isLastQuiz() {
        return currentQuizIndex >= quizIds.size() - 1;
    }

    public long startNextQuiz(long quizStartTime) {
        if (isLastQuiz()) {
            throw new CustomException(QUIZ_INDEX_OUT_OF_BOUNDS);
        }

        this.currentQuizIndex++;
        this.quizStartTime = quizStartTime;
        return quizIds.get(currentQuizIndex);
    }

    public void assignChoiceNumbers(QuizChoiceNumberMapping choiceNumberMapping) {
        this.choiceNumberMapping = choiceNumberMapping;
    }

    /**
     * 첫 퀴즈가 나왔는지 여부
     */
    public boolean hasStarted() {
        return currentQuizIndex >= 0;
    }

    /**
     * 지금 답을 고를 수 있는 퀴즈가 있는지 여부
     */
    public boolean isQuizActive() {
        return choiceNumberMapping != null;
    }

    public long getQuizEndTime() {
        return quizStartTime + GameConstants.QUIZ_COUNTDOWN_MILLIS;
    }

    public void endQuiz() {
        this.choiceNumberMapping = null;
    }

    public QuizChoiceNumberMapping getChoiceNumberMappingOrThrow() {
        QuizChoiceNumberMapping mapping = choiceNumberMapping;
        if (mapping == null) {
            throw new CustomException(QUIZ_CHOICE_NUMBER_MAPPING_NOT_FOUND);
        }
        return mapping;
    }

    public long getCurrentQuizId() {
        if (isQuizIndexOutOfBounds()) {
            throw new CustomException(QUIZ_INDEX_OUT_OF_BOUNDS);
        }
        return quizIds.get(currentQuizIndex);
    }

    public int getTotalQuizCount() {
        return quizIds.size();
    }

    public boolean hasExceededDeadline(long submitTime) {
        return submitTime > getQuizEndTime() + GameConstants.QUIZ_ANSWER_ALLOWANCE_MILLIS;
    }
}
