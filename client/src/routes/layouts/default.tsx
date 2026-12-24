import { Outlet } from "react-router";

export default function DefaultLayout() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Outlet />
    </div>
  );
}
