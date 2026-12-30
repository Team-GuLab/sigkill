package com.gulab.sigkillserver.domain.analytics.controller;

import com.gulab.sigkillserver.common.BaseResponse;
import com.gulab.sigkillserver.common.RateLimiter;
import com.gulab.sigkillserver.domain.analytics.model.EventType;
import com.gulab.sigkillserver.domain.analytics.service.EventLog;
import com.gulab.sigkillserver.domain.analytics.service.VisitorCookie;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/client-errors")
@RequiredArgsConstructor
@Tag(name = "Client Error API", description = "화면에서 난 오류 수집 API")
public class ClientErrorController {

    /** 로그인 전에도 부를 수 있고 기록을 지우지 않으므로 디스크가 차지 않게 막는다 */
    private static final int MAX_ERRORS_PER_HOUR = 100;

    private final EventLog eventLog;
    private final VisitorCookie visitorCookie;
    private final RateLimiter rateLimiter = new RateLimiter(MAX_ERRORS_PER_HOUR, Duration.ofHours(1));

    @Operation(summary = "화면 오류 기록", description = "로그인하지 않아도 부를 수 있습니다. 한꺼번에 많이 오면 버립니다.")
    @PostMapping
    public BaseResponse<Void> report(@Valid @RequestBody ClientErrorRequest error, HttpServletRequest request) {
        if (rateLimiter.tryAcquire()) {
            eventLog.append(EventType.ERROR, visitorCookie.find(request).orElse(null), Map.of(
                    "source", "CLIENT",
                    "key", error.message(),
                    "message", error.message(),
                    "detail", error.path() + "\n" + error.stack()
            ));
        }
        return BaseResponse.onSuccess(null);
    }

    public record ClientErrorRequest(
            @NotBlank @Size(max = 300) String message,
            @NotNull @Size(max = 3_000) String stack,
            @NotNull @Size(max = 200) String path
    ) {
    }
}
