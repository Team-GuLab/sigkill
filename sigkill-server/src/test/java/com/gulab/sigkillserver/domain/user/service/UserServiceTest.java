package com.gulab.sigkillserver.domain.user.service;

import static com.gulab.sigkillserver.domain.user.constant.UserConstants.MAX_NICKNAME_LENGTH;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.room.model.Player;
import com.gulab.sigkillserver.domain.room.repository.PlayerRepository;
import com.gulab.sigkillserver.domain.user.dto.rest.response.UserResponse;
import com.gulab.sigkillserver.domain.user.exception.UserErrorCode;
import com.gulab.sigkillserver.domain.user.model.Look;
import com.gulab.sigkillserver.domain.user.model.User;
import com.gulab.sigkillserver.domain.user.model.UserRole;
import com.gulab.sigkillserver.domain.user.repository.UserRepository;
import jakarta.servlet.http.HttpSession;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;

class UserServiceTest {

    private static final String TEST_SESSION_ID = "test-session-123";
    private static final String TEST_NICKNAME = "테스트닉네임";
    private static final UserRole TEST_ROLE = UserRole.GUEST;
    private static final Look TEST_LOOK = new Look(Look.Color.PINK, Look.Accessory.CAP);
    private UserService userService;
    private UserRepository userRepository;
    private PlayerRepository playerRepository;
    private HttpSession mockSession;

    @BeforeEach
    void setup() {
        userRepository = new UserRepository();
        playerRepository = new PlayerRepository();
        userService = new UserService(userRepository, playerRepository);
        mockSession = mock(HttpSession.class);
        SecurityContextHolder.clearContext();
    }

    /**
     * User 객체를 생성하고 저장
     */
    private User createAndSaveUser(String sessionId, String nickname) {
        User user = User.create(sessionId, nickname, TEST_ROLE);
        return userRepository.save(user);
    }

    /**
     * 특정 세션 ID로 게스트 로그인 수행
     */
    private UserResponse createGuestUserWithSession(String sessionId) {
        HttpSession session = mock(HttpSession.class);
        when(session.getId()).thenReturn(sessionId);
        SecurityContextHolder.clearContext();
        return userService.loginAsGuest(session);
    }

    @Nested
    class 비회원_로그인_기능 {

        @Test
        void 새로운_세션으로_로그인_시_사용자가_생성된다() {
            // Given
            when(mockSession.getId()).thenReturn(TEST_SESSION_ID);

            // When
            UserResponse response = userService.loginAsGuest(mockSession);

            // Then
            assertThat(response).isNotNull();
            assertThat(response.userId()).isNotNull();
            assertThat(response.nickname()).isNotBlank();

            Optional<User> savedUser = userRepository.findBySessionId(TEST_SESSION_ID);
            assertThat(savedUser).isPresent();
            assertThat(savedUser.get().getUserId()).isNotNull();
            assertThat(savedUser.get().getUserId()).isEqualTo(response.userId());
            assertThat(savedUser.get().getSessionId()).isEqualTo(TEST_SESSION_ID);
            assertThat(savedUser.get().getRole()).isEqualTo(UserRole.GUEST);
        }

        @Test
        void 기존_세션으로_로그인_시_기존_사용자_정보를_반환한다() {
            // Given
            User existingUser = createAndSaveUser(TEST_SESSION_ID, TEST_NICKNAME);
            when(mockSession.getId()).thenReturn(TEST_SESSION_ID);

            // When
            UserResponse response = userService.loginAsGuest(mockSession);

            // Then
            assertThat(response).isNotNull();
            assertThat(response.userId()).isEqualTo(existingUser.getUserId());
            assertThat(response.nickname()).isEqualTo(TEST_NICKNAME);
            assertThat(userRepository.findAll()).hasSize(1);
        }

        @Test
        void 로그인_후_SecurityContext가_올바르게_설정된다() {
            // Given
            when(mockSession.getId()).thenReturn(TEST_SESSION_ID);

            // When
            userService.loginAsGuest(mockSession);

            // Then
            SecurityContext securityContext = SecurityContextHolder.getContext();
            assertThat(securityContext).isNotNull();

            Authentication authentication = securityContext.getAuthentication();
            assertThat(authentication).isNotNull();

            User savedUser = userRepository.findBySessionId(TEST_SESSION_ID).orElseThrow();
            assertThat(authentication.getPrincipal()).isEqualTo(savedUser.getUserId());
            assertThat(authentication.getAuthorities())
                    .extracting("authority")
                    .contains(UserRole.GUEST.getKey());
        }

