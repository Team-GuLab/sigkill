package com.gulab.sigkillserver.domain.admin.exception;

import com.gulab.sigkillserver.common.exception.CustomErrorCode;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
@AllArgsConstructor
public enum AdminErrorCode implements CustomErrorCode {
    ADMIN_LOGIN_DISABLED("관리자 비밀번호가 설정되지 않았습니다", HttpStatus.FORBIDDEN),
    ADMIN_PASSWORD_INCORRECT("비밀번호가 맞지 않습니다", HttpStatus.FORBIDDEN),
    ;

    private final String message;
    private final HttpStatus httpStatus;
}
