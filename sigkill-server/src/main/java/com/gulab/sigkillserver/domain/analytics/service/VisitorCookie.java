package com.gulab.sigkillserver.domain.analytics.service;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;
import org.springframework.web.util.WebUtils;

/**
 * 회원이 없으므로 브라우저마다 임의 ID를 쿠키로 심어 다시 온 사람을 알아본다
 */
@Component
public class VisitorCookie {

    static final String NAME = "SIGKILL_VISITOR";
    /** 브라우저가 허용하는 가장 긴 기간. 올 때마다 다시 늘린다 */
    private static final Duration MAX_AGE = Duration.ofDays(400);
    private static final Pattern UUID_PATTERN = Pattern.compile("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}");

    private final boolean isSecure;

    public VisitorCookie(@Value("${server.servlet.session.cookie.secure:false}") boolean isSecure) {
        this.isSecure = isSecure;
    }

    public Optional<String> find(HttpServletRequest request) {
        return Optional.ofNullable(WebUtils.getCookie(request, NAME))
                .map(Cookie::getValue)
                .filter(value -> UUID_PATTERN.matcher(value).matches());
    }

    public String findOrIssue(HttpServletRequest request, HttpServletResponse response) {
        String visitorId = find(request).orElseGet(() -> UUID.randomUUID().toString());
        response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(NAME, visitorId)
                .path("/")
                .maxAge(MAX_AGE)
                .httpOnly(true)
                .secure(isSecure)
                .sameSite("Lax")
                .build()
                .toString());
        return visitorId;
    }
}
