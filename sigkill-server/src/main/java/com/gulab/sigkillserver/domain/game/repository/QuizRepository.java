package com.gulab.sigkillserver.domain.game.repository;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.game.exception.QuizErrorCode;
import com.gulab.sigkillserver.domain.game.model.quiz.Quiz;
import com.gulab.sigkillserver.domain.game.model.quiz.QuizCategory;
import com.gulab.sigkillserver.domain.game.model.quiz.QuizChoice;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Repository;

@Repository
public class QuizRepository {

    private static final String QUIZ_FILE_PATH = "quiz/quiz.json";
    private static final int INTRO_DIFFICULTY = 0;
    private final Map<Long, Quiz> quizzesById;

    public QuizRepository(
            ObjectMapper objectMapper,
            @Value("classpath:" + QUIZ_FILE_PATH) Resource quizResource
    ) {
        this.quizzesById = buildQuizzesById(loadQuizzes(objectMapper, quizResource));
    }

    /**
     * 주어진 분야에서 퀴즈를 무작위로 뽑아 난이도 순으로 반환. 안 낸 입문(0단계) 퀴즈가 있으면 하나는 꼭 넣는다
     *
     * @param askedQuizIds 이미 낸 퀴즈. 남은 퀴즈가 모자랄 때만 이 중에서 채운다
     */
    public List<Quiz> findByCategories(Set<QuizCategory> categories, int count, Set<Long> askedQuizIds) {
        List<Quiz> shuffled = quizzesById.values().stream()
                .filter(quiz -> categories.contains(quiz.category()))
                .collect(Collectors.toCollection(ArrayList::new));
        Collections.shuffle(shuffled);

        // 누구나 한 문제는 풀 수 있게, 안 낸 입문(0단계) 퀴즈가 있으면 하나는 꼭 뽑히도록 맨 앞에 둔다
        shuffled.stream()
                .filter(quiz -> quiz.difficulty() == INTRO_DIFFICULTY && !askedQuizIds.contains(quiz.quizId()))
                .findFirst()
                .ifPresent(introQuiz -> {
                    shuffled.remove(introQuiz);
                    shuffled.addFirst(introQuiz);
                });

        return shuffled.stream()
                // 안 낸 퀴즈(false)를 앞으로 보낸다. 안정 정렬이라 섞은 순서는 유지된다
                .sorted(Comparator.comparing((Quiz quiz) -> askedQuizIds.contains(quiz.quizId())))
                .limit(count)
                .sorted(Comparator.comparingInt(Quiz::difficulty).thenComparingLong(Quiz::quizId))
                .toList();
    }

    public Optional<Quiz> findById(long quizId) {
        return Optional.ofNullable(quizzesById.get(quizId));
    }

    public Quiz getOrThrow(long quizId) {
        return findById(quizId).orElseThrow(() -> new CustomException(QuizErrorCode.QUIZ_NOT_FOUND));
    }

    private Quiz[] loadQuizzes(ObjectMapper objectMapper, Resource quizResource) {
        try (InputStream inputStream = quizResource.getInputStream()) {
            Quiz[] quizzes = objectMapper.readValue(inputStream, Quiz[].class);
            if (quizzes == null) {
                throw new CustomException(QuizErrorCode.QUIZ_CATALOG_EMPTY);
            }
            return quizzes;
        } catch (IOException e) {
            throw new CustomException(QuizErrorCode.QUIZ_CATALOG_LOAD_FAILED);
        }
    }

    private Map<Long, Quiz> buildQuizzesById(Quiz[] quizzes) {
        Map<Long, Quiz> byId = new HashMap<>();

        for (Quiz quiz : quizzes) {
            validateQuiz(quiz);
            Quiz existingQuiz = byId.putIfAbsent(quiz.quizId(), quiz);
            if (existingQuiz != null) {
                throw new CustomException(QuizErrorCode.QUIZ_ID_DUPLICATED);
            }
        }

        return Map.copyOf(byId);
    }

    private void validateQuiz(Quiz quiz) {
        if (quiz == null) {
            throw new CustomException(QuizErrorCode.QUIZ_DATA_NULL);
        }

        if (quiz.category() == null) {
            throw new CustomException(QuizErrorCode.QUIZ_CATEGORY_INVALID);
        }

        if (quiz.choices() == null || quiz.choices().isEmpty()) {
            throw new CustomException(QuizErrorCode.QUIZ_CHOICES_INVALID);
        }

        long distinctChoiceCount = quiz.choices().stream()
                .map(QuizChoice::choiceId)
                .distinct()
                .count();

        if (distinctChoiceCount != quiz.choices().size()) {
            throw new CustomException(QuizErrorCode.QUIZ_CHOICE_ID_DUPLICATED);
        }

        boolean hasCorrectChoice = quiz.choices().stream()
                .anyMatch(choice -> choice.choiceId() == quiz.correctChoiceId());

        if (!hasCorrectChoice) {
            throw new CustomException(QuizErrorCode.QUIZ_CORRECT_CHOICE_INVALID);
        }

        Long confusingChoiceId = quiz.confusingChoiceId();
        boolean isConfusingChoiceValid = confusingChoiceId == null || quiz.choices().stream()
                .map(QuizChoice::choiceId)
                .anyMatch(choiceId -> choiceId.equals(confusingChoiceId) && !quiz.isCorrectChoice(choiceId));

        if (!isConfusingChoiceValid) {
            throw new CustomException(QuizErrorCode.QUIZ_CONFUSING_CHOICE_INVALID);
        }
    }
}