        @Test
        void 로그인_후_세션에_SecurityContext가_저장된다() {
            // Given
            when(mockSession.getId()).thenReturn(TEST_SESSION_ID);

            // When
            userService.loginAsGuest(mockSession);

            // Then
            verify(mockSession, times(1)).setAttribute(
                    eq(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY),
                    any(SecurityContext.class)
            );
        }

        @Test
        void 생성된_닉네임은_공백을_포함한다() {
            // Given
            when(mockSession.getId()).thenReturn(TEST_SESSION_ID);

            // When
            UserResponse response = userService.loginAsGuest(mockSession);

            // Then
            assertThat(response.nickname()).contains(" ");
        }

        @Test
        void 생성된_사용자의_역할은_GUEST이다() {
            // Given
            when(mockSession.getId()).thenReturn(TEST_SESSION_ID);

            // When
            userService.loginAsGuest(mockSession);

            // Then
            User savedUser = userRepository.findBySessionId(TEST_SESSION_ID).orElseThrow();
            assertThat(savedUser.getRole()).isEqualTo(UserRole.GUEST);
            assertThat(savedUser.getRole().getKey()).isEqualTo("ROLE_GUEST");
        }

        @Test
        void 다른_세션으로_로그인_시_각각_다른_사용자가_생성된다() {
            // Given
            String sessionId1 = "session-1";
            String sessionId2 = "session-2";
            HttpSession mockSession1 = mock(HttpSession.class);
            HttpSession mockSession2 = mock(HttpSession.class);
            when(mockSession1.getId()).thenReturn(sessionId1);
            when(mockSession2.getId()).thenReturn(sessionId2);

            // When
            UserResponse response1 = userService.loginAsGuest(mockSession1);
            SecurityContextHolder.clearContext();
            UserResponse response2 = userService.loginAsGuest(mockSession2);

            // Then
            assertThat(userRepository.findAll()).hasSize(2);
            assertThat(userRepository.findBySessionId(sessionId1)).isPresent();
            assertThat(userRepository.findBySessionId(sessionId2)).isPresent();
            assertThat(response1.userId()).isNotEqualTo(response2.userId());
        }

        @Test
        void 기존_사용자로_재로그인_시_닉네임이_변경되지_않는다() {
            // Given
            String originalNickname = "원래닉네임";
            User existingUser = createAndSaveUser(TEST_SESSION_ID, originalNickname);
            when(mockSession.getId()).thenReturn(TEST_SESSION_ID);

            // When
            UserResponse response = userService.loginAsGuest(mockSession);

            // Then
            assertThat(response.userId()).isEqualTo(existingUser.getUserId());
            assertThat(response.nickname()).isEqualTo(originalNickname);
            User user = userRepository.findBySessionId(TEST_SESSION_ID).orElseThrow();
            assertThat(user.getUserId()).isEqualTo(existingUser.getUserId());
            assertThat(user.getNickname()).isEqualTo(originalNickname);
        }
    }

    @Nested
    class 내_정보_수정 {

        @Test
        void 앞뒤_공백을_빼고_이름을_바꾼다() {
            // Given
            User user = createAndSaveUser(TEST_SESSION_ID, TEST_NICKNAME);

            // When
            UserResponse response = userService.updateUser(user.getUserId(), "  새 이름 ", TEST_LOOK);

            // Then
            assertThat(response).isEqualTo(new UserResponse(user.getUserId(), "새 이름", TEST_LOOK));
            User savedUser = userRepository.findBySessionId(TEST_SESSION_ID).orElseThrow();
            assertThat(savedUser.getNickname()).isEqualTo("새 이름");
            assertThat(savedUser.getLook()).isEqualTo(TEST_LOOK);
            assertThat(savedUser.getRole()).isEqualTo(TEST_ROLE);
            assertThat(userRepository.findAll()).hasSize(1);
        }

        @Test
        void 봇_전용_장신구는_쓸_수_없다() {
            // Given
            User user = createAndSaveUser(TEST_SESSION_ID, TEST_NICKNAME);
            Look botLook = new Look(Look.Color.BLUE, Look.Accessory.ANTENNA);

            // When & Then
            assertThatThrownBy(() -> userService.updateUser(user.getUserId(), "새 이름", botLook))
                    .isInstanceOfSatisfying(CustomException.class, e ->
                            assertThat(e.getErrorCode().getCode()).isEqualTo(UserErrorCode.LOOK_RESERVED.name()));
            assertThat(userRepository.findById(user.getUserId()).orElseThrow().getLook()).isEqualTo(user.getLook());
        }

