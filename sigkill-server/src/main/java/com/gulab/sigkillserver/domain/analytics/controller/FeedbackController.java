package com.gulab.sigkillserver.domain.analytics.controller;

import com.gulab.sigkillserver.common.BaseResponse;
import com.gulab.sigkillserver.common.RateLimiter;
import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.analytics.exception.FeedbackErrorCode;
import com.gulab.sigkillserver.domain.analytics.model.EventType;
import com.gulab.sigkillserver.domain.analytics.service.EventLog;
import com.gulab.sigkillserver.domain.analytics.service.VisitorCookie;
import com.gulab.sigkillserver.domain.user.model.User;
import com.gulab.sigkillserver.domain.user.repository.UserRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.util.Map;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/feedback")
@RequiredArgsConstructor
@Tag(name = "Feedback API", description = "이용자 피드백 API")
public class FeedbackController {

    private static final int MAX_FEEDBACK_PER_MINUTE = 60;

    private final EventLog eventLog;
    private final VisitorCookie visitorCookie;
    private final UserRepository userRepository;
    private final RateLimiter rateLimiter = new RateLimiter(MAX_FEEDBACK_PER_MINUTE, Duration.ofMinutes(1));

    @Operation(summary = "피드백 남기기", description = "1~500자. 로그인하지 않아도 보낼 수 있습니다.")
    @PostMapping
    public BaseResponse<Void> leave(
            @Valid @RequestBody FeedbackRequest feedback,
            @Parameter(hidden = true) @AuthenticationPrincipal Long userId,
            HttpServletRequest request
    ) {
        if (!rateLimiter.tryAcquire()) {
            throw new CustomException(FeedbackErrorCode.FEEDBACK_TOO_MANY);
        }
        String nickname = Optional.ofNullable(userId)
                .flatMap(userRepository::findById)
                .map(User::getNickname)
                .orElse("");
        eventLog.append(EventType.FEEDBACK, visitorCookie.find(request).orElse(null), Map.of(
                "nickname", nickname,
                "message", feedback.message().strip()
        ));
        return BaseResponse.onSuccess(null);
    }

    public record FeedbackRequest(@NotBlank @Size(max = 500) String message) {
    }
}
