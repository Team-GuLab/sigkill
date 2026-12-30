package com.gulab.sigkillserver.domain.game.model.quiz;

import java.util.List;

/**
 * @param confusingChoiceId 정답과 가장 헷갈리는 오답. 그럴듯한 오답이 없으면 null
 */
public record Quiz(
        long quizId,
        QuizCategory category,
        String question,
        String explanation,
        long correctChoiceId,
        Long confusingChoiceId,
        int difficulty,
        List<QuizChoice> choices
) {
    public Quiz {
        choices = List.copyOf(choices);
    }

    public boolean isCorrectChoice(long choiceId) {
        return correctChoiceId == choiceId;
    }
}
