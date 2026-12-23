package com.gulab.sigkillserver.domain.user.repository;

import com.gulab.sigkillserver.domain.user.model.User;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Repository;

@Repository
public class UserMemoryRepository implements UserRepository {

    private final Map<Long, User> store = new ConcurrentHashMap<>();

    private final Map<String, Long> sessionIndex = new ConcurrentHashMap<>();

    // 로그인 세션은 Redis에 남으므로, 서버를 다시 켜도 예전 세션의 userId와 겹치지 않게 현재 시각에서 시작한다
    private final AtomicLong idGenerator = new AtomicLong(System.currentTimeMillis());

    @Override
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

    @Override
    public Optional<User> findById(Long userId) {
        return Optional.ofNullable(store.get(userId));
    }

    @Override
    public Optional<User> findBySessionId(String sessionId) {
        Long userId = sessionIndex.get(sessionId);
        if (userId == null) {
            return Optional.empty();
        }
        return Optional.ofNullable(store.get(userId));
    }

    @Override
    public void deleteById(Long userId) {
        User removed = store.remove(userId);
        if (removed != null && removed.getSessionId() != null) {
            sessionIndex.remove(removed.getSessionId(), userId);
        }
    }

    @Override
    public List<User> findAll() {
        return new ArrayList<>(store.values());
    }

    @Override
    public synchronized int clear() {
        int removedCount = store.size();
        store.clear();
        sessionIndex.clear();
        return removedCount;
    }
}
