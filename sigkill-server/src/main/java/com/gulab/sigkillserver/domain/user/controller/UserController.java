package com.gulab.sigkillserver.domain.user.controller;


import com.gulab.sigkillserver.common.BaseResponse;
import com.gulab.sigkillserver.domain.analytics.service.ActivityRecorder;
import com.gulab.sigkillserver.domain.user.dto.rest.request.DeviceInfo;
import com.gulab.sigkillserver.domain.user.dto.rest.request.UserUpdateRequest;
import com.gulab.sigkillserver.domain.user.dto.rest.response.UserResponse;
import com.gulab.sigkillserver.domain.user.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@Tag(name = "User API", description = "게스트 로그인, 내 정보 수정 API")
public class UserController {

    private final UserService userService;
    private final ActivityRecorder activityRecorder;

    /**
     * 비회원 로그인
     */
    @Operation(
            summary = "게스트 로그인",
            description = "현재 세션 기준으로 게스트 사용자를 조회하거나 생성하고 로그인 상태를 설정합니다. "
                    + "기기 정보는 이용 통계에만 쓰며 보내지 않아도 됩니다."
    )
    @PostMapping("/users/guest-login")
    public BaseResponse<UserResponse> loginAsGuest(
            @Valid @RequestBody(required = false) DeviceInfo device,
            @Parameter(hidden = true) HttpSession session,
            HttpServletRequest request,
            HttpServletResponse response
    ) {
        UserResponse userResponse = userService.loginAsGuest(session);
        activityRecorder.recordVisit(userResponse, device, request, response);
        return BaseResponse.onSuccess(userResponse);
    }

    /**
     * 내 정보 수정
     */
    @Operation(
            summary = "내 정보 수정",
            description = "이름과 외형을 바꿉니다. 이름은 앞뒤 공백을 뺀 1~12자이며, '[봇]'으로 시작할 수 없습니다. "
                    + "봇 전용 장신구(ANTENNA)는 쓸 수 없습니다."
    )
    @PatchMapping("/users/me")
    public BaseResponse<UserResponse> updateMe(
            @Parameter(hidden = true) @AuthenticationPrincipal Long userId,
            @Valid @RequestBody UserUpdateRequest request
    ) {
        return BaseResponse.onSuccess(userService.updateUser(userId, request.nickname(), request.look()));
    }
}
