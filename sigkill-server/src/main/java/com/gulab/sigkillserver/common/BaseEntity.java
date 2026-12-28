package com.gulab.sigkillserver.common;

import java.time.ZonedDateTime;
import lombok.Getter;

@Getter
public abstract class BaseEntity {
    private final ZonedDateTime createdAt = ZonedDateTime.now();
}
