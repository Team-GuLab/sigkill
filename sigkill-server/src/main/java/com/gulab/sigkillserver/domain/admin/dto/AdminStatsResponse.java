package com.gulab.sigkillserver.domain.admin.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * 관리자 페이지에 보일 통계
 */
public record AdminStatsResponse(
        Summary summary,
        List<Daily> daily,
        List<Visitor> visitors,
        List<Feedback> feedback,
        List<ErrorGroup> errors
) {

    /**
     * 사람 수는 브라우저 단위다
     *
     * @param players            한 판이라도 시작한 사람
     * @param firstGameCompleted 첫 판의 결과까지 본 사람
     * @param replayed           첫 판의 결과까지 본 사람 중 두 번째 판을 시작한 사람
     * @param games              시작한 게임 수
     */
    public record Summary(int visitors, int players, int firstGameCompleted, int replayed, int games) {
    }

    /** 하루 동안의 이용. 최근 날짜부터 */
    public record Daily(LocalDate date, int visitors, int players, int games) {
    }

    /**
     * @param sharesDeveloperIp 개발자로 표시한 브라우저와 IP가 겹치는지. 같은 사람의 다른 기기일 수 있다
     */
    public record Visitor(
            String visitorId,
            String nickname,
            String ip,
            String userAgent,
            String screen,
            Instant firstAt,
            Instant lastAt,
            int visits,
            int started,
            int completed,
            boolean isDeveloper,
            boolean sharesDeveloperIp
    ) {
    }

    /** 이용자가 남긴 피드백. 최근 것부터 */
    public record Feedback(Instant at, String nickname, String message) {
    }

    public record ErrorGroup(
            String source, String message, String detail, int count, Instant firstAt, Instant lastAt
    ) {
    }
}