        @Test
        void 외형은_색과_장신구만_전달한다() throws Exception {
            // When & Then
            assertThat(new ObjectMapper().writeValueAsString(TEST_LOOK))
                    .isEqualTo("{\"color\":\"PINK\",\"accessory\":\"CAP\"}");
        }

        @RepeatedTest(50)
        void 봇만_안테나를_달고_태어난다() {
            // When & Then
            assertThat(Look.random(UserRole.BOT).usesBotAccessory()).isTrue();
            assertThat(Look.random(UserRole.GUEST).usesBotAccessory()).isFalse();
        }

        @Test
        void 최대_길이의_이름을_쓸_수_있다() {
            // Given
            Long userId = createAndSaveUser(TEST_SESSION_ID, TEST_NICKNAME).getUserId();
            String nickname = "가".repeat(MAX_NICKNAME_LENGTH);

            // When
            UserResponse response = userService.updateUser(userId, nickname, TEST_LOOK);

            // Then
            assertThat(response.nickname()).isEqualTo(nickname);
        }

        @ParameterizedTest
        @ValueSource(strings = {"", "   ", "가나다라마바사아자차카타파", "[봇]사람"})
        void 쓸_수_없는_이름이면_바꾸지_않는다(String nickname) {
            // Given
            Long userId = createAndSaveUser(TEST_SESSION_ID, TEST_NICKNAME).getUserId();

            // When & Then
            assertThatThrownBy(() -> userService.updateUser(userId, nickname, TEST_LOOK))
                    .isInstanceOf(CustomException.class);
            assertThat(userRepository.findById(userId).orElseThrow().getNickname()).isEqualTo(TEST_NICKNAME);
        }

        @Test
        void 없는_사용자면_예외가_발생한다() {
            // When & Then
            assertThatThrownBy(() -> userService.updateUser(999L, "새 이름", TEST_LOOK))
                    .isInstanceOfSatisfying(CustomException.class, e ->
                            assertThat(e.getErrorCode().getCode()).isEqualTo(UserErrorCode.USER_NOT_FOUND.name()));
        }
    }

    @Nested
    class 닉네임_생성_규칙 {

        @Test
        void 여러_사용자_생성_시_각각_다른_닉네임이_생성된다() {
            // Given & When
            UserResponse response1 = createGuestUserWithSession("session-1");
            UserResponse response2 = createGuestUserWithSession("session-2");
            UserResponse response3 = createGuestUserWithSession("session-3");
            UserResponse response4 = createGuestUserWithSession("session-4");
            UserResponse response5 = createGuestUserWithSession("session-5");

            // Then
            long distinctCount = java.util.stream.Stream.of(
                    response1.nickname(),
                    response2.nickname(),
                    response3.nickname(),
                    response4.nickname(),
                    response5.nickname()
            ).distinct().count();

            assertThat(distinctCount).isGreaterThanOrEqualTo(2);
        }
    }

    @Test
    void 서버를_다시_켜도_예전_세션의_userId와_겹치지_않는다() throws InterruptedException {
        // given
        long oldUserId = createGuestUserWithSession("old-session").userId();
        Thread.sleep(5);
        UserRepository restarted = new UserRepository();

        // when
        User newUser = restarted.save(User.create("new-session", TEST_NICKNAME, TEST_ROLE));

        // then
        assertThat(newUser.getUserId()).isNotEqualTo(oldUserId);
    }

    @Nested
    class DeleteBySessionIdTests {

        @Test
        void 세션이_끝난_비회원을_지운다() {
            User user = createAndSaveUser(TEST_SESSION_ID, TEST_NICKNAME);

            userService.deleteBySessionId(TEST_SESSION_ID);

            assertThat(userRepository.findById(user.getUserId())).isEmpty();
            assertThat(userRepository.findBySessionId(TEST_SESSION_ID)).isEmpty();
        }

        @Test
        void 방에_있는_비회원은_지우지_않는다() {
            User user = createAndSaveUser(TEST_SESSION_ID, TEST_NICKNAME);
            playerRepository.create(Player.create(user, "1001"));

            userService.deleteBySessionId(TEST_SESSION_ID);

            assertThat(userRepository.findById(user.getUserId())).isPresent();
        }

        @Test
        void 로그인하지_않은_세션이_끝나면_아무도_지우지_않는다() {
            createAndSaveUser(TEST_SESSION_ID, TEST_NICKNAME);

            userService.deleteBySessionId("다른 세션");

            assertThat(userRepository.findAll()).hasSize(1);
        }
    }
}
