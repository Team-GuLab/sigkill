import type { ReactNode } from "react";

/** 경기장 위쪽 카드. 대기방에서 게임으로 넘어가도 같은 자리에 같은 모양으로 남는다 */
export default function ArenaCard({ children }: { children: ReactNode }) {
  return (
    <div className="border-primary pointer-events-auto shrink-0 rounded-lg border bg-white px-3 pt-2 pb-3 text-sm font-medium text-black">
      {children}
    </div>
  );
}
