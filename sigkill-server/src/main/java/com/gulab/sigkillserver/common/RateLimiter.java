package com.gulab.sigkillserver.common;

import java.time.Duration;

/**
 * 정한 시간마다 정한 횟수까지만 허용한다
 */
public class RateLimiter {

    private final int maxCount;
    private final long windowMillis;
    private long windowStartedAt;
    private int count;

    public RateLimiter(int maxCount, Duration window) {
        this.maxCount = maxCount;
        this.windowMillis = window.toMillis();
    }

    public synchronized boolean tryAcquire() {
        long now = System.currentTimeMillis();
        if (now - windowStartedAt >= windowMillis) {
            windowStartedAt = now;
            count = 0;
        }
        if (count >= maxCount) {
            return false;
        }
        count++;
        return true;
    }
}
