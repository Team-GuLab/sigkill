package com.gulab.sigkillserver.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

@ConfigurationProperties(prefix = "app")
public record AppProfileProperties(
        @DefaultValue Security security,
        @DefaultValue WebSocket webSocket,
        @DefaultValue OpenApi openApi
) {
    public record Security(
            @DefaultValue List<String> permitAllPaths,
            @DefaultValue List<String> additionalPermitAllPaths,
            @DefaultValue List<String> corsAllowedOriginPatterns
    ) {
    }

    public record WebSocket(@DefaultValue List<String> allowedOriginPatterns) {
    }

    public record OpenApi(@DefaultValue List<ServerSpec> servers) {
    }

    public record ServerSpec(String url, String description) {
    }
}
