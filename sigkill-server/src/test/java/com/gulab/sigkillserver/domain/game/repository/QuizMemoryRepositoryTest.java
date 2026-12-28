package com.gulab.sigkillserver.domain.game.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.game.exception.QuizErrorCode;
import com.gulab.sigkillserver.domain.game.model.quiz.Quiz;
import com.gulab.sigkillserver.domain.game.model.quiz.QuizCategory;
import com.gulab.sigkillserver.domain.game.model.quiz.QuizChoice;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;

class QuizMemoryRepositoryTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Nested
    class FindByCategoriesTests {

        @Test
        void 카테고리와_개수로_조회하면_랜덤_추출_후_난이도_오름차순_목록을_반환한다() {
            // given
            QuizMemoryRepository repository = createRepositoryWithDefaultResource();

            // when
            List<Quiz> quizzes = repository.findByCategories(QuizCategory.PLAYABLE, 5, Set.of());

            // then
            assertThat(quizzes).hasSize(5);
            assertThat(quizzes).allMatch(quiz -> quiz.category() != QuizCategory.TEST);
            assertThat(quizzes)
                    .extracting(Quiz::difficulty)
                    .isSorted();
        }

        @Test
        void 고른_분야의_퀴즈만_반환한다() {
            // given
            QuizMemoryRepository repository = createRepositoryWithDefaultResource();

            // when
            List<Quiz> quizzes = repository.findByCategories(
                    Set.of(QuizCategory.AI, QuizCategory.WEB), Integer.MAX_VALUE, Set.of());

            // then
            assertThat(quizzes)
                    .extracting(Quiz::category)
                    .containsOnly(QuizCategory.AI, QuizCategory.WEB);
        }

        @ParameterizedTest
        @MethodSource("playableCategories")
        void 분야마다_여러_판을_할_만큼_문제가_있다(QuizCategory category) {
            // given
            QuizMemoryRepository repository = createRepositoryWithDefaultResource();

            // when
            List<Quiz> quizzes = repository.findByCategories(Set.of(category), Integer.MAX_VALUE, Set.of());

            // then
            assertThat(quizzes).hasSizeGreaterThanOrEqualTo(20);
            assertThat(quizzes).filteredOn(quiz -> quiz.difficulty() == 0).hasSizeGreaterThanOrEqualTo(2);
        }

        private static Set<QuizCategory> playableCategories() {
            return QuizCategory.PLAYABLE;
        }

        @Test
        void 모든_문제는_10초_안에_읽을_수_있는_4지선다다() {
            // given
            QuizMemoryRepository repository = createRepositoryWithDefaultResource();

            // when
            List<Quiz> quizzes = repository.findByCategories(QuizCategory.PLAYABLE, Integer.MAX_VALUE, Set.of());

            // then
            assertThat(quizzes).extracting(Quiz::question).doesNotHaveDuplicates();
            assertThat(quizzes).allSatisfy(quiz -> {
                assertThat(quiz.question()).isNotBlank().hasSizeLessThanOrEqualTo(46);
                assertThat(quiz.explanation()).isNotBlank();
                assertThat(quiz.difficulty()).isBetween(0, 5);
                assertThat(quiz.choices()).hasSize(4).extracting(QuizChoice::text).doesNotHaveDuplicates()
                        .allSatisfy(text -> assertThat(text).isNotBlank().hasSizeLessThanOrEqualTo(30));
            });
            assertThat(quizzes.stream().flatMap(quiz -> quiz.choices().stream()))
                    .extracting(QuizChoice::choiceId).doesNotHaveDuplicates();
        }

        @Test
        void 가장_긴_보기를_찍어도_정답률이_우연보다_높지_않다() {
            // given
            QuizMemoryRepository repository = createRepositoryWithDefaultResource();
            List<Quiz> quizzes = repository.findByCategories(QuizCategory.PLAYABLE, Integer.MAX_VALUE, Set.of());

            // when
            long longestAnswerCount = quizzes.stream().filter(this::isAnswerLongest).count();

            // then
            assertThat(longestAnswerCount).isLessThanOrEqualTo(quizzes.size() / 4);
        }

        private boolean isAnswerLongest(Quiz quiz) {
            int answerLength = quiz.choices().stream()
                    .filter(choice -> choice.choiceId() == quiz.correctChoiceId())
                    .mapToInt(choice -> choice.text().length())
                    .findFirst()
                    .orElseThrow();
            return quiz.choices().stream()
                    .filter(choice -> choice.choiceId() != quiz.correctChoiceId())
                    .allMatch(choice -> choice.text().length() < answerLength);
        }

        @RepeatedTest(20)
        void 첫_퀴즈는_입문_퀴즈다() {
            // given
            QuizMemoryRepository repository = createRepositoryWithDefaultResource();

            // when
            List<Quiz> quizzes = repository.findByCategories(QuizCategory.PLAYABLE, 5, Set.of());

            // then
            assertThat(quizzes.getFirst().difficulty()).isZero();
        }

        @Test
        void 이미_낸_퀴즈는_빼고_뽑는다() {
            // given
            QuizMemoryRepository repository = createRepositoryWithDefaultResource();
            List<Long> allQuizIds = findAllQuizIds(repository);
            Set<Long> remainingQuizIds = Set.copyOf(allQuizIds.subList(0, 5));
            Set<Long> askedQuizIds = Set.copyOf(allQuizIds.subList(5, allQuizIds.size()));

            // when
            List<Quiz> quizzes = repository.findByCategories(QuizCategory.PLAYABLE, 5, askedQuizIds);

            // then
            assertThat(quizzes)
                    .extracting(Quiz::quizId)
                    .containsExactlyInAnyOrderElementsOf(remainingQuizIds);
        }

        @Test
        void 남은_퀴즈가_모자라면_남은_퀴즈를_모두_쓰고_이미_낸_퀴즈로_채운다() {
            // given
            QuizMemoryRepository repository = createRepositoryWithDefaultResource();
            List<Long> allQuizIds = findAllQuizIds(repository);
            List<Long> remainingQuizIds = allQuizIds.subList(0, 2);
            Set<Long> askedQuizIds = Set.copyOf(allQuizIds.subList(2, allQuizIds.size()));

            // when
            List<Quiz> quizzes = repository.findByCategories(QuizCategory.PLAYABLE, 5, askedQuizIds);

            // then
            assertThat(quizzes)
                    .hasSize(5)
                    .extracting(Quiz::quizId)
                    .doesNotHaveDuplicates()
                    .containsAll(remainingQuizIds);
        }

        @Test
        void count가_0이면_빈_목록을_반환한다() {
            // given
            QuizMemoryRepository repository = createRepositoryWithDefaultResource();

            // when
            List<Quiz> quizzes = repository.findByCategories(QuizCategory.PLAYABLE, 0, Set.of());

            // then
            assertThat(quizzes).isEmpty();
        }
    }

    @Nested
    class FindByIdTests {

        @Test
        void 존재하는_quizId로_조회하면_퀴즈를_반환한다() {
            // given
            QuizMemoryRepository repository = createRepositoryWithDefaultResource();

            // when
            var quiz = repository.findById(1L);

            // then
            assertThat(quiz).isPresent();
            assertThat(quiz.orElseThrow().quizId()).isEqualTo(1L);
            assertThat(quiz.orElseThrow().category()).isEqualTo(QuizCategory.NETWORK);
        }

        @Test
        void 존재하지_않는_quizId면_빈_Optional을_반환한다() {
            // given
            QuizMemoryRepository repository = createRepositoryWithDefaultResource();

            // when
            var quiz = repository.findById(99999L);

            // then
            assertThat(quiz).isEmpty();
        }
    }

    @Nested
    class LoadTests {

        @Test
        void 잘못된_json이면_시작시점에_실패한다() {
            // given
            Resource malformedResource = new ByteArrayResource("{invalid-json}".getBytes(StandardCharsets.UTF_8));

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> new QuizMemoryRepository(objectMapper, malformedResource),
                    QuizErrorCode.QUIZ_CATALOG_LOAD_FAILED.name()
            );
        }

        @ParameterizedTest
        @ValueSource(strings = {"", "\"category\": \"UNKNOWN\","})
        void 분야가_없거나_모르는_분야면_시작시점에_실패한다(String category) {
            // given
            Resource invalidCategoryResource = jsonResource("""
                    [
                      {
                        "quizId": 1,
                        %s
                        "question": "문제1",
                        "explanation": "해설1",
                        "correctChoiceId": 1,
                        "difficulty": 1,
                        "choices": [{ "choiceId": 1, "text": "선지1" }]
                      }
                    ]
                    """.formatted(category));

            // when then
            assertThatThrownBy(() -> new QuizMemoryRepository(objectMapper, invalidCategoryResource))
                    .isInstanceOf(CustomException.class);
        }

        @Test
        void 중복_quizId가_있으면_시작시점에_실패한다() {
            // given
            Resource duplicateQuizIdResource = jsonResource("""
                    [
                      {
                        "quizId": 1,
                        "category": "WEB",
                        "question": "문제1",
                        "explanation": "해설1",
                        "correctChoiceId": 1,
                        "difficulty": 1,
                        "choices": [{ "choiceId": 1, "text": "선지1" }]
                      },
                      {
                        "quizId": 1,
                        "category": "WEB",
                        "question": "문제2",
                        "explanation": "해설2",
                        "correctChoiceId": 1,
                        "difficulty": 1,
                        "choices": [{ "choiceId": 1, "text": "선지1" }]
                      }
                    ]
                    """);

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> new QuizMemoryRepository(objectMapper, duplicateQuizIdResource),
                    QuizErrorCode.QUIZ_ID_DUPLICATED.name()
            );
        }

        @Test
        void correctChoiceId가_choices에_없으면_시작시점에_실패한다() {
            // given
            Resource invalidCorrectChoiceResource = jsonResource("""
                    [
                      {
                        "quizId": 1,
                        "category": "WEB",
                        "question": "문제1",
                        "explanation": "해설1",
                        "correctChoiceId": 99,
                        "difficulty": 1,
                        "choices": [{ "choiceId": 1, "text": "선지1" }]
                      }
                    ]
                    """);

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> new QuizMemoryRepository(objectMapper, invalidCorrectChoiceResource),
                    QuizErrorCode.QUIZ_CORRECT_CHOICE_INVALID.name()
            );
        }

        @Test
        void confusingChoiceId가_정답과_같으면_시작시점에_실패한다() {
            // given
            Resource invalidConfusingChoiceResource = jsonResource("""
                    [
                      {
                        "quizId": 1,
                        "category": "WEB",
                        "question": "문제1",
                        "explanation": "해설1",
                        "correctChoiceId": 1,
                        "confusingChoiceId": 1,
                        "difficulty": 1,
                        "choices": [
                          { "choiceId": 1, "text": "선지1" },
                          { "choiceId": 2, "text": "선지2" }
                        ]
                      }
                    ]
                    """);

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> new QuizMemoryRepository(objectMapper, invalidConfusingChoiceResource),
                    QuizErrorCode.QUIZ_CONFUSING_CHOICE_INVALID.name()
            );
        }

        @Test
        void choiceId가_중복되면_시작시점에_실패한다() {
            // given
            Resource duplicateChoiceIdResource = jsonResource("""
                    [
                      {
                        "quizId": 1,
                        "category": "WEB",
                        "question": "문제1",
                        "explanation": "해설1",
                        "correctChoiceId": 1,
                        "difficulty": 1,
                        "choices": [
                          { "choiceId": 1, "text": "선지1" },
                          { "choiceId": 1, "text": "선지2" }
                        ]
                      }
                    ]
                    """);

            // when then
            assertThrowsCustomExceptionWithCode(
                    () -> new QuizMemoryRepository(objectMapper, duplicateChoiceIdResource),
                    QuizErrorCode.QUIZ_CHOICE_ID_DUPLICATED.name()
            );
        }
    }

    private void assertThrowsCustomExceptionWithCode(ThrowingCallable callable, String expectedCode) {
        assertThatThrownBy(callable)
                .isInstanceOf(CustomException.class)
                .satisfies(throwable -> assertThat(((CustomException) throwable)
                        .getErrorCode()
                        .getCode()).isEqualTo(expectedCode));
    }

    private QuizMemoryRepository createRepositoryWithDefaultResource() {
        return new QuizMemoryRepository(objectMapper, new ClassPathResource("quiz/quiz.json"));
    }

    private List<Long> findAllQuizIds(QuizMemoryRepository repository) {
        return repository.findByCategories(QuizCategory.PLAYABLE, Integer.MAX_VALUE, Set.of()).stream()
                .map(Quiz::quizId)
                .toList();
    }

    private Resource jsonResource(String json) {
        return new ByteArrayResource(json.getBytes(StandardCharsets.UTF_8));
    }
}
