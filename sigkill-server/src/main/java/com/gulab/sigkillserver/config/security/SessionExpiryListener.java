package com.gulab.sigkillserver.config.security;

import com.gulab.sigkillserver.domain.user.service.UserService;
import jakarta.servlet.http.HttpSessionEvent;
import jakarta.servlet.http.HttpSessionListener;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

// 로그인 세션이 끝난 비회원의 정보를 지운다
@Component
@RequiredArgsConstructor
public class SessionExpiryListener implements HttpSessionListener {

    private final UserService userService;

    @Override
    public void sessionDestroyed(HttpSessionEvent event) {
        userService.deleteBySessionId(event.getSession().getId());
    }
}
