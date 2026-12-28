package com.gulab.sigkillserver.domain.analytics.exception;

import com.gulab.sigkillserver.common.exception.CustomErrorCode;
import com.gulab.sigkillserver.common.exception.CustomErrorCodeInterface;
import lombok.AllArgsConstructor;
import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
@AllArgsConstructor
public enum FeedbackErrorCode implements CustomErrorCodeInterface {
    FEEDBACK_TOO_MANY("지금은 피드백이 많아 받을 수 없습니다. 1분 뒤에 다시 시도해주세요", HttpStatus.TOO_MANY_REQUESTS),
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
