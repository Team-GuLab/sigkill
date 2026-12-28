package com.gulab.sigkillserver.domain.admin.service;

import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse;
import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse.Daily;
import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse.ErrorGroup;
import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse.Feedback;
import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse.Summary;
import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse.Visitor;
import com.gulab.sigkillserver.domain.analytics.model.Event;
import com.gulab.sigkillserver.domain.analytics.model.EventType;
import com.gulab.sigkillserver.domain.analytics.service.EventLog;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 이벤트 로그를 읽어 통계를 낸다. 저장해 둔 집계가 없으므로 계산 기준을 바꾸면 예전 기록에도 적용된다
 */
@Service
@RequiredArgsConstructor
public class AdminStatsService {

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final int MAX_DAYS = 30;
    private static final int MAX_VISITORS = 100;
    private static final int MAX_FEEDBACK = 100;
    private static final int MAX_ERROR_GROUPS = 50;

    private final EventLog eventLog;

    /**
     * 기록 전체를 메모리에 올리므로 한 번에 하나씩만 계산한다
     *
     * @param includesDevelopers 개발자로 표시한 브라우저도 셀지 여부. 오류는 항상 모두 보인다
     */
    public synchronized AdminStatsResponse getStats(boolean includesDevelopers) {
        List<Event> events = eventLog.readAll();
        Set<String> developerIds = findDeveloperIds(events);

        Map<String, List<Event>> activities = events.stream()
                .filter(event -> isActivity(event.type()))
                .filter(event -> includesDevelopers || !developerIds.contains(event.visitorId()))
                .collect(Collectors.groupingBy(Event::visitorId));
        Set<String> developerIps = events.stream()
                .filter(event -> event.type() == EventType.VISIT && developerIds.contains(event.visitorId()))
                .map(event -> event.text("ip"))
                .collect(Collectors.toSet());

        return new AdminStatsResponse(
                summarize(activities.values()),
                summarizeByDay(activities.values()),
                activities.values().stream()
                        .map(visitor -> toVisitor(visitor, developerIds, developerIps))
                        // 구경만 한 사람에 밀리지 않게 플레이한 사람부터 보인다
                        .sorted(Comparator.comparing((Visitor visitor) -> visitor.started() == 0)
                                .thenComparing(Visitor::lastAt, Comparator.reverseOrder()))
                        .limit(MAX_VISITORS)
                        .toList(),
                events.stream()
                        .filter(event -> event.type() == EventType.FEEDBACK)
                        .filter(event -> includesDevelopers || !developerIds.contains(event.visitorId()))
                        .map(event -> new Feedback(event.at(), event.text("nickname"), event.text("message")))
                        .sorted(Comparator.comparing(Feedback::at).reversed())
                        .limit(MAX_FEEDBACK)
                        .toList(),
                groupErrors(events)
        );
    }

    public void markDeveloper(String visitorId, boolean isDeveloper) {
        eventLog.append(EventType.DEVELOPER_MARK, visitorId, Map.of("isDeveloper", isDeveloper));
    }

    private static boolean isActivity(EventType type) {
        return type == EventType.VISIT || type == EventType.GAME_START || type == EventType.GAME_COMPLETE;
    }

    /** 표시와 해제를 순서대로 따라가 마지막 상태를 구한다 */
    private static Set<String> findDeveloperIds(List<Event> events) {
        Set<String> developerIds = new HashSet<>();
        events.stream().filter(event -> event.type() == EventType.DEVELOPER_MARK).forEach(event -> {
            if (event.flag("isDeveloper")) {
                developerIds.add(event.visitorId());
            } else {
                developerIds.remove(event.visitorId());
            }
        });
        return developerIds;
    }

    private static Summary summarize(Collection<List<Event>> visitors) {
        List<List<Event>> players = visitors.stream()
                .filter(visitor -> count(visitor, EventType.GAME_START) > 0)
                .toList();
        List<List<Event>> firstGameCompleted = players.stream()
                .filter(AdminStatsService::isFirstGameCompleted)
                .toList();
        int replayed = (int) firstGameCompleted.stream()
                .filter(visitor -> count(visitor, EventType.GAME_START) > 1)
                .count();
        return new Summary(visitors.size(), players.size(), firstGameCompleted.size(), replayed,
                countGames(visitors.stream().flatMap(List::stream)));
    }

    private static boolean isFirstGameCompleted(List<Event> visitor) {
        String firstGameId = visitor.stream()
                .filter(event -> event.type() == EventType.GAME_START)
                .findFirst()
                .map(event -> event.text("gameId"))
                .orElse(null);
        return visitor.stream()
                .filter(event -> event.type() == EventType.GAME_COMPLETE)
                .anyMatch(event -> event.text("gameId").equals(firstGameId));
    }

    private static List<Daily> summarizeByDay(Collection<List<Event>> visitors) {
        Map<LocalDate, List<Event>> eventsByDate = visitors.stream()
                .flatMap(List::stream)
                .collect(Collectors.groupingBy(
                        event -> LocalDate.ofInstant(event.at(), SEOUL),
                        () -> new TreeMap<LocalDate, List<Event>>(Comparator.reverseOrder()),
                        Collectors.toList()));
        return eventsByDate.entrySet().stream()
                .limit(MAX_DAYS)
                .map(entry -> new Daily(
                        entry.getKey(),
                        countVisitors(entry.getValue().stream()),
                        countVisitors(entry.getValue().stream()
                                .filter(event -> event.type() == EventType.GAME_START)),
                        countGames(entry.getValue().stream())))
                .toList();
    }

    private static Visitor toVisitor(List<Event> visitor, Set<String> developerIds, Set<String> developerIps) {
        Event first = visitor.getFirst();
        Event last = visitor.getLast();
        Event lastVisit = visitor.stream()
                .filter(event -> event.type() == EventType.VISIT)
                .reduce(first, (previous, next) -> next);
        boolean isDeveloper = developerIds.contains(first.visitorId());
        return new Visitor(
                first.visitorId(),
                last.text("nickname"),
                lastVisit.text("ip"),
                lastVisit.text("userAgent"),
                lastVisit.text("screen"),
                first.at(),
                last.at(),
                count(visitor, EventType.VISIT),
                count(visitor, EventType.GAME_START),
                count(visitor, EventType.GAME_COMPLETE),
                isDeveloper,
                !isDeveloper && visitor.stream().anyMatch(event -> developerIps.contains(event.text("ip")))
        );
    }

    private static List<ErrorGroup> groupErrors(List<Event> events) {
        return events.stream()
                .filter(event -> event.type() == EventType.ERROR)
                .collect(Collectors.groupingBy(event -> event.text("source") + event.text("key")))
                .values().stream()
                .map(group -> {
                    Event last = group.getLast();
                    return new ErrorGroup(last.text("source"), last.text("message"), last.text("detail"),
                            group.size(), group.getFirst().at(), last.at());
                })
                .sorted(Comparator.comparing(ErrorGroup::lastAt).reversed())
                .limit(MAX_ERROR_GROUPS)
                .toList();
    }

    private static int count(List<Event> events, EventType type) {
        return (int) events.stream().filter(event -> event.type() == type).count();
    }

    private static int countVisitors(Stream<Event> events) {
        return (int) events.map(Event::visitorId).distinct().count();
    }

    private static int countGames(Stream<Event> events) {
        return (int) events.filter(event -> event.type() == EventType.GAME_START)
                .map(event -> event.text("gameId"))
                .distinct()
                .count();
    }
}
