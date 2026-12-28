package com.gulab.sigkillserver.domain.user.model;

import jakarta.validation.constraints.NotNull;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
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
        return random(role, Set.of());
    }

    /**
     * @param usedColors 같은 방에서 이미 쓰는 색. 방 정원보다 색이 많아 늘 남는 색이 있다
     */
    public static Look random(UserRole role, Set<Color> usedColors) {
        ThreadLocalRandom random = ThreadLocalRandom.current();
        List<Color> colors = Arrays.stream(Color.values()).filter(color -> !usedColors.contains(color)).toList();
        Accessory accessory = role == UserRole.BOT
                ? Accessory.ANTENNA
                : Accessory.values()[random.nextInt(Accessory.ANTENNA.ordinal())];
        return new Look(colors.get(random.nextInt(colors.size())), accessory);
    }

    public boolean usesBotAccessory() {
        return accessory == Accessory.ANTENNA;
    }
}
