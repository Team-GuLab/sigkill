package com.gulab.sigkillserver;

import org.springframework.boot.SpringApplication;

/**
 * Redis 없이 로컬 서버를 켠다. 클라이언트 e2e 테스트가 사용한다 - {@code ./gradlew bootTestRun}
 */
public class TestSigkillServerApplication {

    public static void main(String[] args) {
        SpringApplication.from(SigkillServerApplication::main)
                .with(InMemorySessionConfig.class)
                // 로컬 화면(http://localhost:*)에서 접속할 수 있는 설정
                .withAdditionalProfiles("dev")
                .run(args);
    }
}
