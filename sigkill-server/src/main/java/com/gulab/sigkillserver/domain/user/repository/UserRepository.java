package com.gulab.sigkillserver.domain.user.repository;

import static com.gulab.sigkillserver.domain.user.exception.UserErrorCode.USER_NOT_FOUND;

import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.user.model.User;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Repository;

@Repository
public class UserRepository {

    private final Map<Long, User> store = new ConcurrentHashMap<>();

    private final Map<String, Long> sessionIndex = new ConcurrentHashMap<>();

    // 영구 저장하는 이용 기록이 userId로 사람을 구분하므로, 서버를 다시 켜도 겹치지 않게 현재 시각에서 시작한다
    private final AtomicLong idGenerator = new AtomicLong(System.currentTimeMillis());

    public User save(User user) {
        if (user.getUserId() == null) {
            long newId = idGenerator.incrementAndGet();
            user = user.withUserId(newId);
        }
        store.put(user.getUserId(), user);

        if (user.getSessionId() != null) {
            sessionIndex.put(user.getSessionId(), user.getUserId());
        }

        return user;
    }

    public Optional<User> findById(Long userId) {
        return Optional.ofNullable(store.get(userId));
    }

    public User getOrThrow(Long userId) {
        return findById(userId).orElseThrow(() -> new CustomException(USER_NOT_FOUND));
    }

    public Optional<User> findBySessionId(String sessionId) {
        Long userId = sessionIndex.get(sessionId);
        if (userId == null) {
            return Optional.empty();
        }
        return Optional.ofNullable(store.get(userId));
    }

    public void deleteById(Long userId) {
        User removed = store.remove(userId);
        if (removed != null && removed.getSessionId() != null) {
            sessionIndex.remove(removed.getSessionId(), userId);
        }
    }

    public List<User> findAll() {
        return new ArrayList<>(store.values());
    }
}
