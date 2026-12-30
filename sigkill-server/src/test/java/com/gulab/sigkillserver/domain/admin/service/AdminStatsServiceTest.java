package com.gulab.sigkillserver.domain.admin.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;

import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse;
import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse.Daily;
import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse.Feedback;
import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse.Summary;
import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse.Visitor;
import com.gulab.sigkillserver.domain.analytics.model.Event;
import com.gulab.sigkillserver.domain.analytics.model.EventType;
import com.gulab.sigkillserver.domain.analytics.service.EventLog;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AdminStatsServiceTest {

    private static final String DEVELOPER = "developer";
    private static final Instant NOW = Instant.parse("2026-12-28T03:00:00Z");

    private final List<Event> events = new ArrayList<>();
    private final EventLog eventLog = mock(EventLog.class);
    private final AdminStatsService service = new AdminStatsService(eventLog);

    @BeforeEach
    void setup() {
        doAnswer(invocation -> {
            events.forEach(invocation.getArgument(0));
            return null;
        }).when(eventLog).forEach(any());
    }

    @Test
    void 첫_판_완료와_재시작을_사람_수로_센다() {
        // given
        visit("구경만", "1.1.1.1");
        add(EventType.GAME_START, "첫 판에서 나감", Map.of("gameId", "1"));
        add(EventType.GAME_START, "첫 판만", Map.of("gameId", "1"));
        add(EventType.GAME_COMPLETE, "첫 판만", Map.of("gameId", "1"));
        add(EventType.GAME_START, "한 판 더", Map.of("gameId", "2"));
        add(EventType.GAME_COMPLETE, "한 판 더", Map.of("gameId", "2"));
        add(EventType.GAME_START, "한 판 더", Map.of("gameId", "3"));
        // 첫 판은 나가고 두 번째 판만 끝까지 한 사람은 첫 판 완료가 아니다
        add(EventType.GAME_START, "두 번째만 완료", Map.of("gameId", "4"));
        add(EventType.GAME_START, "두 번째만 완료", Map.of("gameId", "5"));
        add(EventType.GAME_COMPLETE, "두 번째만 완료", Map.of("gameId", "5"));

        // when & then
        assertThat(service.getStats(false).summary()).isEqualTo(new Summary(5, 4, 2, 1, 5));
    }

    @Test
    void 개발자로_표시하면_표시하기_전_기록까지_빠진다() {
        // given
        visit(DEVELOPER, "1.1.1.1");
        add(EventType.GAME_START, DEVELOPER, Map.of("gameId", "1"));
        visit("같은 집", "1.1.1.1");
        visit("다른 집", "2.2.2.2");
        mark(DEVELOPER, true);

        // when
        AdminStatsResponse external = service.getStats(false);
        AdminStatsResponse all = service.getStats(true);

        // then
        assertThat(external.summary()).isEqualTo(new Summary(2, 0, 0, 0, 0));
        assertThat(external.visitors()).filteredOn(Visitor::sharesDeveloperIp)
                .extracting(Visitor::visitorId).containsExactly("같은 집");
        assertThat(all.summary()).isEqualTo(new Summary(3, 1, 0, 0, 1));
        assertThat(all.visitors()).filteredOn(Visitor::isDeveloper)
                .extracting(Visitor::visitorId).containsExactly(DEVELOPER);
    }

    @Test
    void 방문자는_플레이한_사람부터_보인다() {
        // given
        add(EventType.GAME_START, "플레이", Map.of("gameId", "1"));
        events.add(new Event(NOW.plusSeconds(1), EventType.VISIT, "나중에 구경만", Map.of()));

        // when & then
        assertThat(service.getStats(false).visitors()).extracting(Visitor::visitorId)
                .containsExactly("플레이", "나중에 구경만");
    }

    @Test
    void 개발자_표시를_해제하면_다시_센다() {
        // given
        visit(DEVELOPER, "1.1.1.1");
        mark(DEVELOPER, true);
        mark(DEVELOPER, false);

        // when & then
        assertThat(service.getStats(false).summary().visitors()).isEqualTo(1);
    }

    @Test
    void 날짜는_한국_시간으로_나누고_최근부터_보인다() {
        // given: UTC로는 같은 날이지만 한국은 자정을 넘겼다
        events.add(new Event(Instant.parse("2026-12-27T14:59:00Z"), EventType.VISIT, "a", Map.of()));
        events.add(new Event(Instant.parse("2026-12-27T15:00:00Z"), EventType.VISIT, "a", Map.of()));

        // when & then
        assertThat(service.getStats(false).daily()).containsExactly(
                new Daily(LocalDate.of(2026, 12, 28), 1, 0, 0),
                new Daily(LocalDate.of(2026, 12, 27), 1, 0, 0));
    }

    @Test
    void 피드백은_최근부터_보이고_개발자가_남긴_것은_빠진다() {
        // given
        events.add(new Event(NOW, EventType.FEEDBACK, "a", Map.of("nickname", "a", "message", "먼저")));
        events.add(new Event(NOW.plusSeconds(1), EventType.FEEDBACK, null, Map.of("nickname", "b", "message", "나중")));
        add(EventType.FEEDBACK, DEVELOPER, Map.of("nickname", "c", "message", "시험"));
        mark(DEVELOPER, true);

        // when & then
        assertThat(service.getStats(false).feedback()).extracting(Feedback::message)
                .containsExactly("나중", "먼저");
        assertThat(service.getStats(true).feedback()).hasSize(3);
    }

    @Test
    void 같은_오류는_묶어서_횟수를_센다() {
        // given
        add(EventType.ERROR, null, Map.of("source", "SERVER", "key", "k", "message", "방 1", "detail", ""));
        add(EventType.ERROR, null, Map.of("source", "SERVER", "key", "k", "message", "방 2", "detail", ""));
        add(EventType.ERROR, null, Map.of("source", "CLIENT", "key", "k", "message", "화면", "detail", ""));

        // when & then
        assertThat(service.getStats(false).errors())
                .extracting(error -> error.source() + error.message() + error.count())
                .containsExactlyInAnyOrder("SERVER방 22", "CLIENT화면1");
    }

    @Test
    void 서로_다른_오류가_아무리_많아도_최근_50개를_보인다() {
        // given
        for (int i = 0; i < 1_500; i++) {
            events.add(new Event(NOW.plusSeconds(i), EventType.ERROR, null,
                    Map.of("source", "CLIENT", "key", "k" + i, "message", "오류 " + i, "detail", "")));
        }

        // when & then
        assertThat(service.getStats(false).errors()).hasSize(50)
                .first().extracting(error -> error.message()).isEqualTo("오류 1499");
    }

    private void visit(String visitorId, String ip) {
        add(EventType.VISIT, visitorId, Map.of("ip", ip, "nickname", visitorId));
    }

    private void mark(String visitorId, boolean isDeveloper) {
        add(EventType.DEVELOPER_MARK, visitorId, Map.of("isDeveloper", isDeveloper));
    }

    private void add(EventType type, String visitorId, Map<String, Object> data) {
        events.add(new Event(NOW, type, visitorId, data));
    }
}
