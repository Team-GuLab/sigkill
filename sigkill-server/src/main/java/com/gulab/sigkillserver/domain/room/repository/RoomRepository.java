package com.gulab.sigkillserver.domain.room.repository;

import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ROOM_NOT_FOUND;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ROOM_ID_ALREADY_EXISTS;

import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.room.model.Room;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Repository;

@Repository
public class RoomRepository {

    private final Map<String, Room> store = new ConcurrentHashMap<>();

    public Room save(Room room) {
        Room existing = store.putIfAbsent(room.getRoomId(), room);
        if (existing != null) {
            throw new CustomException(ROOM_ID_ALREADY_EXISTS);
        }
        return room;
    }

    public Optional<Room> findById(String roomId) {
        return Optional.ofNullable(store.get(roomId));
    }

    public Room getOrThrow(String roomId) {
        return findById(roomId).orElseThrow(() -> new CustomException(ROOM_NOT_FOUND));
    }

    public List<Room> findAll() {
        return new java.util.ArrayList<>(store.values());
    }

    public long count() {
        return store.size();
    }

    public void deleteById(String roomId) {
        store.remove(roomId);
    }

    public int clear() {
        int removedCount = store.size();
        store.clear();
        return removedCount;
    }
}
