package com.gulab.sigkillserver.common.exception;

import org.springframework.http.HttpStatus;

/**
 * 에러코드. 도메인마다 enum으로 구현하고, enum 이름을 그대로 클라이언트에 보내는 코드로 쓴다
 */
public interface CustomErrorCode {
    String name();

    String getMessage();

    HttpStatus getHttpStatus();

    default String getCode() {
        return name();
    }
}
