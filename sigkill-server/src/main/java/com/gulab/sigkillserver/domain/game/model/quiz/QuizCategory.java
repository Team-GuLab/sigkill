package com.gulab.sigkillserver.domain.game.model.quiz;

import java.util.Collections;
import java.util.EnumSet;
import java.util.Set;

/**
 * 퀴즈 분야
 */
public enum QuizCategory {
    /** 운영체제 */
    OPERATING_SYSTEM,
    /** 자료구조와 알고리즘 */
    DATA_STRUCTURE,
    /** 컴퓨터 구조와 하드웨어 */
    ARCHITECTURE,
    DATABASE,
    NETWORK,
    SECURITY,
    WEB,
    /** 프로그래밍 언어와 설계 */
    PROGRAMMING,
    /** 협업, 테스트, 배포와 개발 도구 */
    DEV_PRACTICE,
    AI,
    /** 테스트 방에서만 낸다 */
    TEST;

    /** 실제 게임에 내는 분야 */
    public static final Set<QuizCategory> PLAYABLE =
            Collections.unmodifiableSet(EnumSet.complementOf(EnumSet.of(TEST)));
}
