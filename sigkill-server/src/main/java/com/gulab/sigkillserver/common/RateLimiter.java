package com.gulab.sigkillserver.common;

/**
 * 1분에 정한 횟수까지만 허용한다
 */
public class RateLimiter {

    private static final long WINDOW_MILLIS = 60_000L;

    private final int maxPerMinute;
    private long windowStartedAt;
    private int count;

    public RateLimiter(int maxPerMinute) {
        this.maxPerMinute = maxPerMinute;
    }

    public synchronized boolean tryAcquire() {
        long now = System.currentTimeMillis();
        if (now - windowStartedAt >= WINDOW_MILLIS) {
            windowStartedAt = now;
            count = 0;
        }
        if (count >= maxPerMinute) {
            return false;
        }
        count++;
        return true;
    }
}
