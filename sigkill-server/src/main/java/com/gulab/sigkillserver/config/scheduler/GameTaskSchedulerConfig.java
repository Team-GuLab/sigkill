package com.gulab.sigkillserver.config.scheduler;

import org.springframework.boot.task.ThreadPoolTaskSchedulerBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.TaskScheduler;

@Configuration
public class GameTaskSchedulerConfig {

    @Bean(name = "gameTaskScheduler")
    public TaskScheduler gameTaskScheduler() {
        return new ThreadPoolTaskSchedulerBuilder().poolSize(4).threadNamePrefix("game-task-").build();
    }

    @Bean(name = "botTaskScheduler")
    public TaskScheduler botTaskScheduler() {
        return new ThreadPoolTaskSchedulerBuilder().poolSize(4).threadNamePrefix("bot-task-").build();
    }
}
