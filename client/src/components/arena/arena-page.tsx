import type { ReactNode } from "react";

/** 경기장 위에 겹쳐지는 화면. 빈 곳을 누르면 뒤의 경기장이 눌린다 */
export default function ArenaPage({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none flex h-full flex-col gap-2 px-4 pt-6 pb-4">
      {children}
    </div>
  );
}
