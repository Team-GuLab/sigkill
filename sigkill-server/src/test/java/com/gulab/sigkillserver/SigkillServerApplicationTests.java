package com.gulab.sigkillserver;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

@SpringBootTest
@Import(InMemorySessionConfig.class)
class SigkillServerApplicationTests {

    @Test
    void contextLoads() {
    }
}
