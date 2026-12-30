package com.gulab.sigkillserver.domain.analytics.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gulab.sigkillserver.domain.analytics.model.Event;
import com.gulab.sigkillserver.domain.analytics.model.EventType;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class EventLogTest {

    private static final ObjectMapper MAPPER = new ObjectMapper().findAndRegisterModules();

    @TempDir
    private Path directory;

    @Test
    void 서버를_다시_켜도_남긴_순서대로_읽는다() throws Exception {
        // given
        Path path = directory.resolve("새 폴더/events.jsonl");
        EventLog before = new EventLog(path, MAPPER);
        before.append(EventType.VISIT, "a", Map.of("nickname", "줄\n바꿈"));
        before.close();

        // when
        EventLog after = new EventLog(path, MAPPER);
        after.append(EventType.GAME_START, "a", Map.of("gameId", "1"));

        // then
        assertThat(readAll(after)).extracting(Event::type)
                .containsExactly(EventType.VISIT, EventType.GAME_START);
        assertThat(readAll(after).getFirst().text("nickname")).isEqualTo("줄\n바꿈");
    }

    @Test
    void 잘린_줄은_건너뛴다() throws IOException {
        // given
        Path path = directory.resolve("events.jsonl");
        EventLog eventLog = new EventLog(path, MAPPER);
        Files.writeString(path, "{\"at\":\"2026\n", StandardOpenOption.CREATE);
        eventLog.append(EventType.VISIT, "a", Map.of());

        // when & then
        assertThat(readAll(eventLog)).hasSize(1);
    }

    @Test
    void 파일에_쓰지_못해도_예외를_던지지_않는다() {
        // given: 폴더 자리를 파일이 차지하고 있다
        Path path = directory.resolve("events.jsonl");
        EventLog eventLog = new EventLog(path, MAPPER);
        eventLog.append(EventType.VISIT, "a", Map.of());
        assertThat(readAll(eventLog)).hasSize(1);
        EventLog broken = new EventLog(path.resolve("events.jsonl"), MAPPER);

        // when
        broken.append(EventType.VISIT, "a", Map.of());

        // then
        assertThat(readAll(broken)).isEmpty();
    }

    private static List<Event> readAll(EventLog eventLog) {
        List<Event> events = new ArrayList<>();
        eventLog.forEach(events::add);
        return events;
    }
}
