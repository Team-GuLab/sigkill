package com.gulab.sigkillserver.domain.bot.service;

import static com.gulab.sigkillserver.domain.user.constant.UserConstants.BOT_NICKNAME_PREFIX;

import com.gulab.sigkillserver.domain.user.model.Look;
import com.gulab.sigkillserver.domain.user.model.User;
import com.gulab.sigkillserver.domain.user.model.UserRole;
import com.gulab.sigkillserver.domain.user.repository.UserRepository;
import com.gulab.sigkillserver.domain.user.util.NicknameGenerator;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class BotUserService {

    private final UserRepository userRepository;

    /**
     * @param usedColors 같은 방에서 이미 쓰는 색. 봇끼리 헷갈리지 않게 피한다
     */
    public User createBotUser(Set<Look.Color> usedColors) {
        String nickname = BOT_NICKNAME_PREFIX + NicknameGenerator.generateRandomNickname();
        return userRepository.save(User.create(null, nickname, UserRole.BOT)
                .withLook(Look.random(UserRole.BOT, usedColors)));
    }

    public void deleteBotUser(Long userId) {
        userRepository.deleteById(userId);
    }

    public boolean isBotUser(Long userId) {
        return userRepository.findById(userId)
                .map(User::getRole)
                .map(role -> role == UserRole.BOT)
                .orElse(false);
    }
}
