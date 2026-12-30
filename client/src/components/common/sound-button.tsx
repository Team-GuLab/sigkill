import { useId, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import Modal from "@/components/common/modal";
import {
  useEffectVolume,
  useMusicVolume,
  useSetEffectVolume,
  useSetMusicVolume,
} from "@/store/sound-store";
import { Button } from "@/ui/button";

interface VolumeSliderProps {
  label: string;
  volume: number;
  onChange: (volume: number) => void;
}

function VolumeSlider({ label, volume, onChange }: VolumeSliderProps) {
  const id = useId();

  return (
    <div className="flex items-center gap-4">
      <label htmlFor={id} className="w-16 shrink-0">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={1}
        step={0.1}
        value={volume}
        onChange={event => onChange(event.target.valueAsNumber)}
        className="accent-primary h-11 min-w-0 flex-1 cursor-pointer"
      />
    </div>
  );
}

/** 누르면 배경음악과 효과음의 크기를 조절하는 창을 연다 */
export default function SoundButton({ className }: { className?: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const musicVolume = useMusicVolume();
  const effectVolume = useEffectVolume();
  const setMusicVolume = useSetMusicVolume();
  const setEffectVolume = useSetEffectVolume();
  const Icon = musicVolume + effectVolume === 0 ? VolumeX : Volume2;

  return (
    <>
      <Button
        variant="secondary"
        size="icon"
        aria-label="소리 설정"
        className={className}
        onClick={() => setIsOpen(true)}
      >
        <Icon />
      </Button>
      {isOpen && (
        <Modal title="소리 설정" onClose={() => setIsOpen(false)}>
          <div className="flex flex-col gap-1">
            <VolumeSlider
              label="배경음악"
              volume={musicVolume}
              onChange={setMusicVolume}
            />
            <VolumeSlider
              label="효과음"
              volume={effectVolume}
              onChange={setEffectVolume}
            />
          </div>
        </Modal>
      )}
    </>
  );
}
