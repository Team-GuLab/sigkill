package com.gulab.sigkillserver.domain.admin.service;

import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse;
import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse.Daily;
import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse.ErrorGroup;
import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse.Feedback;
import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse.Summary;
import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse.Visitor;
import com.gulab.sigkillserver.domain.analytics.model.Event;
import com.gulab.sigkillserver.domain.analytics.model.EventType;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayDeque;
import java.util.Collection;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.function.Predicate;
import lombok.RequiredArgsConstructor;

/**
 * 기록을 오래된 순으로 하나씩 받아 통계로 더한다. 기록 자체는 들고 있지 않는다
 */
@RequiredArgsConstructor
class AdminStatsCollector {

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final int MAX_DAYS = 30;
    private static final int MAX_VISITORS = 100;
    private static final int MAX_FEEDBACK = 100;
    private static final int MAX_ERROR_GROUPS = 50;
    /** 세는 동안 기억할 오류의 종류. 넘으면 가장 오래전에 난 것부터 잊는다 */
    private static final int MAX_TRACKED_ERROR_GROUPS = 1_000;

    private final Set<String> developerIds;
    private final boolean includesDevelopers;

    private final Set<String> developerIps = new HashSet<>();
    private final Set<String> gameIds = new HashSet<>();
    private final Map<String, VisitorActivity> visitors = new HashMap<>();
    private final TreeMap<LocalDate, DailyActivity> days = new TreeMap<>(Comparator.reverseOrder());
    private final Deque<Feedback> feedback = new ArrayDeque<>();
    /** 마지막으로 난 순서대로 늘어놓는다 */
    private final Map<String, ErrorGroup> errors = new LinkedHashMap<>(16, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, ErrorGroup> eldest) {
            return size() > MAX_TRACKED_ERROR_GROUPS;
        }
    };

    void add(Event event) {
        if (event.type() == EventType.ERROR) {
            addError(event);
            return;
        }
        boolean isDeveloper = developerIds.contains(event.visitorId());
        if (event.type() == EventType.VISIT && isDeveloper) {
            developerIps.add(event.text("ip"));
        }
        if (isDeveloper && !includesDevelopers) {
            return;
        }
        switch (event.type()) {
            case VISIT, GAME_START, GAME_COMPLETE -> addActivity(event);
            case FEEDBACK -> addFeedback(event);
            default -> { }
        }
    }

    AdminStatsResponse toResponse() {
        return new AdminStatsResponse(
                summarize(visitors.values()),
                days.entrySet().stream().map(day -> day.getValue().toDaily(day.getKey())).toList(),
                visitors.values().stream()
                        .map(visitor -> visitor.toVisitor(developerIds, developerIps))
                        // 구경만 한 사람에 밀리지 않게 플레이한 사람부터 보인다
                        .sorted(Comparator.comparing((Visitor visitor) -> visitor.started() == 0)
                                .thenComparing(Visitor::lastAt, Comparator.reverseOrder()))
                        .limit(MAX_VISITORS)
                        .toList(),
                List.copyOf(feedback),
                errors.values().stream()
                        .sorted(Comparator.comparing(ErrorGroup::lastAt).reversed())
                        .limit(MAX_ERROR_GROUPS)
                        .toList()
        );
    }

    private void addActivity(Event event) {
        visitors.computeIfAbsent(event.visitorId(), ignored -> new VisitorActivity(event)).add(event);
        days.computeIfAbsent(LocalDate.ofInstant(event.at(), SEOUL), ignored -> new DailyActivity()).add(event);
        if (days.size() > MAX_DAYS) {
            days.pollLastEntry();
        }
        if (event.type() == EventType.GAME_START) {
            gameIds.add(event.text("gameId"));
        }
    }

    private void addFeedback(Event event) {
        feedback.addFirst(new Feedback(event.at(), event.text("nickname"), event.text("message")));
        if (feedback.size() > MAX_FEEDBACK) {
            feedback.removeLast();
        }
    }

    private void addError(Event event) {
        errors.compute(event.text("source") + event.text("key"), (key, group) -> new ErrorGroup(
                event.text("source"),
                event.text("message"),
                event.text("detail"),
                group == null ? 1 : group.count() + 1,
                group == null ? event.at() : group.firstAt(),
                event.at()));
    }

    private Summary summarize(Collection<VisitorActivity> visitors) {
        return new Summary(
                visitors.size(),
                count(visitors, VisitorActivity::hasPlayed),
                count(visitors, VisitorActivity::hasCompletedFirstGame),
                count(visitors, VisitorActivity::hasReplayed),
                gameIds.size());
    }

    private static int count(Collection<VisitorActivity> visitors, Predicate<VisitorActivity> condition) {
        return (int) visitors.stream().filter(condition).count();
    }

    private static class DailyActivity {

        private final Set<String> visitorIds = new HashSet<>();
        private final Set<String> playerIds = new HashSet<>();
        private final Set<String> gameIds = new HashSet<>();

        void add(Event event) {
            visitorIds.add(event.visitorId());
            if (event.type() == EventType.GAME_START) {
                playerIds.add(event.visitorId());
                gameIds.add(event.text("gameId"));
            }
        }

        Daily toDaily(LocalDate date) {
            return new Daily(date, visitorIds.size(), playerIds.size(), gameIds.size());
        }
    }
}
