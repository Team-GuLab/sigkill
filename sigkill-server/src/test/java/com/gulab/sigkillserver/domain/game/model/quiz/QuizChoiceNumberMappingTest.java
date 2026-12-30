package com.gulab.sigkillserver.domain.game.model.quiz;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

class QuizChoiceNumberMappingTest {

    @Test
    void 번호와_선택지_ID로_서로를_찾는다() {
        QuizChoiceNumberMapping mapping = QuizChoiceNumberMapping.create(Map.of(1, 99L, 2, 77L));

        assertThat(mapping.findChoiceIdByNumber(2)).contains(77L);
        assertThat(mapping.findNumberByChoiceId(77L)).contains(2);
        assertThat(mapping.findChoiceIdByNumber(999)).isEmpty();
    }

    @Test
    void 외부_map_변경이_내부_매핑에_영향을_주지_않는다() {
        Map<Integer, Long> source = new HashMap<>(Map.of(1, 11L, 2, 12L));
        QuizChoiceNumberMapping mapping = QuizChoiceNumberMapping.create(source);

        source.put(3, 13L);

        assertThat(mapping.getNumberToChoiceId()).hasSize(2).doesNotContainKey(3);
    }

    @Test
    void 빈_map으로_생성하면_예외가_발생한다() {
        assertThatThrownBy(() -> QuizChoiceNumberMapping.create(Map.of()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("numberToChoiceId");
    }
}
