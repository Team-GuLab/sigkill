package com.gulab.sigkillserver.domain.user.dto.rest.response;

import com.gulab.sigkillserver.domain.user.model.Look;
import com.gulab.sigkillserver.domain.user.model.User;

public record UserResponse(Long userId, String nickname, Look look) {

    public static UserResponse of(User user) {
        return new UserResponse(user.getUserId(), user.getNickname(), user.getLook());
    }
}
