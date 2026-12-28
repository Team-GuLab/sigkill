import { Navigate, useLocation, useNavigate, useParams } from "react-router";
import { ErrorBoundary, type FallbackProps } from "react-error-boundary";
import { AppError } from "@/api/http";
import ErrorFallback from "@/components/common/error-fallback";
import { useUser } from "@/store/user-store";
import WaitingRoom from "./pages/waiting-room";
import GameRoom from "./pages/game-room";
import { ROUTE_PATHS, ROUTE_GENERATORS } from "./paths";

/** 로그인한 뒤에 쓰는 화면들. 첫 화면이 빨리 뜨도록 한 덩어리로 따로 받는다 */
export { default as RoomListRoute } from "./pages/room-list-page";
export { default as WebSocketSessionLayout } from "./layouts/web-socket-session";
export { default as ArenaLayout } from "./layouts/arena";

export function WaitingRoomRoute() {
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

export function GameRoomRoute() {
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
