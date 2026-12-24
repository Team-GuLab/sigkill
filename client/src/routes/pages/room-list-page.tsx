import { Suspense, useEffect, useState } from "react";
import { RoomCreateModal } from "@/components/room/room-create-modal";
import { createPortal } from "react-dom";
import { Plus } from "lucide-react";
import { Button } from "@/ui/button";
import { ErrorBoundary, type FallbackProps } from "react-error-boundary";
import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { AppError } from "@/api/axios";
import Rooms from "@/components/room/rooms";
import ErrorFallback from "@/components/common/error-fallback";
import { RoomsSkeleton } from "@/components/room/rooms-skeleton";
import Profile from "@/widgets/profile";

export default function RoomListPage() {
  const [showModal, setShowModal] = useState(false);
  const { reset } = useQueryErrorResetBoundary();

  useEffect(() => {
    // 방에 들어가면 바로 보이도록 3D를 미리 받아둔다. 실패하면 방에서 다시 시도한다
    import("@/game3d/game-scene").catch(() => undefined);
  }, []);

  const handleButtonClick = () => {
    setShowModal(true);
  };

  const renderErrorFallback = ({
    error,
    resetErrorBoundary,
  }: FallbackProps) => {
    const errorMessage =
      error instanceof AppError
        ? error.message
        : "데이터를 불러오는 중 오류가 발생했습니다.";

    return (
      <ErrorFallback
        title="방 목록을 불러올 수 없습니다"
        description={errorMessage}
        onButtonClick={resetErrorBoundary}
      />
    );
  };

  return (
    <div className="wide:px-8 mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col px-4">
      <h1 className="font-display pt-6 pb-2 text-[1.8125rem] leading-tight">
        방 목록
      </h1>
      <main className="scrollbar-hide -mx-4 flex min-h-0 flex-1 flex-col overflow-y-auto px-4">
        <ErrorBoundary fallbackRender={renderErrorFallback} onReset={reset}>
          <Suspense fallback={<RoomsSkeleton />}>
            <Rooms />
          </Suspense>
        </ErrorBoundary>
      </main>

      <footer className="flex items-center justify-between gap-3 pt-2 pb-5">
        <Profile />
        <Button size="lg" onClick={handleButtonClick}>
          <Plus strokeWidth={2.6} />방 생성
        </Button>
      </footer>

      {showModal &&
        createPortal(
          <RoomCreateModal
            open={showModal}
            onOpenChange={() => setShowModal(false)}
          />,
          document.getElementById("modal-root")!,
        )}
    </div>
  );
}
