package com.gulab.sigkillserver.domain.user.service;

import static com.gulab.sigkillserver.domain.user.constant.UserConstants.BOT_NICKNAME_PREFIX;
import static com.gulab.sigkillserver.domain.user.constant.UserConstants.MAX_NICKNAME_LENGTH;
import static com.gulab.sigkillserver.domain.user.exception.UserErrorCode.LOOK_RESERVED;
import static com.gulab.sigkillserver.domain.user.exception.UserErrorCode.NICKNAME_LENGTH_INVALID;
import static com.gulab.sigkillserver.domain.user.exception.UserErrorCode.NICKNAME_RESERVED;

import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.room.repository.PlayerRepository;
import com.gulab.sigkillserver.domain.user.dto.rest.response.UserResponse;
import com.gulab.sigkillserver.domain.user.model.Look;
import com.gulab.sigkillserver.domain.user.model.User;
import com.gulab.sigkillserver.domain.user.model.UserRole;
import com.gulab.sigkillserver.domain.user.repository.UserRepository;
import com.gulab.sigkillserver.domain.user.util.NicknameGenerator;
import jakarta.servlet.http.HttpSession;
import java.util.Collections;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class UserService {

    private final UserRepository userRepository;
    private final PlayerRepository playerRepository;

    /**
     * 비회원 로그인
     */
    public UserResponse loginAsGuest(HttpSession session) {
        // 세션 ID를 userId로 사용
        String sessionId = session.getId();

        User user = getUserBySessionIdOrCreate(sessionId);

        // Spring Security 인증 정보 설정
        UsernamePasswordAuthenticationToken authentication =
                new UsernamePasswordAuthenticationToken(
                        user.getUserId(),
                        null,
                        Collections.singletonList(new SimpleGrantedAuthority(user.getRole().getKey()))
                );

        SecurityContext securityContext = SecurityContextHolder.createEmptyContext();
        securityContext.setAuthentication(authentication);
        SecurityContextHolder.setContext(securityContext);

        // 세션에 SecurityContext 저장
        session.setAttribute(
                HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,
                securityContext
        );
        
        return UserResponse.of(user);
    }

    /**
     * 로그인 세션이 끝난 비회원을 지운다. 다시 쓸 방법이 없는 정보가 서버를 켜 둔 동안 쌓이지 않게 한다
     */
    public void deleteBySessionId(String sessionId) {
        userRepository.findBySessionId(sessionId)
                .map(User::getUserId)
                // 게임은 웹소켓으로 하므로 HTTP 세션이 끝나도 방에 남아 있을 수 있다
                .filter(userId -> playerRepository.findById(userId).isEmpty())
                .ifPresent(userId -> {
                    userRepository.deleteById(userId);
                    log.debug("세션이 끝난 비회원 삭제됨 - action=user-expired, userId={}", userId);
                });
    }

    /**
     * 내 정보 수정. 이미 들어간 방에는 다시 입장할 때 반영된다
     */
    public UserResponse updateUser(Long userId, String nickname, Look look) {
        nickname = nickname.strip();
        validateNickname(nickname);
        if (look.usesBotAccessory()) {
            throw new CustomException(LOOK_RESERVED);
        }

        User user = userRepository.getOrThrow(userId);
        user = userRepository.save(user.withNickname(nickname).withLook(look));
        log.info("사용자 정보 수정됨 - action=user-updated, userId={}, nickname={}, look={}", userId, nickname, look);
        return UserResponse.of(user);
    }

    private void validateNickname(String nickname) {
        if (nickname.isEmpty() || nickname.length() > MAX_NICKNAME_LENGTH) {
            throw new CustomException(NICKNAME_LENGTH_INVALID);
        }
        if (nickname.startsWith(BOT_NICKNAME_PREFIX)) {
            throw new CustomException(NICKNAME_RESERVED);
        }
    }

    private User createUser(String sessionId) {
        String nickname = NicknameGenerator.generateRandomNickname();
        User newUser = User.create(sessionId, nickname, UserRole.GUEST);
        newUser = userRepository.save(newUser);
        log.info("새 비회원 사용자 생성 - userId: {} sessionId: {}, nickname: {}, role: {}",
                newUser.getUserId(), sessionId, nickname, UserRole.GUEST.getKey());
        return newUser;
    }

    private User getUserBySessionIdOrCreate(String sessionId) {
        return userRepository.findBySessionId(sessionId)
                .orElseGet(() -> createUser(sessionId));
    }
}
