package com.gulab.sigkillserver.domain.user.model;

import jakarta.validation.constraints.NotNull;
import java.util.concurrent.ThreadLocalRandom;

/**
 * 캐릭터 외형. 모든 화면에서 같은 모습으로 보이도록 서버가 정해 이름과 함께 전달한다
 */
public record Look(@NotNull Color color, @NotNull Accessory accessory) {

    public enum Color {
        BLUE, PINK, GREEN, PURPLE, ORANGE, YELLOW, RED, LIME, SKY, MAGENTA, CHOCO, GRAY
    }

    public enum Accessory {
        NONE, HERO, SANTA, NINJA, WIZARD, VIKING, SHARK, FROG, PUMPKIN, ASTRONAUT, UNICORN,
        HEADPHONES, RIBBON, SPROUT, GLASSES, CAP, PROPELLER,
        /** 봇 전용. 사람은 쓸 수 없다 */
        ANTENNA
    }

    /**
     * 사람은 봇 전용이 아닌 장신구 중 하나를, 봇은 안테나를 단다
     */
    public static Look random(UserRole role) {
        ThreadLocalRandom random = ThreadLocalRandom.current();
        Color color = Color.values()[random.nextInt(Color.values().length)];
        Accessory accessory = role == UserRole.BOT
                ? Accessory.ANTENNA
                : Accessory.values()[random.nextInt(Accessory.ANTENNA.ordinal())];
        return new Look(color, accessory);
    }

    public boolean usesBotAccessory() {
        return accessory == Accessory.ANTENNA;
    }
}
