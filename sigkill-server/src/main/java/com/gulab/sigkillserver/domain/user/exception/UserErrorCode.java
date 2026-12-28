package com.gulab.sigkillserver.domain.user.exception;

import static com.gulab.sigkillserver.domain.user.constant.UserConstants.BOT_NICKNAME_PREFIX;
import static com.gulab.sigkillserver.domain.user.constant.UserConstants.MAX_NICKNAME_LENGTH;

import com.gulab.sigkillserver.common.exception.CustomErrorCode;
import com.gulab.sigkillserver.common.exception.CustomErrorCodeInterface;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
@AllArgsConstructor
public enum UserErrorCode implements CustomErrorCodeInterface {
    USER_NOT_FOUND("사용자를 찾을 수 없습니다", HttpStatus.NOT_FOUND),
    NICKNAME_LENGTH_INVALID(String.format("이름은 1자 이상 %d자 이하여야 합니다", MAX_NICKNAME_LENGTH), HttpStatus.BAD_REQUEST),
    NICKNAME_RESERVED(String.format("이름은 %s으로 시작할 수 없습니다", BOT_NICKNAME_PREFIX), HttpStatus.BAD_REQUEST),
    LOOK_RESERVED("봇 전용 장신구는 쓸 수 없습니다", HttpStatus.BAD_REQUEST),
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
