package com.gulab.sigkillserver.domain.analytics.service;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.ThrowableProxyUtil;
import ch.qos.logback.core.AppenderBase;
import com.gulab.sigkillserver.common.RateLimiter;
import com.gulab.sigkillserver.domain.analytics.model.EventType;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.time.Duration;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.apache.commons.lang3.StringUtils;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * ERROR로 남긴 로그를 이벤트 로그에도 남긴다. 오류를 처리하는 곳마다 따로 기록하지 않아도 된다
 */
@Component
@RequiredArgsConstructor
public class ServerErrorRecorder extends AppenderBase<ILoggingEvent> {

    private static final int MAX_ERRORS_PER_HOUR = 300;
    private static final int MAX_MESSAGE_LENGTH = 300;
    private static final int MAX_DETAIL_LENGTH = 3_000;

    private final EventLog eventLog;
    private final RateLimiter rateLimiter = new RateLimiter(MAX_ERRORS_PER_HOUR, Duration.ofHours(1));

    @PostConstruct
    void attach() {
        setContext(rootLogger().getLoggerContext());
        start();
        rootLogger().addAppender(this);
    }

    @PreDestroy
    void detach() {
        rootLogger().detachAppender(this);
        stop();
    }

    @Override
    protected void append(ILoggingEvent event) {
        if (!event.getLevel().isGreaterOrEqual(Level.ERROR) || !rateLimiter.tryAcquire()) {
            return;
        }
        var cause = event.getThrowableProxy();
        String causeName = cause == null ? "" : " " + cause.getClassName();
        eventLog.append(EventType.ERROR, null, Map.of(
                "source", "SERVER",
                // 방 번호처럼 매번 바뀌는 값을 뺀 문장이라 같은 오류끼리 묶인다
                "key", event.getLoggerName() + " " + event.getMessage() + causeName,
                "message", StringUtils.left(event.getFormattedMessage(), MAX_MESSAGE_LENGTH),
                "detail", cause == null
                        ? event.getLoggerName()
                        : StringUtils.left(ThrowableProxyUtil.asString(cause), MAX_DETAIL_LENGTH)
        ));
    }

    private static Logger rootLogger() {
        return (Logger) LoggerFactory.getLogger(Logger.ROOT_LOGGER_NAME);
    }
}
