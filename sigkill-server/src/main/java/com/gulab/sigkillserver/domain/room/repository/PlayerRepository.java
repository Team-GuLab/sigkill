package com.gulab.sigkillserver.domain.room.repository;

import static com.gulab.sigkillserver.domain.room.exception.PlayerErrorCode.PLAYER_NOT_IN_ANY_ROOM;
import static com.gulab.sigkillserver.domain.room.exception.PlayerErrorCode.PLAYER_NOT_IN_ROOM;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.USER_ALREADY_IN_ROOM;

import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.room.model.Player;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Repository;

@Repository
public class PlayerRepository {

    private final Map<Long, Player> store = new ConcurrentHashMap<>();

    public Optional<Player> findById(Long userId) {
        return Optional.ofNullable(store.get(userId));
    }

    public Player getInRoomOrThrow(Long userId, String roomId) {
        Player player = findById(userId).orElseThrow(() -> new CustomException(PLAYER_NOT_IN_ANY_ROOM));
        if (!player.getRoomId().equals(roomId)) {
            throw new CustomException(PLAYER_NOT_IN_ROOM);
        }
        return player;
    }

    public Player create(Player player) {
        Player existing = store.putIfAbsent(player.getUserId(), player);
        if (existing != null) {
            throw new CustomException(USER_ALREADY_IN_ROOM);
        }
        return player;
    }

    public void deleteById(Long userId) {
        store.remove(userId);
    }

    public List<Player> findAll() {
        return store.values().stream().toList();
    }

    public List<Player> findAllByRoomId(String roomId) {
        return store.values().stream()
                .filter(p -> p.getRoomId().equals(roomId))
                .toList();
    }

    public int countByRoomId(String roomId) {
        return (int) store.values().stream()
                .filter(p -> p.getRoomId().equals(roomId))
                .count();
    }

    public boolean existsByRoomIdAndUserId(String roomId, Long userId) {
        Player player = store.get(userId);
        return player != null && player.getRoomId().equals(roomId);
    }

    public int clear() {
        int removedCount = store.size();
        store.clear();
        return removedCount;
    }
}
