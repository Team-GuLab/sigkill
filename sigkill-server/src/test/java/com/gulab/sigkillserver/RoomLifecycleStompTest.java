package com.gulab.sigkillserver;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import com.gulab.sigkillserver.domain.game.constant.GameConstants;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.lang.reflect.Type;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;
import java.util.stream.StreamSupport;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.parallel.Execution;
import org.junit.jupiter.api.parallel.ExecutionMode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.messaging.simp.user.SimpUserRegistry;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

/**
 * 실제 서버를 켜고 REST와 STOMP로 접속해, 방에서 튕기거나 갇히던 버그가 다시 생기지 않는지 확인한다.
 * <p>
 * 각 테스트는 자기 방만 쓰므로 동시에 실행한다.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Execution(ExecutionMode.CONCURRENT)
class RoomLifecycleStompTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final HttpClient HTTP = HttpClient.newHttpClient();
    /**
     * 연결이 끊긴 플레이어를 내보내는 시간(테스트 설정 5초)보다 넉넉히 긴 시간
     */
    private static final Duration AFTER_GRACE = Duration.ofSeconds(7);

    @LocalServerPort
    private int port;

    /** 문제가 3개뿐인 테스트 카테고리로 게임을 짧게 한다 */
    private static final String SHORT_GAME_ROOM_TITLE = GameConstants.TEST_ROOM_TITLE_PREFIX + "방";

    @Autowired
    private SimpUserRegistry userRegistry;

    @Test
    void 연결이_끊겨도_대기_시간_안에_다시_연결하면_방에_남는다() throws Exception {
        // given
        Client host = new Client();
        String roomId = host.createRoom(6);
        host.enter(roomId);
        Client guest = new Client();
        guest.join(roomId);
        guest.enter(roomId);
        host.waitForMessage("PLAYER_JOIN", guest);

        // when
        guest.disconnect();
        Thread.sleep(1_000);
        assertThat(guest.join(roomId)).isEqualTo(200);
        guest.enter(roomId);
        Thread.sleep(AFTER_GRACE);

        // then
        assertThat(host.count("PLAYER_LEFT")).isZero();
        assertThat(host.playerIdsInRoom(roomId)).containsExactlyInAnyOrder(host.userId, guest.userId);
    }

    @Test
    void 연결이_끊기고_돌아오지_않으면_방에서_나간다() throws Exception {
        // given
        Client host = new Client();
        String roomId = host.createRoom(6);
        host.enter(roomId);
        Client guest = new Client();
        guest.join(roomId);
        guest.enter(roomId);
        host.waitForMessage("PLAYER_JOIN", guest);

        // when
        guest.disconnect();

        // then
        host.waitForMessage("PLAYER_LEFT", guest);
        assertThat(host.playerIdsInRoom(roomId)).containsExactly(host.userId);
    }

    @Test
    void 탭_두_개_중_하나만_닫으면_방에_남는다() throws Exception {
        // given
        Client host = new Client();
        String roomId = host.createRoom(6);
        host.enter(roomId);
        StompSession secondTab = host.connect();

        // when
        secondTab.disconnect();
        Thread.sleep(AFTER_GRACE);

        // then
        assertThat(host.playerIdsInRoom(roomId)).containsExactly(host.userId);
    }

    @Test
    void 대기방을_나가기_없이_떠나도_새_방을_바로_만들_수_있다() throws Exception {
        // given
        Client host = new Client();
        host.enter(host.createRoom(6));
        host.waitForMessage("PLAYER_JOIN", host);

        // when
        host.disconnect();
        String newRoomId = host.createRoom(6);
        host.enter(newRoomId);
        Thread.sleep(AFTER_GRACE);

        // then
        assertThat(host.playerIdsInRoom(newRoomId)).containsExactly(host.userId);
    }

    @Test
    void 입장이_확정되기_전에_떠나도_다른_방에_바로_들어갈_수_있다() throws Exception {
        // given
        Client host = new Client();
        String roomId = host.createRoom(6);
        host.enter(roomId);
        Client guest = new Client();
        guest.createRoom(6);

        // when
        int status = guest.join(roomId);
        guest.enter(roomId);

        // then
        assertThat(status).isEqualTo(200);
        host.waitForMessage("PLAYER_JOIN", guest);
    }

    @Test
    void 게임_중에_떠나도_새_방을_바로_만들_수_있다() throws Exception {
        // given
        Client host = new Client();
        Client guest = new Client();
        startGame(host, guest);

        // when
        guest.disconnect();
        String newRoomId = guest.createRoom(6);
        guest.enter(newRoomId);

        // then
        assertThat(guest.playerIdsInRoom(newRoomId)).containsExactly(guest.userId);
        host.waitForMessage("PLAYER_LEFT", guest);
    }

    @Test
    void 게임_중에_떠난_플레이어는_게임이_끝나면_방에서_나간다() throws Exception {
        // given
        Client host = new Client();
        Client guest = new Client();
        String roomId = startGame(host, guest);
        host.loadGame();
        guest.loadGame();

        // when
        guest.disconnect();
        Thread.sleep(AFTER_GRACE);
        assertThat(host.count("PLAYER_LEFT")).isZero();

        // then
        host.waitForGameEnd();
        host.waitForMessage("PLAYER_LEFT", guest);
        assertThat(host.playerIdsInRoom(roomId)).containsExactly(host.userId);
    }

    @Test
    void 게임_중에_끊겼다_돌아오면_같은_판에서_풀던_문제를_이어서_푼다() throws Exception {
        // given
        Client host = new Client();
        Client guest = new Client();
        String roomId = startGame(host, guest);
        host.loadGame();
        guest.loadGame();
        JsonNode quizStart = guest.waitForMessage("QUIZ_START");

        // when
        guest.disconnect();
        guest.received.clear();
        guest.enter(roomId);
        guest.loadGame();

        // then
        JsonNode resumed = guest.waitForMessage("QUIZ_START");
        JsonNode quiz = resumed.path("payload").path("quiz");
        JsonNode originalQuiz = quizStart.path("payload").path("quiz");
        assertThat(resumed.path("gameId")).isEqualTo(quizStart.path("gameId"));
        assertThat(quiz.path("quizId")).isEqualTo(originalQuiz.path("quizId"));
        assertThat(quiz.path("choices")).isEqualTo(originalQuiz.path("choices"));
        assertThat(quiz.path("endTime")).isEqualTo(originalQuiz.path("endTime"));
        assertThat(quiz.path("startTime").asLong()).isGreaterThan(originalQuiz.path("startTime").asLong());

        guest.sendJson("/app/game/submit", Map.of("gameId", resumed.path("gameId").asLong(),
                "quizId", quiz.path("quizId").asLong(), "choiceNumber", 2));
        host.waitForMessage("CHOICE_SUBMIT");
        guest.waitForMessage("QUIZ_END");
        // 돌아온 사람에게만 보내고 남아 있던 사람의 화면은 건드리지 않는다
        assertThat(host.count("GAME_START")).isEqualTo(1);
        assertThat(host.count("QUIZ_START")).isEqualTo(1);
    }

    @Test
    void 시작하자마자_한_명이_나가도_첫_문제가_나온다() throws Exception {
        // given
        Client host = new Client();
        Client guest = new Client();
        startGame(host, guest);

        // when
        guest.disconnect();
        host.loadGame();

        // then
        host.waitForMessage("QUIZ_START");
        assertThat(host.count("QUIZ_START")).isEqualTo(1);
    }

    @Test
    void 입장과_목록_조회를_연달아_보내도_빈_목록이_오지_않는다() {
        // given
        int attempts = 400;

        // when
        List<JsonNode> snapshots = IntStream.range(0, attempts).parallel().mapToObj(i -> {
            try {
                Client host = new Client();
                host.enter(host.createRoom(6));
                JsonNode snapshot = host.waitForMessage("ROOM_SNAPSHOT");
                host.disconnect();
                return snapshot;
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }).toList();

        // then
        assertThat(snapshots)
                .hasSize(attempts)
                .allSatisfy(snapshot -> assertThat(snapshot.path("players")).hasSize(1));
    }

    @Test
    void 방장이_내보낸_사람은_방에서_빠지고_다시_들어올_수_없다() throws Exception {
        // given
        Client host = new Client();
        String roomId = host.createRoom(6);
        host.enter(roomId);
        Client guest = new Client();
        guest.join(roomId);
        guest.enter(roomId);
        host.waitForMessage("PLAYER_JOIN", guest);

        // when: 방장이 아닌 사람의 요청은 거절된다
        guest.sendJson("/app/room/kick", Map.of("roomId", roomId, "targetUserId", host.userId));
        assertThat(guest.waitForMessage("ERROR").path("code").asText()).isEqualTo("ONLY_HOST_CAN_KICK");
        host.sendJson("/app/room/kick", Map.of("roomId", roomId, "targetUserId", guest.userId));

        // then
        guest.waitForMessage("PLAYER_LEFT", guest);
        assertThat(guest.messages("PLAYER_LEFT").getLast().path("reason").asText()).isEqualTo("KICKED");
        assertThat(guest.join(roomId)).isEqualTo(403);
        assertThat(host.playerIdsInRoom(roomId)).containsExactly(host.userId);
    }

    @Test
    void 가득_찬_방에_봇을_더_추가해도_방장은_방에_남는다() throws Exception {
        // given
        Client host = new Client();
        String roomId = host.createRoom(2);
        host.enter(roomId);

        // when
        IntStream.range(0, 5).forEach(i -> host.send("/app/room/bot", roomId));

        // then
        await().atMost(5, TimeUnit.SECONDS).until(() -> host.count("ERROR") == 4);
        assertThat(host.messages("ERROR")).allSatisfy(
                error -> assertThat(error.path("code").asText()).isEqualTo("CANNOT_CREATE_BOT"));
        assertThat(host.playerIdsInRoom(roomId)).hasSize(2).contains(host.userId);
    }

    @Test
    void 마지막_자리에_봇과_사람이_동시에_들어와도_한_명만_들어온다() throws Exception {
        for (int i = 0; i < 30; i++) {
            // given
            Client host = new Client();
            String roomId = host.createRoom(2);
            host.enter(roomId);
            host.waitForMessage("PLAYER_JOIN", host);
            Client guest = new Client();

            // when
            CompletableFuture<Integer> guestJoin = CompletableFuture.supplyAsync(() -> guest.join(roomId));
            host.send("/app/room/bot", roomId);
            boolean hasGuestJoined = guestJoin.get(5, TimeUnit.SECONDS) == 200;
            if (hasGuestJoined) {
                guest.enter(roomId);
                host.waitForMessage("PLAYER_JOIN", guest);
                host.waitForMessage("ERROR");
            } else {
                await().atMost(5, TimeUnit.SECONDS).until(() -> host.count("PLAYER_JOIN") == 2);
            }

            // then
            List<Long> playerIds = host.playerIdsInRoom(roomId);
            assertThat(playerIds).hasSize(2).contains(host.userId);
            assertThat(playerIds.contains(guest.userId)).isEqualTo(hasGuestJoined);
            assertThat(host.count("PLAYER_LEFT")).isZero();
        }
    }

    /**
     * 두 명이 방에 들어가 게임을 시작한 상태를 만든다. 로딩 완료는 보내지 않는다
     */
    private String startGame(Client host, Client guest) throws Exception {
        String roomId = host.createRoom(6);
        host.enter(roomId);
        guest.join(roomId);
        guest.enter(roomId);
        host.waitForMessage("PLAYER_JOIN", guest);
        guest.send("/app/room/ready", roomId);
        host.waitForMessage("PLAYER_READY", guest);
        host.send("/app/room/start", roomId);
        host.waitForMessage("GAME_START");
        guest.waitForMessage("GAME_START");
        return roomId;
    }

    /**
     * 브라우저처럼 쿠키로 로그인하고 받은 메시지를 모아 두는 사용자 한 명
     */
    private class Client {

        private final List<JsonNode> received = new CopyOnWriteArrayList<>();
        private final String cookie;
        private final long userId;
        private StompSession session;

        Client() throws Exception {
            HttpResponse<String> response = post("/api/v1/users/guest-login", null, null);
            cookie = response.headers().firstValue("set-cookie").orElseThrow().split(";")[0];
            userId = MAPPER.readTree(response.body()).path("result").path("userId").asLong();
        }

        String createRoom(int capacity) throws Exception {
            String body = MAPPER.writeValueAsString(Map.of("roomTitle", SHORT_GAME_ROOM_TITLE, "capacity", capacity));
            HttpResponse<String> response = post("/api/v1/rooms", cookie, body);
            assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
            return MAPPER.readTree(response.body()).findValue("roomId").asText();
        }

        int join(String roomId) {
            try {
                return post("/api/v1/rooms/" + roomId + "/join", cookie, null).statusCode();
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }

        StompSession connect() throws Exception {
            WebSocketStompClient stompClient = new WebSocketStompClient(new StandardWebSocketClient());
            WebSocketHttpHeaders headers = new WebSocketHttpHeaders();
            headers.add("Cookie", cookie);
            return stompClient.connectAsync("ws://localhost:" + port + "/ws", headers, new StompSessionHandlerAdapter() {
            }).get(10, TimeUnit.SECONDS);
        }

        /**
         * 클라이언트 화면이 방에 들어갈 때와 같은 순서로 보낸다
         */
        void enter(String roomId) throws Exception {
            session = connect();
            subscribe("/user/queue/errors");
            subscribe("/user/queue/room");
            subscribe("/topic/room/" + roomId);
            send("/app/room/join", roomId);
            send("/app/room/snapshot", roomId);
        }

        void loadGame() throws Exception {
            long gameId = waitForMessage("GAME_START").path("gameId").asLong();
            subscribe("/topic/game/" + gameId);
            subscribe("/user/queue/game");
            sendJson("/app/game/load", Map.of("gameId", gameId));
        }

        void send(String destination, String roomId) {
            sendJson(destination, Map.of("roomId", roomId));
        }

        /**
         * 끊기 요청은 바로 끝나지만 서버는 조금 뒤에 알아챈다. 다음 요청이 앞지르지 않도록 서버가 알아챌 때까지 기다린다
         */
        void disconnect() {
            session.disconnect();
            await().atMost(5, TimeUnit.SECONDS).until(() -> userRegistry.getUser(String.valueOf(userId)) == null);
        }

        List<JsonNode> messages(String type) {
            return received.stream().filter(message -> type.equals(message.path("type").asText())).toList();
        }

        long count(String type) {
            return messages(type).size();
        }

        JsonNode waitForMessage(String type) {
            await(type).atMost(30, TimeUnit.SECONDS).until(() -> count(type) > 0);
            return messages(type).getLast();
        }

        /**
         * 모두 탈락해도 마지막 문제까지 진행하므로 다른 메시지보다 오래 기다린다
         */
        void waitForGameEnd() {
            await("GAME_END").atMost(90, TimeUnit.SECONDS).until(() -> count("GAME_END") > 0);
        }

        void waitForMessage(String type, Client player) {
            await(type).atMost(30, TimeUnit.SECONDS).until(() -> messages(type).stream()
                    .anyMatch(message -> message.path("player").path("userId").asLong() == player.userId));
        }

        /**
         * 서버가 알고 있는 지금의 참가자 목록
         */
        List<Long> playerIdsInRoom(String roomId) {
            long before = count("ROOM_SNAPSHOT");
            send("/app/room/snapshot", roomId);
            await().atMost(5, TimeUnit.SECONDS).until(() -> count("ROOM_SNAPSHOT") > before);
            JsonNode players = messages("ROOM_SNAPSHOT").getLast().path("players");
            return StreamSupport.stream(players.spliterator(), false)
                    .map(player -> player.path("userId").asLong())
                    .toList();
        }

        private void sendJson(String destination, Map<String, ?> body) {
            StompHeaders headers = new StompHeaders();
            headers.setDestination(destination);
            headers.set("content-type", "application/json");
            try {
                session.send(headers, MAPPER.writeValueAsBytes(body));
            } catch (IOException e) {
                throw new IllegalStateException(e);
            }
        }

        private void subscribe(String destination) {
            session.subscribe(destination, new StompFrameHandler() {
                @Override
                public Type getPayloadType(StompHeaders headers) {
                    return byte[].class;
                }

                @Override
                public void handleFrame(StompHeaders headers, Object payload) {
                    try {
                        received.add(MAPPER.readTree(new String((byte[]) payload, StandardCharsets.UTF_8)));
                    } catch (IOException e) {
                        throw new IllegalStateException(e);
                    }
                }
            });
        }

        private HttpResponse<String> post(String path, String cookie, String body) throws Exception {
            HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                    .header("Content-Type", "application/json")
                    .POST(body == null
                            ? HttpRequest.BodyPublishers.noBody()
                            : HttpRequest.BodyPublishers.ofString(body));
            if (cookie != null) {
                request.header("Cookie", cookie);
            }
            return HTTP.send(request.build(), HttpResponse.BodyHandlers.ofString());
        }
    }
}
