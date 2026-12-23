import { Outlet } from "react-router";
import { Toaster } from "@/ui/sonner";

export default function GameLayout() {
  return (
    <>
      <Toaster position="top-center" />
      <div className="h-dvh overflow-hidden bg-linear-to-b from-sky-200 to-slate-50 px-4 pt-6 pb-4">
        <Outlet />
      </div>
    </>
  );
}
