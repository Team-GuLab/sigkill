package com.gulab.sigkillserver.domain.admin.controller;

import static org.hamcrest.Matchers.hasItem;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gulab.sigkillserver.InMemorySessionConfig;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

@SpringBootTest(properties = "app.event-log-path=build/admin-api-test/events.jsonl")
@AutoConfigureMockMvc
@Import(InMemorySessionConfig.class)
class AdminApiTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void 관리자_쿠키_없이는_게임에_로그인했어도_통계를_볼_수_없다() throws Exception {
        // given
        RequestPostProcessor guest = user("1").roles("GUEST");

        // when & then
        mockMvc.perform(get("/api/v1/admin/stats")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/admin/stats").with(guest)).andExpect(status().isForbidden());
        mockMvc.perform(put("/api/v1/admin/visitors/" + UUID.randomUUID() + "/developer").with(guest)
                .contentType(MediaType.APPLICATION_JSON).content("{\"isDeveloper\":true}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void 비밀번호로_들어오면_오류와_피드백을_볼_수_있다() throws Exception {
        // given
        String marker = UUID.randomUUID().toString();
        LoggerFactory.getLogger(AdminApiTest.class).error("서버 {}", marker, new IllegalStateException());
        mockMvc.perform(post("/api/v1/client-errors").contentType(MediaType.APPLICATION_JSON)
                .content("{\"message\":\"화면 " + marker + "\",\"stack\":\"\",\"path\":\"/rooms\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/feedback").contentType(MediaType.APPLICATION_JSON)
                .content("{\"message\":\"피드백 " + marker + "\"}"))
                .andExpect(status().isOk());

        // when
        MockHttpServletResponse login = mockMvc.perform(post("/api/v1/admin/login")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"test-admin\"}"))
                .andExpect(status().isOk()).andReturn().getResponse();

        // then
        mockMvc.perform(get("/api/v1/admin/stats").cookie(login.getCookies()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.errors[*].message").value(hasItem("서버 " + marker)))
                .andExpect(jsonPath("$.result.errors[*].message").value(hasItem("화면 " + marker)))
                .andExpect(jsonPath("$.result.feedback[*].message").value(hasItem("피드백 " + marker)));
    }
}
