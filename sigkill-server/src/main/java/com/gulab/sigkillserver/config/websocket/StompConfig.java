package com.gulab.sigkillserver.config.websocket;

import com.gulab.sigkillserver.config.AppProfileProperties;
import com.gulab.sigkillserver.config.security.StompHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.session.web.socket.config.annotation.AbstractSessionWebSocketMessageBrokerConfigurer;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;

@Configuration
@EnableWebSocketMessageBroker
@RequiredArgsConstructor
@SuppressWarnings("rawtypes")
public class StompConfig extends AbstractSessionWebSocketMessageBrokerConfigurer {

    private static final long HEARTBEAT_INTERVAL_MILLIS = 10_000L;
    private static final int MIN_CHANNEL_CORE_POOL_SIZE = 8;
    private static final int MIN_CHANNEL_MAX_POOL_SIZE = 16;
    private static final int CHANNEL_QUEUE_CAPACITY = 10_000;
    private static final int CHANNEL_KEEP_ALIVE_SECONDS = 60;
    private final StompHandler stompHandler;
    private final AppProfileProperties appProfileProperties;

    @Override
    protected void configureStompEndpoints(StompEndpointRegistry registry) {
        // 한 사용자가 연달아 보낸 요청(구독 → 입장 → 목록 조회)을 보낸 순서대로 처리한다
        registry.setPreserveReceiveOrder(true);
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns(appProfileProperties.getWebSocket().getAllowedOriginPatterns().toArray(String[]::new));
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic", "/queue")
                .setTaskScheduler(stompHeartbeatTaskScheduler())
                .setHeartbeatValue(new long[]{HEARTBEAT_INTERVAL_MILLIS, HEARTBEAT_INTERVAL_MILLIS});
        registry.setApplicationDestinationPrefixes("/app");
        // 이벤트가 발생한 순서대로 클라이언트에 도착하게 한다
        registry.setPreservePublishOrder(true);
    }

    @Bean
    public TaskScheduler stompHeartbeatTaskScheduler() {
        ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
        scheduler.setPoolSize(2);
        scheduler.setThreadNamePrefix("stomp-heartbeat-");
        scheduler.initialize();
        return scheduler;
    }

    // WebSocket connect, subscribe, disconnect 시에는 http 헤더 및 메시지를 넣을 수 있으므로 StompHandler에서 인증 처리
    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        super.configureClientInboundChannel(registration);
        registration.interceptors(stompHandler);
        configureClientChannelExecutor(registration);
    }

    @Override
    public void configureClientOutboundChannel(ChannelRegistration registration) {
        super.configureClientOutboundChannel(registration);
        configureClientChannelExecutor(registration);
    }

    private void configureClientChannelExecutor(ChannelRegistration registration) {
        int availableProcessors = Runtime.getRuntime().availableProcessors();
        int corePoolSize = Math.max(MIN_CHANNEL_CORE_POOL_SIZE, availableProcessors * 2);
        int maxPoolSize = Math.max(MIN_CHANNEL_MAX_POOL_SIZE, availableProcessors * 4);

        registration.taskExecutor()
                .corePoolSize(corePoolSize)
                .maxPoolSize(maxPoolSize)
                .queueCapacity(CHANNEL_QUEUE_CAPACITY)
                .keepAliveSeconds(CHANNEL_KEEP_ALIVE_SECONDS);
    }
}
