package com.gulab.sigkillserver.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.servers.Server;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

@Configuration
@Profile("!prod")
@RequiredArgsConstructor
public class OpenApiConfig {

    private final AppProfileProperties appProfileProperties;

    @Bean
    public OpenAPI customOpenAPI() {
        List<Server> servers = appProfileProperties.openApi().servers().stream()
                .map(serverSpec -> new Server()
                        .url(serverSpec.url())
                        .description(serverSpec.description()))
                .toList();

        return new OpenAPI().servers(servers);
    }
}
