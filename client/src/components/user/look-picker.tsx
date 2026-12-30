import type { ReactNode } from "react";
import SlimeFace from "@/components/common/slime-face";
import {
  ACCESSORIES,
  type Accessory,
  type Look,
  SLIME_COLORS,
  type SlimeColor,
} from "@/game3d/look";
import { SLIMES } from "@/game3d/palette";
import { cn } from "@/lib/utils";

const COLOR_NAMES: Record<SlimeColor, string> = {
  BLUE: "파랑",
  PINK: "분홍",
  GREEN: "초록",
  PURPLE: "보라",
  ORANGE: "주황",
  YELLOW: "노랑",
  RED: "빨강",
  LIME: "연두",
  SKY: "하늘",
  MAGENTA: "자홍",
  CHOCO: "초코",
  GRAY: "회색",
};

const ACCESSORY_NAMES: Record<Exclude<Accessory, "ANTENNA">, string> = {
  NONE: "없음",
  HERO: "히어로 가면",
  SANTA: "산타",
  NINJA: "닌자",
  WIZARD: "마법사",
  VIKING: "바이킹",
  SHARK: "상어",
  FROG: "개구리",
  PUMPKIN: "호박",
  ASTRONAUT: "우주인",
  UNICORN: "유니콘",
  HEADPHONES: "헤드폰",
  RIBBON: "리본",
  SPROUT: "새싹",
  GLASSES: "안경",
  CAP: "모자",
  PROPELLER: "프로펠러",
};

interface OptionProps {
  group: string;
  label: string;
  isSelected: boolean;
  onSelect: () => void;
  className: string;
  children?: ReactNode;
}

function Option({
  group,
  label,
  isSelected,
  onSelect,
  className,
  children,
}: OptionProps) {
  return (
    <label
      className={cn(
        "has-checked:ring-primary has-focus-visible:outline-primary relative flex cursor-pointer items-center justify-center ring-transparent transition-shadow has-checked:ring-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-4",
        className,
      )}
    >
      <input
        type="radio"
        name={group}
        aria-label={label}
        checked={isSelected}
        onChange={onSelect}
        className="sr-only"
      />
      {children}
    </label>
  );
}

interface LookPickerProps {
  look: Look;
  onChange: (look: Look) => void;
}

/** 캐릭터의 색과 장신구를 고른다 */
export default function LookPicker({ look, onChange }: LookPickerProps) {
  return (
    <div className="flex flex-col gap-4">
      <SlimeFace
        look={look}
        className="mx-auto size-24 [@media(max-height:38rem)]:size-16"
      />
      <fieldset className="grid grid-cols-6 justify-items-center gap-y-3">
        <legend className="sr-only">색</legend>
        {SLIME_COLORS.map(color => (
          <Option
            key={color}
            group="color"
            label={COLOR_NAMES[color]}
            isSelected={look.color === color}
            onSelect={() => onChange({ ...look, color })}
            className="size-9 rounded-full ring-offset-2"
          >
            <span
              className="size-full rounded-full"
              style={{ backgroundColor: SLIMES[color] }}
            />
          </Option>
        ))}
      </fieldset>
      <fieldset className="-mx-2 grid max-h-[clamp(5.5rem,100dvh-33.5rem,17rem)] grid-cols-4 gap-2 overflow-y-auto p-2">
        <legend className="sr-only">장신구</legend>
        {ACCESSORIES.map(accessory => (
          <Option
            key={accessory}
            group="accessory"
            label={ACCESSORY_NAMES[accessory]}
            isSelected={look.accessory === accessory}
            onSelect={() => onChange({ ...look, accessory })}
            className="bg-muted rounded-2xl py-1"
          >
            <SlimeFace look={{ ...look, accessory }} />
          </Option>
        ))}
      </fieldset>
    </div>
  );
}
