package com.gulab.sigkillserver.domain.user.dto.rest.request;

import com.gulab.sigkillserver.domain.user.model.Look;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * 내 정보 수정 요청 DTO
 */
public record UserUpdateRequest(
        @NotBlank String nickname,
        @NotNull @Valid Look look
) {
}
