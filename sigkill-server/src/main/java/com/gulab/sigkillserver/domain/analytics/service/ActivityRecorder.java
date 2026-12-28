package com.gulab.sigkillserver.domain.analytics.service;

import com.gulab.sigkillserver.domain.analytics.model.EventType;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameEndEvent;
import com.gulab.sigkillserver.domain.game.dto.stomp.event.GameStartEvent;
import com.gulab.sigkillserver.domain.user.dto.rest.request.DeviceInfo;
import com.gulab.sigkillserver.domain.user.dto.rest.response.UserResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import lombok.RequiredArgsConstructor;
import org.apache.commons.lang3.StringUtils;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpHeaders;
import org.springframework.messaging.simp.user.SimpUserRegistry;
import org.springframework.stereotype.Component;

/**
 * 누가 들어와서 게임을 시작하고 끝냈는지 이벤트 로그에 남긴다. 봇은 남기지 않는다
 */
@Component
@RequiredArgsConstructor
public class ActivityRecorder {

    private static final int MAX_USER_AGENT_LENGTH = 300;

    private final EventLog eventLog;
    private final VisitorCookie visitorCookie;
    private final SimpUserRegistry connectedUsers;

    /** 게임 번호는 서버를 켤 때마다 1부터 다시 시작하므로 앞에 붙여 구분한다 */
    private final String serverRunId = Long.toString(System.currentTimeMillis(), Character.MAX_RADIX);
    /** userId는 로그인할 때마다 바뀔 수 있어 브라우저의 ID와 잇는다. 봇은 로그인하지 않아 여기에 없다 */
    private final Map<Long, String> visitorIds = new ConcurrentHashMap<>();

    public void recordVisit(UserResponse user, DeviceInfo device,
                            HttpServletRequest request, HttpServletResponse response) {
        String visitorId = visitorCookie.findOrIssue(request, response);
        visitorIds.put(user.userId(), visitorId);

        Map<String, Object> data = new HashMap<>();
        data.put("nickname", user.nickname());
        data.put("ip", request.getRemoteAddr());
        data.put("userAgent", StringUtils.left(request.getHeader(HttpHeaders.USER_AGENT), MAX_USER_AGENT_LENGTH));
        if (device != null) {
            data.put("browserId", device.browserId());
            data.put("screen", device.screen());
            data.put("language", device.language());
            data.put("timezone", device.timezone());
        }
        eventLog.append(EventType.VISIT, visitorId, data);
    }

    @EventListener
    public void onGameStarted(GameStartEvent event) {
        event.payload().players().forEach(player ->
                recordGame(EventType.GAME_START, event.gameId(), player.userId(), player.nickname()));
    }

    @EventListener
    public void onGameEnded(GameEndEvent event) {
        // 게임 중에 창을 닫은 사람도 순위에는 있으므로 접속 중인 사람만 완료로 본다
        event.payload().rankings().stream()
                .filter(player -> connectedUsers.getUser(player.userId().toString()) != null)
                .forEach(player ->
                        recordGame(EventType.GAME_COMPLETE, event.gameId(), player.userId(), player.nickname()));
    }

    private void recordGame(EventType type, Long gameId, Long userId, String nickname) {
        String visitorId = visitorIds.get(userId);
        if (visitorId != null) {
            eventLog.append(type, visitorId, Map.of("gameId", serverRunId + "-" + gameId, "nickname", nickname));
        }
    }
}
