import type { ReactNode } from "react";
import { Button } from "@/ui/button";

// 빈 데이터 표시
interface EmptyDataProps {
  image?: ReactNode;
  title: string;
  description?: string;
  buttonText?: string;
  buttonIcon?: ReactNode;
  onButtonClick?: () => void;
}

export function EmptyData({
  image,
  title,
  description,
  buttonText,
  buttonIcon,
  onButtonClick,
}: EmptyDataProps) {
  return (
    <div className="wide:flex-row wide:gap-8 my-auto flex flex-col items-center justify-center gap-5 p-4 text-center">
      {image}
      <div className="flex flex-col items-center gap-5">
        <div>
          <p className="font-display text-xl break-keep">{title}</p>
          {description && (
            <p className="text-muted-foreground mt-1.5 text-sm break-keep">
              {description}
            </p>
          )}
        </div>
        {buttonText && onButtonClick && (
          <Button variant="secondary" onClick={onButtonClick}>
            {buttonIcon}
            {buttonText}
          </Button>
        )}
      </div>
    </div>
  );
}
