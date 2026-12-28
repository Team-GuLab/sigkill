import type { ReactNode } from "react";
import { Button } from "@/ui/button";

// 빈 데이터 표시
interface EmptyDataProps {
  image?: ReactNode;
  title: string;
  buttonText?: string;
  buttonIcon?: ReactNode;
  onButtonClick?: () => void;
}

export function EmptyData({
  image,
  title,
  buttonText,
  buttonIcon,
  onButtonClick,
}: EmptyDataProps) {
  return (
    <div className="my-auto flex flex-col items-center justify-center gap-5 p-4 text-center [@media(max-height:30rem)]:flex-row [@media(max-height:30rem)]:gap-8 [@media(max-height:30rem)]:py-0">
      {image}
      <div className="flex flex-col items-center gap-5">
        <p className="font-display text-xl break-keep">{title}</p>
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
