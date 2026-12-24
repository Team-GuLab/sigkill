import { Volume2, VolumeX } from "lucide-react";
import { enableSound } from "@/lib/sound";
import { useIsMuted, useToggleMuted } from "@/store/sound-store";
import { Button } from "@/ui/button";

interface MuteButtonProps {
  className?: string;
}

export default function MuteButton({ className }: MuteButtonProps) {
  const isMuted = useIsMuted();
  const toggleMuted = useToggleMuted();
  const Icon = isMuted ? VolumeX : Volume2;

  return (
    <Button
      type="button"
      variant="secondary"
      size="icon"
      aria-label="효과음"
      aria-pressed={!isMuted}
      className={className}
      onClick={() => {
        enableSound();
        toggleMuted();
      }}
    >
      <Icon />
    </Button>
  );
}
