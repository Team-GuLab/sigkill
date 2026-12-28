package com.gulab.sigkillserver.common.exception.handler;

import com.gulab.sigkillserver.common.BaseResponse;
import com.gulab.sigkillserver.common.exception.CustomErrorCode;
import com.gulab.sigkillserver.common.exception.CustomException;
import jakarta.validation.ConstraintViolationException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * 전역 예외 핸들러
 */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final String INTERNAL_SERVER_ERROR_CODE = "INTERNAL_SERVER_ERROR";
    private static final String INTERNAL_SERVER_ERROR_MESSAGE = "서버 내부 오류가 발생했습니다.";

    @ExceptionHandler(CustomException.class)
    public ResponseEntity<BaseResponse<String>> handleCustomException(CustomException e) {
        CustomErrorCode errorCode = e.getErrorCode();
        if (errorCode.getHttpStatus().is5xxServerError()) {
            log.error("CustomException 발생(5xx): code={}, message={}", errorCode.getCode(), errorCode.getMessage(), e);
            return failure(errorCode.getHttpStatus(), INTERNAL_SERVER_ERROR_CODE, INTERNAL_SERVER_ERROR_MESSAGE);
        }

        log.warn("CustomException 발생: code={}, message={}", errorCode.getCode(), errorCode.getMessage());
        return failure(errorCode.getHttpStatus(), errorCode.getCode(), errorCode.getMessage());
    }

    @ExceptionHandler({
            ConstraintViolationException.class,
            MethodArgumentNotValidException.class,
            HttpMessageNotReadableException.class
    })
    public ResponseEntity<BaseResponse<String>> handleInvalidRequest(Exception e) {
        log.warn("Validation 실패: {}", e.getMessage());
        return failure(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "요청 형식이 잘못됐습니다.");
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<BaseResponse<String>> handleException(Exception e) {
        log.error("예상치 못한 예외가 발생했습니다.", e);
        return failure(HttpStatus.INTERNAL_SERVER_ERROR, INTERNAL_SERVER_ERROR_CODE, INTERNAL_SERVER_ERROR_MESSAGE);
    }

    private ResponseEntity<BaseResponse<String>> failure(HttpStatus status, String code, String message) {
        return ResponseEntity.status(status).body(BaseResponse.onFailure(code, message, null));
    }
}
