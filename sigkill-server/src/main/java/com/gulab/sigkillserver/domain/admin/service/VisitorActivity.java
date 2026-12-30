package com.gulab.sigkillserver.domain.admin.service;

import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse.Visitor;
import com.gulab.sigkillserver.domain.analytics.model.Event;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;

/**
 * 한 브라우저의 이용을 기록 순서대로 더한 것
 */
class VisitorActivity {

    private final String visitorId;
    private final Instant firstAt;
    private final Set<String> ips = new HashSet<>();
    private Event lastVisit;
    private Instant lastAt;
    private String nickname;
    private String firstGameId;
    private boolean isFirstGameCompleted;
    private int visits;
    private int started;
    private int completed;

    VisitorActivity(Event first) {
        this.visitorId = first.visitorId();
        this.firstAt = first.at();
        this.lastVisit = first;
    }

    void add(Event event) {
        lastAt = event.at();
        nickname = event.text("nickname");
        switch (event.type()) {
            case VISIT -> {
                visits++;
                lastVisit = event;
                ips.add(event.text("ip"));
            }
            case GAME_START -> {
                started++;
                if (firstGameId == null) {
                    firstGameId = event.text("gameId");
                }
            }
            case GAME_COMPLETE -> {
                completed++;
                isFirstGameCompleted |= event.text("gameId").equals(firstGameId);
            }
            default -> throw new IllegalArgumentException("이용 기록이 아닙니다: " + event.type());
        }
    }

    boolean hasPlayed() {
        return started > 0;
    }

    boolean hasCompletedFirstGame() {
        return isFirstGameCompleted;
    }

    /** 첫 판의 결과까지 보고 두 번째 판을 시작했는지 */
    boolean hasReplayed() {
        return isFirstGameCompleted && started > 1;
    }

    Visitor toVisitor(Set<String> developerIds, Set<String> developerIps) {
        boolean isDeveloper = developerIds.contains(visitorId);
        return new Visitor(
                visitorId,
                nickname,
                lastVisit.text("ip"),
                lastVisit.text("userAgent"),
                lastVisit.text("screen"),
                firstAt,
                lastAt,
                visits,
                started,
                completed,
                isDeveloper,
                !isDeveloper && ips.stream().anyMatch(developerIps::contains)
        );
    }
}
