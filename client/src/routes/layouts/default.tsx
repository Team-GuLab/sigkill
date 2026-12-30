import { Outlet } from "react-router";

export default function DefaultLayout() {
  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden">
      <Outlet />
    </div>
  );
}
