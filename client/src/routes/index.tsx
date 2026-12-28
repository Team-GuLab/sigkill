import { createBrowserRouter, RouterProvider } from "react-router";
import DefaultLayout from "./layouts/default";
import EnterPage from "./pages/enter-page";
import NotFound from "@/components/common/not-found";
import ErrorFallback from "@/components/common/error-fallback";
import { Toaster } from "@/ui/sonner";
import { ROUTE_PATHS } from "./paths";

type PlayRoute = keyof typeof import("./play");

const loadPlay = (name: PlayRoute) => async () => ({
  Component: (await import("./play"))[name],
});

export const router = createBrowserRouter([
  {
    // 화면 파일을 받지 못했을 때. 새로 배포해 예전 파일이 사라진 경우 새로고침하면 받아진다
    ErrorBoundary: () => (
      <ErrorFallback
        title="화면을 불러오지 못했습니다"
        description="잠시 후 다시 시도해주세요."
        onButtonClick={() => window.location.reload()}
      />
    ),
    HydrateFallback: () => null,
    children: [
      {
        element: <DefaultLayout />,
        children: [
          {
            path: ROUTE_PATHS.LANDING,
            element: <EnterPage />,
          },
          {
            path: ROUTE_PATHS.INVITE,
            element: <EnterPage />,
          },
          {
            path: ROUTE_PATHS.ROOM_LIST,
            lazy: loadPlay("RoomListRoute"),
          },
        ],
      },
      {
        // WebSocket 세션 포함 레이아웃
        lazy: loadPlay("WebSocketSessionLayout"),
        children: [
          {
            // 대기방에서 게임으로 넘어가도 경기장이 그대로 남도록 함께 둔다
            lazy: loadPlay("ArenaLayout"),
            children: [
              {
                path: ROUTE_PATHS.WAITING_ROOM,
                lazy: loadPlay("WaitingRoomRoute"),
              },
              {
                path: ROUTE_PATHS.GAME_ROOM,
                lazy: loadPlay("GameRoomRoute"),
              },
            ],
          },
        ],
      },
      {
        path: ROUTE_PATHS.ADMIN,
        // 게임하는 사람은 받지 않도록 열 때만 불러온다
        lazy: async () => ({
          Component: (await import("./pages/admin-page")).default,
        }),
      },
      {
        path: "*",
        element: <NotFound />,
      },
    ],
  },
]);

export default function Router() {
  return (
    <>
      <RouterProvider router={router} />
      {/* 화면을 옮기면서 띄운 알림이 사라지지 않게 레이아웃 밖에 둔다 */}
      <Toaster position="top-center" />
    </>
  );
}
