import { Outlet } from "react-router";

export default function GameLayout() {
  return (
    <div className="h-dvh overflow-hidden bg-linear-to-b from-sky-200 to-slate-50 px-4 pt-6 pb-4">
      <Outlet />
    </div>
  );
}
