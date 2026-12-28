package com.gulab.sigkillserver.domain.game.repository;

import com.gulab.sigkillserver.domain.game.model.quiz.Quiz;
import com.gulab.sigkillserver.domain.game.model.quiz.QuizCategory;
import java.util.List;
import java.util.Optional;
import java.util.Set;

public interface QuizRepository {
    /**
     * 주어진 분야에서 퀴즈를 무작위로 뽑아 난이도 순으로 반환. 안 낸 입문(0단계) 퀴즈가 있으면 하나는 꼭 넣는다
     *
     * @param askedQuizIds 이미 낸 퀴즈. 남은 퀴즈가 모자랄 때만 이 중에서 채운다
     */
    List<Quiz> findByCategories(Set<QuizCategory> categories, int count, Set<Long> askedQuizIds);

    Optional<Quiz> findById(long quizId);
}
