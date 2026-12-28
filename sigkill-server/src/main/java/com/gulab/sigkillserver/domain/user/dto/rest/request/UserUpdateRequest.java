package com.gulab.sigkillserver.domain.user.dto.rest.request;

import jakarta.validation.constraints.NotBlank;

/**
 * 내 정보 수정 요청 DTO
 */
public record UserUpdateRequest(
        @NotBlank String nickname
) {
}
