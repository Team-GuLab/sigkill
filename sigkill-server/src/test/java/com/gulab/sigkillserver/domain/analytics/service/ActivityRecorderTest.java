package com.gulab.sigkillserver.domain.analytics.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import com.gulab.sigkillserver.domain.analytics.model.EventType;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameEndEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameStartEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.shared.GameEndPayload;
import com.gulab.sigkillserver.domain.game.dto.stomp.shared.GameRankingInfo;
import com.gulab.sigkillserver.domain.game.dto.stomp.shared.GameStartPayload;
import com.gulab.sigkillserver.domain.game.dto.stomp.shared.QuizEndPlayerInfo;
import com.gulab.sigkillserver.domain.user.dto.rest.response.UserResponse;
import com.gulab.sigkillserver.domain.user.model.User;
import com.gulab.sigkillserver.domain.user.model.UserRole;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.user.SimpUser;
import org.springframework.messaging.simp.user.SimpUserRegistry;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class ActivityRecorderTest {

    private static final long GAME_ID = 1L;
    private static final long BOT_ID = 99L;

    private final EventLog eventLog = mock(EventLog.class);
    private final SimpUserRegistry connectedUsers = mock(SimpUserRegistry.class);
    private final ActivityRecorder recorder =
            new ActivityRecorder(eventLog, new VisitorCookie(true), connectedUsers);

    @Test
    void 쿠키가_있으면_같은_방문자로_기록한다() {
        // given
        MockHttpServletResponse first = new MockHttpServletResponse();
        recorder.recordVisit(user(1L), null, new MockHttpServletRequest(), first);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setCookies(first.getCookie(VisitorCookie.NAME));

        // when
        MockHttpServletResponse second = new MockHttpServletResponse();
        recorder.recordVisit(user(2L), null, request, second);

        // then
        assertThat(visitorId(second)).isEqualTo(visitorId(first));
        assertThat(first.getHeader("Set-Cookie")).contains("HttpOnly", "Secure", "SameSite=Lax");
    }

    @Test
    void 게임_시작은_봇을_빼고_사람마다_기록한다() {
        // given
        String visitorId = visit(1L);

        // when
        recorder.onGameStarted(GameStartEvent.of("1234", GAME_ID, new GameStartPayload(null, List.of(
                new QuizEndPlayerInfo(1L, "사람", null, null, null, 0),
                new QuizEndPlayerInfo(BOT_ID, "[봇]", null, null, null, 0)))));

        // then
        verify(eventLog).append(eq(EventType.VISIT), eq(visitorId), anyMap());
        verify(eventLog).append(eq(EventType.GAME_START), eq(visitorId), anyMap());
        verifyNoMoreInteractions(eventLog);
    }

    @Test
    void 결과가_나올_때_접속이_끊긴_사람은_완료로_기록하지_않는다() {
        // given
        String stayed = visit(1L);
        String left = visit(2L);
        when(connectedUsers.getUser("1")).thenReturn(mock(SimpUser.class));

        // when
        recorder.onGameEnded(GameEndEvent.of("1234", GAME_ID, 0L, new GameEndPayload(null, List.of(
                new GameRankingInfo(1, 1L, "남은 사람", null, 3),
                new GameRankingInfo(2, 2L, "나간 사람", null, 1)))));

        // then
        verify(eventLog).append(eq(EventType.GAME_COMPLETE), eq(stayed), anyMap());
        verify(eventLog, never()).append(eq(EventType.GAME_COMPLETE), eq(left), anyMap());
    }

    private String visit(long userId) {
        MockHttpServletResponse response = new MockHttpServletResponse();
        recorder.recordVisit(user(userId), null, new MockHttpServletRequest(), response);
        return visitorId(response);
    }

    private static UserResponse user(long userId) {
        return UserResponse.of(User.create("session", "사람", UserRole.GUEST).withUserId(userId));
    }

    private static String visitorId(MockHttpServletResponse response) {
        return response.getCookie(VisitorCookie.NAME).getValue();
    }
}
