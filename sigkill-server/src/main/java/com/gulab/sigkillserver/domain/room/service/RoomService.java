package com.gulab.sigkillserver.domain.room.service;

import static com.gulab.sigkillserver.domain.room.constant.RoomConstants.DEFAULT_CAPACITY;
import static com.gulab.sigkillserver.domain.room.constant.RoomConstants.MAX_CAPACITY;
import static com.gulab.sigkillserver.domain.room.constant.RoomConstants.MAX_ROOM_NUMBER;
import static com.gulab.sigkillserver.domain.room.constant.RoomConstants.MAX_TITLE_LENGTH;
import static com.gulab.sigkillserver.domain.room.constant.RoomConstants.MIN_CAPACITY;
import static com.gulab.sigkillserver.domain.room.constant.RoomConstants.MIN_PLAYERS_TO_START;
import static com.gulab.sigkillserver.domain.room.constant.RoomConstants.MIN_ROOM_NUMBER;
import static com.gulab.sigkillserver.domain.room.exception.PlayerErrorCode.PLAYER_NOT_ACTIVE;
import static com.gulab.sigkillserver.domain.room.exception.PlayerErrorCode.PLAYER_NOT_IN_ANY_ROOM;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.CANNOT_LEAVE_DURING_GAME;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.HOST_CANNOT_KICK_SELF;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.HOST_CANNOT_READY;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.KICKED_FROM_ROOM;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.NOT_ENOUGH_PLAYERS_TO_START;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ONLY_HOST_CAN_KICK;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ONLY_HOST_CAN_START_GAME;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.PLAYERS_NOT_READY;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ROOM_CAPACITY_INVALID;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ROOM_CLOSING;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ROOM_CREATE_ERROR;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ROOM_FULL;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ROOM_ID_ALREADY_EXISTS;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ROOM_IN_GAME;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ROOM_PAGING_PARAMETER_INVALID;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.ROOM_TITLE_INVALID;
import static com.gulab.sigkillserver.domain.room.exception.RoomErrorCode.USER_ALREADY_IN_ROOM;
import static com.gulab.sigkillserver.domain.user.exception.UserErrorCode.USER_NOT_FOUND;

