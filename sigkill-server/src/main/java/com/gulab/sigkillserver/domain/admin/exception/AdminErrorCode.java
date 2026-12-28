package com.gulab.sigkillserver.domain.admin.exception;

import com.gulab.sigkillserver.common.exception.CustomErrorCode;
import com.gulab.sigkillserver.common.exception.CustomErrorCodeInterface;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
@AllArgsConstructor
public enum AdminErrorCode implements CustomErrorCodeInterface {
    ADMIN_LOGIN_DISABLED("관리자 비밀번호가 설정되지 않았습니다", HttpStatus.FORBIDDEN),
    ADMIN_PASSWORD_INCORRECT("비밀번호가 맞지 않습니다", HttpStatus.FORBIDDEN),
    ADMIN_LOGIN_TOO_MANY("시도가 너무 많습니다. 1분 뒤에 다시 시도해주세요", HttpStatus.TOO_MANY_REQUESTS),
    ;

    private final String message;
    private final HttpStatus httpStatus;

    @Override
    public CustomErrorCode getErrorCode() {
        return CustomErrorCode.builder()
                .code(this.name())
                .message(message)
                .httpStatus(httpStatus)
                .build();
    }
}
