package com.gulab.sigkillserver.domain.admin.service;

import static com.gulab.sigkillserver.domain.admin.exception.AdminErrorCode.ADMIN_LOGIN_DISABLED;
import static com.gulab.sigkillserver.domain.admin.exception.AdminErrorCode.ADMIN_LOGIN_TOO_MANY;
import static com.gulab.sigkillserver.domain.admin.exception.AdminErrorCode.ADMIN_PASSWORD_INCORRECT;

import com.gulab.sigkillserver.common.RateLimiter;
import com.gulab.sigkillserver.common.exception.CustomException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Service;
import org.springframework.web.util.WebUtils;

/**
 * 공유 비밀번호로 들어온 관리자를 확인한다.
 * <p>
 * 게임 로그인 세션과 섞이지 않게 쿠키를 따로 쓴다. 서버를 다시 켜면 다시 로그인해야 한다.
 */
@Service
public class AdminAuthService {

    static final String COOKIE_NAME = "SIGKILL_ADMIN";
    private static final Duration LOGIN_DURATION = Duration.ofHours(12);
    private static final int MAX_ATTEMPTS_PER_MINUTE = 10;

    private final String password;
    private final boolean isSecure;
    private final RateLimiter rateLimiter = new RateLimiter(MAX_ATTEMPTS_PER_MINUTE);
    private final Map<String, Instant> expiresAtByToken = new ConcurrentHashMap<>();

    public AdminAuthService(
            @Value("${app.admin-password}") String password,
            @Value("${server.servlet.session.cookie.secure:false}") boolean isSecure
    ) {
        this.password = password;
        this.isSecure = isSecure;
    }

    /**
     * @return 브라우저에 심을 관리자 쿠키
     */
    public ResponseCookie login(String attempt) {
        if (password.isBlank()) {
            throw new CustomException(ADMIN_LOGIN_DISABLED);
        }
        if (!rateLimiter.tryAcquire()) {
            throw new CustomException(ADMIN_LOGIN_TOO_MANY);
        }
        // 틀린 자리에 따라 걸리는 시간이 달라지지 않게 비교한다
        if (!MessageDigest.isEqual(bytes(password), bytes(attempt))) {
            throw new CustomException(ADMIN_PASSWORD_INCORRECT);
        }

        Instant now = Instant.now();
        expiresAtByToken.values().removeIf(now::isAfter);
        String token = UUID.randomUUID().toString();
        expiresAtByToken.put(token, now.plus(LOGIN_DURATION));
        return ResponseCookie.from(COOKIE_NAME, token)
                .path("/api/v1/admin")
                .maxAge(LOGIN_DURATION)
                .httpOnly(true)
                .secure(isSecure)
                .sameSite("Strict")
                .build();
    }

    public boolean isLoggedIn(HttpServletRequest request) {
        Cookie cookie = WebUtils.getCookie(request, COOKIE_NAME);
        if (cookie == null) {
            return false;
        }
        Instant expiresAt = expiresAtByToken.get(cookie.getValue());
        return expiresAt != null && Instant.now().isBefore(expiresAt);
    }

    private static byte[] bytes(String text) {
        return text.getBytes(StandardCharsets.UTF_8);
    }
}
