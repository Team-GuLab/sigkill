package com.gulab.sigkillserver.domain.room.model;

import com.gulab.sigkillserver.common.BaseEntity;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import lombok.Getter;

/**
 * 방 정보
 */
@Getter
public class Room extends BaseEntity {

    private final String roomId;
    private final String roomTitle;
    private final Integer capacity;
    private Long hostId;
    private RoomStatus status = RoomStatus.WAITING;
    private boolean closing;
    /**
     * 이 방에서 이미 낸 퀴즈. 다음 게임에서 같은 퀴즈가 나오지 않게 한다
     */
    private final Set<Long> askedQuizIds = new HashSet<>();
    /**
     * 방장이 내보낸 사람. 이 방에는 다시 들어올 수 없다
     */
    private final Set<Long> kickedUserIds = new HashSet<>();

    private Room(String roomId, String roomTitle, Long hostId, Integer capacity) {
        this.roomId = roomId;
        this.roomTitle = roomTitle;
        this.hostId = hostId;
        this.capacity = capacity;
    }

    /**
     * 새 방 생성
     *
     * @param id       방 ID (4자리 랜덤 숫자)
     * @param title    방 제목
     * @param hostId   방장 User ID
     * @param capacity 최대 수용 인원
     * @return 생성된 Room 객체
     */
    public static Room create(String id, String title, Long hostId, Integer capacity) {
        return new Room(id, title, hostId, capacity);
    }

    public boolean isInGame() {
        return status == RoomStatus.INGAME;
    }

    public boolean isHost(Long userId) {
        return hostId.equals(userId);
    }

    public boolean isFull(int playerCount) {
        return playerCount >= capacity;
    }

    public boolean canJoin(int playerCount) {
        return !closing && !isInGame() && !isFull(playerCount);
    }

    /**
     * 게임 시작 (상태를 INGAME으로 변경)
     */
    public void startGame() {
        this.status = RoomStatus.INGAME;
        this.closing = false;
    }

    /**
     * 게임 종료 (상태를 WAITING으로 변경)
     */
    public void endGame() {
        this.status = RoomStatus.WAITING;
        this.closing = false;
    }

    /**
     * 호스트 변경
     */
    public void changeHost(Long newHostId) {
        this.hostId = newHostId;
    }

    public void kick(Long userId) {
        kickedUserIds.add(userId);
    }

    public boolean hasKicked(Long userId) {
        return kickedUserIds.contains(userId);
    }

    public Set<Long> getAskedQuizIds() {
        return Set.copyOf(askedQuizIds);
    }

    public void addAskedQuizzes(List<Long> quizIds) {
        askedQuizIds.addAll(quizIds);
    }

    public void clearAskedQuizzes() {
        askedQuizIds.clear();
    }

    /**
     * 대기 중인 방에 봇만 남으면 닫는다
     */
    public void updateClosing(List<Player> players) {
        this.closing = !isInGame() && !players.isEmpty() && players.stream().allMatch(Player::isBot);
    }
}
