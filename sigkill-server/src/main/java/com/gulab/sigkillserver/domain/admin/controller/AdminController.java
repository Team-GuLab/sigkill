package com.gulab.sigkillserver.domain.admin.controller;

import com.gulab.sigkillserver.common.BaseResponse;
import com.gulab.sigkillserver.domain.admin.dto.AdminStatsResponse;
import com.gulab.sigkillserver.domain.admin.service.AdminAuthService;
import com.gulab.sigkillserver.domain.admin.service.AdminStatsService;
import com.gulab.sigkillserver.domain.analytics.service.VisitorCookie;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
@Tag(name = "Admin API", description = "관리자 페이지 API")
public class AdminController {

    private final AdminAuthService adminAuthService;
    private final AdminStatsService adminStatsService;
    private final VisitorCookie visitorCookie;

    @Operation(summary = "관리자 로그인", description = "공유 비밀번호로 로그인합니다. 로그인한 브라우저는 개발자 기기로 표시합니다.")
    @PostMapping("/login")
    public BaseResponse<Void> login(
            @Valid @RequestBody LoginRequest body, HttpServletRequest request, HttpServletResponse response
    ) {
        response.addHeader(HttpHeaders.SET_COOKIE, adminAuthService.login(body.password()).toString());
        adminStatsService.markDeveloper(visitorCookie.findOrIssue(request, response), true);
        return BaseResponse.onSuccess(null);
    }

    @Operation(summary = "통계 조회")
    @GetMapping("/stats")
    public BaseResponse<AdminStatsResponse> getStats(
            @RequestParam(defaultValue = "false") boolean includesDevelopers
    ) {
        return BaseResponse.onSuccess(adminStatsService.getStats(includesDevelopers));
    }

    @Operation(summary = "개발자 기기 표시·해제")
    @PutMapping("/visitors/{visitorId}/developer")
    public BaseResponse<Void> markDeveloper(
            @PathVariable UUID visitorId, @Valid @RequestBody DeveloperMarkRequest body
    ) {
        adminStatsService.markDeveloper(visitorId.toString(), body.isDeveloper());
        return BaseResponse.onSuccess(null);
    }

    public record LoginRequest(@NotNull String password) {
    }

    public record DeveloperMarkRequest(@NotNull Boolean isDeveloper) {
    }
}
