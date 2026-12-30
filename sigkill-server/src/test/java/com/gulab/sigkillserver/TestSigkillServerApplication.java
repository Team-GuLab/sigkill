package com.gulab.sigkillserver;

import org.springframework.boot.SpringApplication;

/**
 * 로컬 화면에서 접속할 수 있는 서버를 켠다. 클라이언트 e2e 테스트가 사용한다 - {@code ./gradlew bootTestRun}
 */
public class TestSigkillServerApplication {

    public static void main(String[] args) {
        SpringApplication.from(SigkillServerApplication::main)
                // 로컬 화면(http://localhost:*)에서 접속할 수 있는 설정
                .withAdditionalProfiles("dev")
                .run(args);
    }
}
