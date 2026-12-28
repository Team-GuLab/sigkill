package com.gulab.sigkillserver.domain.admin.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

import com.gulab.sigkillserver.common.exception.CustomException;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseCookie;
import org.springframework.mock.web.MockHttpServletRequest;

class AdminAuthServiceTest {

    private final AdminAuthService service = new AdminAuthService("right", true);

    @Test
    void 비밀번호가_맞으면_관리자_쿠키를_준다() {
        // when
        ResponseCookie cookie = service.login("right");

        // then
        assertThat(cookie.toString()).contains("HttpOnly", "Secure", "SameSite=Strict", "Path=/api/v1/admin");
        assertThat(service.isLoggedIn(requestWith(cookie.getValue()))).isTrue();
        assertThat(service.isLoggedIn(requestWith("forged"))).isFalse();
        assertThat(service.isLoggedIn(new MockHttpServletRequest())).isFalse();
    }

    @Test
    void 비밀번호가_틀리면_거절하고_계속_틀리면_막는다() {
        for (int i = 0; i < 10; i++) {
            assertThat(errorCodeOf(service, "wrong")).isEqualTo("ADMIN_PASSWORD_INCORRECT");
        }
        assertThat(errorCodeOf(service, "right")).isEqualTo("ADMIN_LOGIN_TOO_MANY");
    }

    @Test
    void 비밀번호를_설정하지_않으면_빈_값으로도_들어올_수_없다() {
        assertThat(errorCodeOf(new AdminAuthService("", true), "")).isEqualTo("ADMIN_LOGIN_DISABLED");
    }

    private static String errorCodeOf(AdminAuthService service, String password) {
        return catchThrowableOfType(CustomException.class, () -> service.login(password)).getErrorCode().getCode();
    }

    private static MockHttpServletRequest requestWith(String token) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setCookies(new Cookie(AdminAuthService.COOKIE_NAME, token));
        return request;
    }
}
