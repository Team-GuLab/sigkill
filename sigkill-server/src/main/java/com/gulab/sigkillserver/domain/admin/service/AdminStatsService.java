package com.gulab.sigkillserver.domain.admin.service;

import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse;
import com.gulab.sigkillserver.domain.analytics.model.EventType;
import com.gulab.sigkillserver.domain.analytics.service.EventLog;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 이벤트 로그를 읽어 통계를 낸다. 저장해 둔 집계가 없으므로 계산 기준을 바꾸면 예전 기록에도 적용된다
 */
@Service
@RequiredArgsConstructor
public class AdminStatsService {

    private final EventLog eventLog;

    /**
     * 기록 전체를 읽으므로 한 번에 하나씩만 계산한다
     *
     * @param includesDevelopers 개발자로 표시한 브라우저도 셀지 여부. 오류는 항상 모두 보인다
     */
    public synchronized AdminStatsResponse getStats(boolean includesDevelopers) {
        // 표시하기 전 기록에도 적용되므로 누가 개발자인지 먼저 끝까지 읽어 구한다
        AdminStatsCollector collector = new AdminStatsCollector(findDeveloperIds(), includesDevelopers);
        eventLog.forEach(collector::add);
        return collector.toResponse();
    }

    public void markDeveloper(String visitorId, boolean isDeveloper) {
        eventLog.append(EventType.DEVELOPER_MARK, visitorId, Map.of("isDeveloper", isDeveloper));
    }

    /** 표시와 해제를 순서대로 따라가 마지막 상태를 구한다 */
    private Set<String> findDeveloperIds() {
        Set<String> developerIds = new HashSet<>();
        eventLog.forEach(event -> {
            if (event.type() != EventType.DEVELOPER_MARK) {
                return;
            }
            if (event.flag("isDeveloper")) {
                developerIds.add(event.visitorId());
            } else {
                developerIds.remove(event.visitorId());
            }
        });
        return developerIds;
    }
}
