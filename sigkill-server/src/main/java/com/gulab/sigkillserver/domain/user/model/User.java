package com.gulab.sigkillserver.domain.user.model;

import lombok.Getter;
import lombok.With;

/**
 * 서비스 전체 사용자 정보
 */
@Getter
public class User {

    @With
    private final Long userId;
    private final String sessionId;
    @With
    private final String nickname;
    private final UserRole role;
    @With
    private final Look look;

    private User(Long userId, String sessionId, String nickname, UserRole userRole, Look look) {
        this.userId = userId;
        this.sessionId = sessionId;
        this.nickname = nickname;
        this.role = userRole;
        this.look = look;
    }

    public static User create(String sessionId, String nickname, UserRole userRole) {
        return new User(null, sessionId, nickname, userRole, Look.random(userRole));
    }
}
