import {
  createBrowserRouter,
  Navigate,
  RouterProvider,
  useLocation,
  useNavigate,
  useParams,
} from "react-router";
import { ErrorBoundary, type FallbackProps } from "react-error-boundary";
import RoomListPage from "./pages/room-list-page";
import DefaultLayout from "./layouts/default";
import WithProfileLayout from "./layouts/with-profile";
import WaitingRoom from "./pages/waiting-room";
import EnterPage from "./pages/enter-page";
import GameRoom from "./pages/game-room";
import NotFound from "@/components/common/not-found";
import ErrorFallback from "@/components/common/error-fallback";
import { AppError } from "@/api/axios";
import { useUser } from "@/store/user-store";
import { Toaster } from "@/ui/sonner";
import { ROUTE_PATHS, ROUTE_GENERATORS } from "./paths";
import GameLayout from "./layouts/game";
import WebSocketSessionLayout from "./layouts/web-socket-session";

function WaitingRoomRoute() {
  const navigate = useNavigate();
  const user = useUser();
  const { roomId = "" } = useParams();

  // 주소창의 대기방 주소를 받은 사람도 초대 링크처럼 참가할 수 있게 한다
  if (!user) return <Navigate to={ROUTE_GENERATORS.INVITE(roomId)} replace />;

  const renderError = ({ error }: FallbackProps) => (
    <ErrorFallback
      title="오류가 발생했습니다"
      description={
        error instanceof AppError
          ? error.message
          : "알 수 없는 오류가 발생했습니다."
      }
      buttonText="방 목록으로 이동"
      onButtonClick={() => navigate(ROUTE_PATHS.ROOM_LIST, { replace: true })}
    />
  );

  return (
    <ErrorBoundary fallbackRender={renderError}>
      <WaitingRoom />
    </ErrorBoundary>
  );
}

function GameRoomRoute() {
  const navigate = useNavigate();
  // 에러나 새로고침으로 game-store가 비어도 남아 있는 값
  const roomId: string | undefined = useLocation().state?.roomId;

  const renderError = ({ error }: FallbackProps) => (
    <ErrorFallback
      title="오류가 발생했습니다"
      description={
        error instanceof AppError
          ? error.message
          : "알 수 없는 오류가 발생했습니다."
      }
      buttonText={roomId ? "대기방으로 이동" : "방 목록으로 이동"}
      onButtonClick={() =>
        navigate(
          roomId
            ? ROUTE_GENERATORS.WAITING_ROOM(roomId)
            : ROUTE_PATHS.ROOM_LIST,
          { replace: true },
        )
      }
    />
  );

  return (
    <ErrorBoundary fallbackRender={renderError}>
      <GameRoom />
    </ErrorBoundary>
  );
}

export const router = createBrowserRouter([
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
        element: <WithProfileLayout />,
        children: [
          {
            path: ROUTE_PATHS.ROOM_LIST,
            element: <RoomListPage />,
          },
        ],
      },
    ],
  },
  {
    // WebSocket 세션 포함 레이아웃
    element: <WebSocketSessionLayout />,
    children: [
      {
        element: <DefaultLayout />,
        children: [
          {
            element: <WithProfileLayout />,
            children: [
              {
                path: ROUTE_PATHS.WAITING_ROOM,
                element: <WaitingRoomRoute />,
              },
            ],
          },
        ],
      },
      {
        element: <GameLayout />,
        children: [
          {
            path: ROUTE_PATHS.GAME_ROOM,
            element: <GameRoomRoute />,
          },
        ],
      },
    ],
  },
  {
    path: "*",
    element: <NotFound />,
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
