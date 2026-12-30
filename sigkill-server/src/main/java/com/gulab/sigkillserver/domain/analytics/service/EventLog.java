package com.gulab.sigkillserver.domain.analytics.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.gulab.sigkillserver.common.RateLimiter;
import com.gulab.sigkillserver.domain.analytics.model.Event;
import com.gulab.sigkillserver.domain.analytics.model.EventType;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import java.util.stream.Stream;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 이용 기록을 파일에 한 줄씩 덧붙인다. 통계는 읽을 때 계산하므로 여기서는 원본만 남기고 지우지 않는다.
 * <p>
 * 게임이 디스크를 기다리지 않게 쓰기는 스레드 하나가 순서대로 맡는다. 쓰지 못해도 게임은 계속된다.
 */
@Slf4j
@Component
public class EventLog {

    /** 누군가 요청을 쏟아부어도 디스크를 채우지 못하게 한다 */
    private static final int MAX_EVENTS_PER_MINUTE = 2_000;
    private static final long SHUTDOWN_WAIT_SECONDS = 5;

    private final Path path;
    private final ObjectMapper objectMapper;
    private final RateLimiter rateLimiter = new RateLimiter(MAX_EVENTS_PER_MINUTE, Duration.ofMinutes(1));
    private final ExecutorService writer = Executors.newSingleThreadExecutor(
            task -> new Thread(task, "event-log"));

    public EventLog(@Value("${app.event-log-path}") Path path, ObjectMapper objectMapper) {
        this.path = path;
        this.objectMapper = objectMapper;
    }

    public void append(EventType type, String visitorId, Map<String, Object> data) {
        if (!rateLimiter.tryAcquire()) {
            return;
        }
        Event event = new Event(Instant.now(), type, visitorId, data);
        writer.execute(() -> write(event));
    }

    /**
     * 지금까지 남긴 기록을 오래된 순으로 하나씩 넘긴다. 파일이 메모리보다 커질 수 있어 한꺼번에 올리지 않는다
     */
    public void forEach(Consumer<Event> action) {
        // 방금 남긴 기록까지 파일에 쓰이기를 기다린다
        CompletableFuture.runAsync(() -> { }, writer).join();
        if (!Files.exists(path)) {
            return;
        }
        try (Stream<String> lines = Files.lines(path)) {
            lines.map(this::parse).filter(Objects::nonNull).forEach(action);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private void write(Event event) {
        try {
            Files.createDirectories(path.toAbsolutePath().getParent());
            Files.writeString(path, objectMapper.writeValueAsString(event) + "\n",
                    StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        } catch (IOException | RuntimeException e) {
            // ERROR로 남기면 그 오류를 다시 기록하려고 한다
            log.warn("이벤트를 기록하지 못했습니다 - type={}, cause={}", event.type(), e.toString());
        }
    }

    /** 쓰다가 서버가 꺼져 잘린 줄은 건너뛴다 */
    private Event parse(String line) {
        try {
            return objectMapper.readValue(line, Event.class);
        } catch (JsonProcessingException e) {
            return null;
        }
    }

    @PreDestroy
    void close() throws InterruptedException {
        writer.shutdown();
        writer.awaitTermination(SHUTDOWN_WAIT_SECONDS, TimeUnit.SECONDS);
    }
}
