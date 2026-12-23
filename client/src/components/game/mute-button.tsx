import { Volume2, VolumeX } from "lucide-react";
import { enableSound } from "@/lib/sound";
import { useIsMuted, useToggleMuted } from "@/store/sound-store";
import { cn } from "@/lib/utils";

interface MuteButtonProps {
  className?: string;
}

export default function MuteButton({ className }: MuteButtonProps) {
  const isMuted = useIsMuted();
  const toggleMuted = useToggleMuted();
  const Icon = isMuted ? VolumeX : Volume2;

  return (
    <button
      type="button"
      aria-label="효과음"
      aria-pressed={!isMuted}
      className={cn(
        "-m-2 cursor-pointer rounded-md p-2 text-slate-500 hover:text-slate-800",
        className,
      )}
      onClick={() => {
        enableSound();
        toggleMuted();
      }}
    >
      <Icon className="size-4" />
    </button>
  );
}
