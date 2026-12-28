import { Outlet } from "react-router";
import { ArenaProvider } from "@/app/provider/arena-provider";

/** 대기방과 게임의 공통 부모. 두 화면은 뒤에 깔린 경기장 위에 겹쳐 그려진다 */
export default function ArenaLayout() {
  return (
    <div className="fixed inset-0 isolate overflow-hidden">
      <ArenaProvider>
        <Outlet />
      </ArenaProvider>
    </div>
  );
}
