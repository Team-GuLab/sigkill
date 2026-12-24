import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ArenaPageProps {
  className?: string;
  children: ReactNode;
}

/** 경기장 위에 겹쳐지는 화면. 빈 곳을 누르면 뒤의 경기장이 눌린다 */
export default function ArenaPage({ className, children }: ArenaPageProps) {
  return (
    <div
      className={cn(
        "pointer-events-none flex h-full flex-col gap-2 px-4 pt-4 pb-5",
        className,
      )}
    >
      {children}
    </div>
  );
}