import com.gulab.sigkillserver.common.exception.CustomException;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameStartEvent;
import com.gulab.sigkillserver.domain.game.service.GameService;
import com.gulab.sigkillserver.domain.lock.RoomLockManager;
import com.gulab.sigkillserver.domain.room.dto.rest.response.LeaveRoomResult;
import com.gulab.sigkillserver.domain.room.dto.rest.response.RoomListResponse;
import com.gulab.sigkillserver.domain.room.dto.rest.response.RoomResponse;
import com.gulab.sigkillserver.domain.room.dto.shared.PlayerInfo;
import com.gulab.sigkillserver.domain.room.dto.shared.RoomInfoResponse;
import com.gulab.sigkillserver.domain.room.dto.stomp.event.HostChangedEvent;
import com.gulab.sigkillserver.domain.room.dto.stomp.event.PlayerJoinEvent;
import com.gulab.sigkillserver.domain.room.dto.stomp.event.PlayerLeftEvent;
import com.gulab.sigkillserver.domain.room.dto.stomp.event.PlayerMoveEvent;
import com.gulab.sigkillserver.domain.room.dto.stomp.event.PlayerReadyEvent;
import com.gulab.sigkillserver.domain.room.dto.stomp.event.PlayerUnreadyEvent;
import com.gulab.sigkillserver.domain.room.dto.stomp.event.RoomSnapshotEvent;
import com.gulab.sigkillserver.domain.room.model.Player;
import com.gulab.sigkillserver.domain.room.model.Room;
import com.gulab.sigkillserver.domain.room.repository.PlayerRepository;
import com.gulab.sigkillserver.domain.room.repository.RoomRepository;
import com.gulab.sigkillserver.domain.user.model.User;
import com.gulab.sigkillserver.domain.user.repository.UserRepository;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Room Service
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class RoomService {

    private static final String HOST_CHANGED_REASON_HOST_LEFT = "HOST_LEFT";
    private final RoomRepository roomRepository;
    private final UserRepository userRepository;
    private final PlayerRepository playerRepository;

    private final RoomLockManager roomLockManager;
    private final GameService gameService;

    /**
     * 방 목록 조회
     */
    public RoomListResponse fetchRooms(int page, int size) {
        validatePaginationParameters(page, size);

        Comparator<Room> comparator = Comparator.comparing(this::canJoinRoom).reversed()
                .thenComparing(Room::getCreatedAt, Comparator.reverseOrder());

        List<Room> sortedRooms = roomRepository.findAll().stream()
                .sorted(comparator)
                .toList();

        int totalCount = sortedRooms.size();
        int totalPages = (totalCount + size - 1) / size;
        int offset = page * size;

        // 페이지 범위 초과 시 빈 리스트 반환
        if (offset >= totalCount) {
            return new RoomListResponse(
                    Collections.emptyList(),
                    page,
                    size,
                    totalCount,
                    totalPages,
                    false
            );
        }

        Map<String, Long> playerCountMap = playerRepository.findAll().stream()
                .collect(Collectors.groupingBy(Player::getRoomId, Collectors.counting()));

        List<RoomResponse> roomResponses = sortedRooms.stream()
                .skip(offset)
                .limit(size)
                .map(room -> {
                    int playerCount = playerCountMap.getOrDefault(room.getRoomId(), 0L).intValue();
                    return RoomResponse.of(room, playerCount);
                })
                .toList();

        boolean hasNext = (offset + size) < totalCount;

        return new RoomListResponse(
                roomResponses,
                page,
                size,
                totalCount,
                totalPages,
                hasNext
        );
    }

    private boolean isRoomFull(Room room) {
        return getPlayerCountInRoom(room.getRoomId()) >= room.getCapacity();
    }

    private int getPlayerCountInRoom(String roomId) {
        return playerRepository.countByRoomId(roomId);
    }

    private int getActivePlayerCountInRoom(String roomId) {
        return (int) playerRepository.findAllByRoomId(roomId).stream()
                .filter(Player::isActive)
                .count();
    }

    private boolean canJoinRoom(Room room) {
        return !room.isClosing() && !room.isInGame() && !isRoomFull(room);
    }

    private void validatePaginationParameters(int page, int size) {
        if (page < 0) {
            throw new CustomException(ROOM_PAGING_PARAMETER_INVALID);
        }
        if (size <= 0 || size > 100) {
            throw new CustomException(ROOM_PAGING_PARAMETER_INVALID);
        }
    }

    /**
     * 방 생성
     */
    public synchronized RoomInfoResponse createRoom(String roomTitle, Integer capacity, Long userId) {
        roomTitle = roomTitle.strip();
        int resolvedCapacity = capacity != null ? capacity : DEFAULT_CAPACITY;
        validateRoomCreateRequest(roomTitle, resolvedCapacity);

        User host = getUserOrThrow(userId);
        validateUserNotInRoom(userId);

        int maxAttempts = 100;
        for (int i = 0; i < maxAttempts; i++) {
            try {
                String roomId = generateRoomId();

                Room room = Room.create(roomId, roomTitle, userId, resolvedCapacity);
                room = roomRepository.save(room);

                Player hostPlayer = Player.create(userId, roomId, host.getNickname(), host.getLook());
                playerRepository.create(hostPlayer);

                log.info("'{}' 방 생성됨 - action=room-created, roomId={}, hostId={}, hostNickname={}, capacity={}",
                        room.getRoomTitle(), roomId, userId, host.getNickname(), resolvedCapacity);
                return RoomInfoResponse.of(room);
            } catch (CustomException e) {
                if (ROOM_ID_ALREADY_EXISTS.name().equals(e.getErrorCode().getCode())) {
                    log.debug("Room ID 중복 발생, 재시도 중 (attempt: {}): {}", i + 1, e.getMessage());
                    continue;
                }
                throw e;
            }
        }

        throw new CustomException(ROOM_CREATE_ERROR);
    }

    /**
     * 4자리 랜덤 정수 생성 (1000 ~ 9999)
     */
    private String generateRoomId() {
        return String.valueOf(ThreadLocalRandom.current().nextInt(MIN_ROOM_NUMBER, MAX_ROOM_NUMBER + 1));
    }

    private void validateRoomCreateRequest(String roomTitle, int capacity) {
        if (roomTitle.isBlank() || roomTitle.length() > MAX_TITLE_LENGTH) {
            throw new CustomException(ROOM_TITLE_INVALID);
        }

        if (capacity < MIN_CAPACITY || capacity > MAX_CAPACITY) {
            throw new CustomException(ROOM_CAPACITY_INVALID);
        }
    }

    private void validateUserNotInRoom(Long userId) {
        if (playerRepository.findById(userId).isPresent()) {
            throw new CustomException(USER_ALREADY_IN_ROOM);
        }
    }

    /**
     * 플레이어 방 참가
     */
    public JoinRoomResult joinRoom(String roomId, Long userId) {
        User user = getUserOrThrow(userId);

        JoinRoomResult joinRoomResult = roomLockManager.executeWithLock(roomId, () -> {
            Room room = roomRepository.getOrThrow(roomId);
            Optional<Player> existingPlayer = playerRepository.findById(userId);
            if (existingPlayer.isPresent()) {
                return resolveJoinReplay(room, existingPlayer.get());
            }

            validateRoomJoinable(room);
            if (room.hasKicked(userId)) {
                throw new CustomException(KICKED_FROM_ROOM);
            }
            Player player = Player.create(userId, roomId, user.getNickname(), user.getLook());
            playerRepository.create(player);
            return JoinRoomResult.createdPending(RoomInfoResponse.of(room));
        });

        if (joinRoomResult.isCreatedPending()) {
            log.info("'{}' 방 참가됨 - action=room-joined, roomId={}, userId={}, userNickname={}",
                    joinRoomResult.roomInfoResponse().roomTitle(), roomId, userId, user.getNickname());
        } else {
            log.debug(
                    "'{}' 방 참가 재요청 무시됨 - action=room-join-replayed, roomId={}, userId={}, userNickname={}, outcome={}",
                    joinRoomResult.roomInfoResponse().roomTitle(), roomId, userId, user.getNickname(),
                    joinRoomResult.outcome());
        }

        return joinRoomResult;
    }

    /**
     * 플레이어 방 참가 확정
     */
    public Optional<PlayerJoinEvent> confirmJoin(String roomId, Long userId) {
        return roomLockManager.executeWithLock(roomId, () -> {
            Room room = roomRepository.getOrThrow(roomId);
            Player player = playerRepository.getInRoomOrThrow(userId, roomId);
            if (player.isActive()) {
                return Optional.empty();
            }
            validateRoomNotInGame(room);
            player.activate();
            log.info("'{}' 방 참가 확정됨 - action=room-join-confirmed, roomId={}, userId={}, userNickname={}",
                    room.getRoomTitle(), roomId, userId, player.getNickname());
            return Optional.of(PlayerJoinEvent.of(room, PlayerInfo.of(player, room.getHostId())));
        });
    }

    public boolean expirePendingJoin(String roomId, Long userId) {
        return roomLockManager.executeWithLock(roomId, () -> {
            Player player = playerRepository.findById(userId).orElse(null);
            if (player == null || !roomId.equals(player.getRoomId()) || player.isActive()) {
                return false;
            }
            leaveRoom(roomId, userId);
            return true;
        });
    }

    private JoinRoomResult resolveJoinReplay(Room room, Player player) {
        if (!room.getRoomId().equals(player.getRoomId())) {
            throw new CustomException(USER_ALREADY_IN_ROOM);
        }

        RoomInfoResponse roomInfoResponse = RoomInfoResponse.of(room);
        if (player.isActive()) {
            return JoinRoomResult.replayActive(roomInfoResponse);
        }
        return JoinRoomResult.replayPending(roomInfoResponse);
    }

    private void validateRoomJoinable(Room room) {
        if (room.isClosing()) {
            throw new CustomException(ROOM_CLOSING);
        }
        if (room.isInGame()) {
            throw new CustomException(ROOM_IN_GAME);
        }
        if (isRoomFull(room)) {
            throw new CustomException(ROOM_FULL);
        }
    }

    /**
     * 방 내부 스냅샷 조회
     */
    public RoomSnapshotEvent snapshot(String roomId, Long userId) {
        return roomLockManager.executeWithLock(roomId, () -> {
            Room room = roomRepository.getOrThrow(roomId);
            playerRepository.getInRoomOrThrow(userId, roomId);
            return RoomSnapshotEvent.of(RoomInfoResponse.of(room), buildPlayerInfoList(room));
        });
    }

    private List<PlayerInfo> buildPlayerInfoList(Room room) {
        return playerRepository.findAllByRoomId(room.getRoomId()).stream()
                .filter(Player::isActive)
                .map(p -> PlayerInfo.of(p, room.getHostId()))
                .toList();
    }

    /**
     * 플레이어 방 퇴장
     */
    public LeaveRoomResult leaveRoom(String roomId, Long userId) {
        return leaveRoom(roomId, userId, false);
    }

    /**
     * 연결을 끊고 떠난 플레이어를 게임 중이라도 방에서 내보낸다. 진행 중인 게임에서는 탈락한다
     */
    public LeaveRoomResult abandonRoom(String roomId, Long userId) {
        return leaveRoom(roomId, userId, true);
    }

    /**
     * 방장이 플레이어를 내보낸다. 내보낸 사람은 이 방에 다시 들어올 수 없다
     */
    public LeaveRoomResult kickPlayer(String roomId, Long hostId, Long targetUserId) {
        return roomLockManager.executeWithLock(roomId, () -> {
            Room room = roomRepository.getOrThrow(roomId);
            if (!room.getHostId().equals(hostId)) {
                throw new CustomException(ONLY_HOST_CAN_KICK);
            }
            if (hostId.equals(targetUserId)) {
                throw new CustomException(HOST_CANNOT_KICK_SELF);
            }
            validateRoomNotInGame(room);

            PlayerLeftEvent playerLeftEvent = leaveRoom(roomId, targetUserId).playerLeftEvent();
            room.kick(targetUserId);
            return LeaveRoomResult.of(playerLeftEvent.asKicked());
        });
    }

    private LeaveRoomResult leaveRoom(String roomId, Long userId, boolean isAllowedDuringGame) {
        return roomLockManager.executeWithLock(roomId, () -> {
            Room room = roomRepository.getOrThrow(roomId);
            Player player = playerRepository.getInRoomOrThrow(userId, roomId);
            if (!isAllowedDuringGame && room.isInGame() && player.isActive()) {
                throw new CustomException(CANNOT_LEAVE_DURING_GAME);
            }

            PlayerLeftEvent playerLeftEvent = PlayerLeftEvent.of(player, room.getHostId());
            playerRepository.deleteById(userId);
            List<Player> remainingPlayers = playerRepository.findAllByRoomId(roomId);
            log.info("'{}' 방 퇴장 처리됨 - action=room-left, roomId={}, userId={}, userNickname={}, remainingPlayers={}",
                    room.getRoomTitle(), roomId, userId, player.getNickname(), remainingPlayers.size());

            if (remainingPlayers.isEmpty()) {
                roomRepository.deleteById(roomId);
                return LeaveRoomResult.of(playerLeftEvent);
            }

            boolean isHostLeft = room.getHostId().equals(userId);
            if (isHostLeft) {
                changeHost(room, remainingPlayers);
            }
            RoomClosingStateManager.updateClosingState(room, playerRepository, userRepository);

            Player host = playerRepository.getInRoomOrThrow(room.getHostId(), roomId);
            if (!isHostLeft || !host.isActive()) {
                return LeaveRoomResult.of(playerLeftEvent);
            }
            return LeaveRoomResult.of(playerLeftEvent, HostChangedEvent.of(
                    host, player, room.getHostId(), HOST_CHANGED_REASON_HOST_LEFT));
        });
    }

    /**
     * 호스트 변경
     */
    private void changeHost(Room room, List<Player> remainingPlayers) {
        Player newHost = selectNextHost(remainingPlayers);
        newHost.unready();
        room.changeHost(newHost.getUserId());
    }

    private Player selectNextHost(List<Player> remainingPlayers) {
        Comparator<Player> hostPriorityComparator = Comparator
                .comparing(Player::isActive).reversed()
                .thenComparing(player -> RoomClosingStateManager.isHumanPlayer(player, userRepository), Comparator.reverseOrder())
                .thenComparing(Player::getCreatedAt);

        return remainingPlayers.stream()
                .min(hostPriorityComparator)
                .orElseThrow(() -> new CustomException(PLAYER_NOT_IN_ANY_ROOM));
    }

    /**
     * 플레이어 준비 완료
     */
    public PlayerReadyEvent readyPlayer(String roomId, Long userId) {
        return roomLockManager.executeWithLock(roomId, () -> {
            Room room = roomRepository.getOrThrow(roomId);
            Player player = playerRepository.getInRoomOrThrow(userId, roomId);
            validatePlayerActive(player);
            validatePlayerNotHost(player, room);
            validateRoomNotInGame(room);

            player.ready();
            log.info("'{}' 방 플레이어 준비 완료 - action=player-ready, roomId={}, userId={}, userNickname={}",
                    room.getRoomTitle(), roomId, userId, player.getNickname());
            return PlayerReadyEvent.of(player, room.getHostId(), isAllGuestsReady(room));
        });
    }

    private void validateRoomNotInGame(Room room) {
        if (room.isInGame()) {
            throw new CustomException(ROOM_IN_GAME);
        }
    }

    private boolean isAllGuestsReady(Room room) {
        // 호스트는 준비 상태가 없다
        return playerRepository.findAllByRoomId(room.getRoomId()).stream()
                .filter(player -> player.isActive() && !player.getUserId().equals(room.getHostId()))
                .allMatch(Player::isReady);
    }

    private void validatePlayerNotHost(Player player, Room room) {
        if (room.getHostId().equals(player.getUserId())) {
            throw new CustomException(HOST_CANNOT_READY); // 호스트는 준비 상태가 없음
        }
    }

    private void validatePlayerActive(Player player) {
        if (!player.isActive()) {
            throw new CustomException(PLAYER_NOT_ACTIVE);
        }
    }

    private void validatePlayerHost(Player player, Room room) {
        if (!room.getHostId().equals(player.getUserId())) {
            throw new CustomException(ONLY_HOST_CAN_START_GAME);
        }
    }

    /**
     * 플레이어 준비 취소
     */
    public PlayerUnreadyEvent unreadyPlayer(String roomId, Long userId) {
        return roomLockManager.executeWithLock(roomId, () -> {
            Room room = roomRepository.getOrThrow(roomId);
            Player player = playerRepository.getInRoomOrThrow(userId, roomId);
            validatePlayerActive(player);
            validatePlayerNotHost(player, room);
            validateRoomNotInGame(room);
            player.unready();
            log.info("'{}' 방 플레이어 준비 취소 - action=player-unready, roomId={}, userId={}, userNickname={}",
                    room.getRoomTitle(), roomId, userId, player.getNickname());
            return PlayerUnreadyEvent.of(player, room.getHostId());
        });
    }

    /**
     * 대기방에서 다른 칸으로 이동. 게임 중에는 답을 제출해 이동한다
     */
    public PlayerMoveEvent movePlayer(String roomId, Long userId, int choiceNumber) {
        return roomLockManager.executeWithLock(roomId, () -> {
            Room room = roomRepository.getOrThrow(roomId);
            Player player = playerRepository.getInRoomOrThrow(userId, roomId);
            validatePlayerActive(player);
            validateRoomNotInGame(room);
            player.moveTo(choiceNumber);
            return PlayerMoveEvent.of(player, room.getHostId());
        });
    }

    /**
     * 게임 시작
     */
    public GameStartEvent startGame(String roomId, Long userId) {
        return roomLockManager.executeWithLock(roomId, () -> {
            Room room = roomRepository.getOrThrow(roomId);
            Player player = playerRepository.getInRoomOrThrow(userId, roomId);
            validateRoomNotInGame(room);
            validatePlayerActive(player);
            validatePlayerHost(player, room);
            validatePlayerCountOverMinimum(room);
            if (!isAllGuestsReady(room)) {
                throw new CustomException(PLAYERS_NOT_READY);
            }
            GameStartEvent gameStartEvent = gameService.startGame(room);
            log.info("'{}' 방 게임 시작됨 - action=game-started, roomId={}, gameId={}, hostId={}, hostNickname={}",
                    room.getRoomTitle(), roomId, gameStartEvent.gameId(), userId, player.getNickname());
            return gameStartEvent;
        });
    }

    private void validatePlayerCountOverMinimum(Room room) {
        int playerCount = getActivePlayerCountInRoom(room.getRoomId());
        if (playerCount < MIN_PLAYERS_TO_START) {
            throw new CustomException(NOT_ENOUGH_PLAYERS_TO_START);
        }
    }

    private User getUserOrThrow(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new CustomException(USER_NOT_FOUND));
    }

    public enum JoinRoomOutcome {
        CREATED_PENDING,
        REPLAY_PENDING,
        REPLAY_ACTIVE
    }

    public record JoinRoomResult(
            RoomInfoResponse roomInfoResponse,
            JoinRoomOutcome outcome
    ) {
        public static JoinRoomResult createdPending(RoomInfoResponse roomInfoResponse) {
            return new JoinRoomResult(roomInfoResponse, JoinRoomOutcome.CREATED_PENDING);
        }

        public static JoinRoomResult replayPending(RoomInfoResponse roomInfoResponse) {
            return new JoinRoomResult(roomInfoResponse, JoinRoomOutcome.REPLAY_PENDING);
        }

        public static JoinRoomResult replayActive(RoomInfoResponse roomInfoResponse) {
            return new JoinRoomResult(roomInfoResponse, JoinRoomOutcome.REPLAY_ACTIVE);
        }

        public boolean isCreatedPending() {
            return outcome == JoinRoomOutcome.CREATED_PENDING;
        }
    }
}
