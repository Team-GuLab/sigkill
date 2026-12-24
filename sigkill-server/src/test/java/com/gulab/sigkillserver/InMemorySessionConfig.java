package com.gulab.sigkillserver;

import java.util.concurrent.ConcurrentHashMap;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.session.MapSessionRepository;

/**
 * 로그인 세션을 Redis 대신 메모리에 저장한다
 */
@TestConfiguration(proxyBeanMethods = false)
public class InMemorySessionConfig {

    @Bean
    MapSessionRepository sessionRepository() {
        return new MapSessionRepository(new ConcurrentHashMap<>());
    }
}
