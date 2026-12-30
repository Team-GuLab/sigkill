package com.gulab.sigkillserver.domain.game.model.quiz;

import java.util.Map;
import java.util.Optional;
import lombok.Getter;

@Getter
public class QuizChoiceNumberMapping {

    private final Map<Integer, Long> numberToChoiceId;

    private QuizChoiceNumberMapping(Map<Integer, Long> numberToChoiceId) {
        this.numberToChoiceId = Map.copyOf(numberToChoiceId);
    }

    public static QuizChoiceNumberMapping create(Map<Integer, Long> numberToChoiceId) {
        if (numberToChoiceId == null || numberToChoiceId.isEmpty()) {
            throw new IllegalArgumentException("numberToChoiceId must not be null or empty");
        }
        return new QuizChoiceNumberMapping(numberToChoiceId);
    }

    public Optional<Long> findChoiceIdByNumber(int choiceNumber) {
        return Optional.ofNullable(numberToChoiceId.get(choiceNumber));
    }

    public Optional<Integer> findNumberByChoiceId(long choiceId) {
        return numberToChoiceId.entrySet().stream()
                .filter(entry -> entry.getValue() == choiceId)
                .map(Map.Entry::getKey)
                .findFirst();
    }
}
