package com.gulab.sigkillserver.domain.user.model;

import com.gulab.sigkillserver.common.BaseEntity;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.With;

/**
 * 서비스 전체 사용자 정보
 */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class User extends BaseEntity {

    @With
    private Long userId;
    private String sessionId;
    @With
    private String nickname;
    private UserRole role;
    @With
    private Look look;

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
