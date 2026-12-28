package com.gulab.sigkillserver.domain.user.model;

import lombok.Getter;
import lombok.RequiredArgsConstructor;

/**
 * 사용자 권한
 */
@Getter
@RequiredArgsConstructor
public enum UserRole {
    GUEST("ROLE_GUEST"),
    BOT("ROLE_BOT");

    private final String key;
}
