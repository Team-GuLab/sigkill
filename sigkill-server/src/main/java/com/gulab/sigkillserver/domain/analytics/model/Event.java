package com.gulab.sigkillserver.domain.analytics.model;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.Map;

/**
 * 이벤트 로그 한 줄
 *
 * @param visitorId 브라우저마다 발급한 임의 ID. 서버 오류처럼 주인이 없으면 null
 * @param data      종류마다 다른 내용. 항목을 더해도 예전 기록을 그대로 읽을 수 있게 형식을 고정하지 않는다
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record Event(Instant at, EventType type, String visitorId, Map<String, Object> data) {

    public String text(String key) {
        return data.get(key) instanceof String value ? value : "";
    }

    public boolean flag(String key) {
        return Boolean.TRUE.equals(data.get(key));
    }
}
