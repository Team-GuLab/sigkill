import { Suspense, useEffect, useState } from "react";
import { RoomCreateModal } from "@/components/room/room-create-modal";
import { Play, Plus } from "lucide-react";
import { Button } from "@/ui/button";
import { ErrorBoundary, type FallbackProps } from "react-error-boundary";
import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { getErrorMessage } from "@/api/http";
import SoundButton from "@/components/common/sound-button";
import Rooms from "@/components/room/rooms";
import ErrorFallback from "@/components/common/error-fallback";
import { RoomsSkeleton } from "@/components/room/rooms-skeleton";
import { useQuickStart } from "@/hooks/room/use-quick-start";
import { useMusic } from "@/hooks/use-music";
import Profile from "@/widgets/profile";

export default function RoomListPage() {
  const [showModal, setShowModal] = useState(false);
  const { mutate: quickStart, isPending: isStarting } = useQuickStart();
  useMusic("LOBBY");
  const { reset } = useQueryErrorResetBoundary();

  useEffect(() => {
    // 방에 들어가면 바로 보이도록 3D를 미리 받아둔다. 실패하면 방에서 다시 시도한다
    import("@/game3d/game-scene").catch(() => undefined);
  }, []);

  const renderErrorFallback = ({
    error,
    resetErrorBoundary,
  }: FallbackProps) => {
    return (
      <ErrorFallback
        title="방 목록을 불러올 수 없습니다"
        description={getErrorMessage(
          error,
          "데이터를 불러오는 중 오류가 발생했습니다.",
        )}
        onButtonClick={resetErrorBoundary}
      />
    );
  };

  return (
    // 세로 화면은 제목 옆에 작은 내 캐릭터를, 넓은 화면은 오른쪽에 큰 내 캐릭터를 둔다
    <div className="wide:max-w-6xl wide:grid-cols-[minmax(0,1fr)_minmax(16rem,24%)] wide:gap-x-10 wide:px-8 mx-auto grid min-h-0 w-full max-w-5xl flex-1 grid-cols-[auto_minmax(0,1fr)_auto] grid-rows-[auto_minmax(0,1fr)_auto] gap-x-3 px-4">
      <h1 className="font-display flex h-18 items-center pt-4 pb-2 text-[1.8125rem]">
        방 목록
      </h1>
      <div className="wide:row-span-2 wide:row-start-1 wide:col-start-2 wide:self-end wide:justify-self-center wide:pt-4 mt-4 max-w-full min-w-0 self-start justify-self-end">
        <Profile />
      </div>
      <SoundButton className="wide:col-start-2 wide:row-start-1 mt-4 justify-self-end" />
      <main className="wide:col-span-1 wide:row-span-2 wide:row-start-2 [container-type:size] col-span-3 -mx-4 flex min-h-0 flex-col overflow-y-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <ErrorBoundary fallbackRender={renderErrorFallback} onReset={reset}>
          <Suspense fallback={<RoomsSkeleton />}>
            <Rooms />
          </Suspense>
        </ErrorBoundary>
      </main>

      <footer className="wide:col-span-1 wide:col-start-2 wide:grid-cols-1 col-span-3 grid grid-cols-2 gap-2 pt-1 pb-5">
        {/* 바로 아래의 빠른 시작 버튼을 가리킨다. 가로로 눕힌 휴대폰에는 자리가 없다 */}
        <p className="bg-card shadow-soft after:bg-card wide:justify-self-center wide:mt-3 relative col-span-full mb-1 justify-self-start rounded-2xl px-4 py-2 text-sm after:absolute after:-bottom-1 after:left-1/2 after:size-3 after:rotate-45 [@media(max-height:25rem)]:hidden">
          혼자서도 할 수 있어요!
        </p>
        <Button
          size="lg"
          className="px-3"
          disabled={isStarting}
          onClick={() => quickStart()}
        >
          <Play className="fill-current" />
          빠른 시작
        </Button>
        <Button
          size="lg"
          variant="secondary"
          className="px-3"
          onClick={() => setShowModal(true)}
        >
          <Plus strokeWidth={2.6} />방 생성
        </Button>
      </footer>

      {showModal && <RoomCreateModal onClose={() => setShowModal(false)} />}
    </div>
  );
}
