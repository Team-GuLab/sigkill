import SlimeFace from "@/components/common/slime-face";
import { DEFAULT_LOOK } from "@/game3d/look";
import { Button } from "@/ui/button";

// 공용 에러 폴백
interface ErrorFallbackProps {
  title: string;
  description: string;
  buttonText?: string;
  onButtonClick?: () => void;
}

export default function ErrorFallback({
  title,
  description,
  buttonText = "다시 시도",
  onButtonClick,
}: ErrorFallbackProps) {
  return (
    <div className="flex h-full min-h-80 flex-col items-center justify-center gap-5 p-6 text-center">
      <SlimeFace look={DEFAULT_LOOK} isDead className="size-32" />
      <div>
        <p className="font-display text-xl break-keep">{title}</p>
        <p className="text-muted-foreground mt-1.5 text-sm break-keep">
          {description}
        </p>
      </div>
      {onButtonClick && (
        <Button onClick={onButtonClick} variant="secondary">
          {buttonText}
        </Button>
      )}
    </div>
  );
}
