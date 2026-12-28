import { useState, useTransition } from "react";
import { useRooms } from "@/hooks/room/use-rooms";
import RoomItem from "@/components/room/room-item";
import RoomListPagination from "./room-list-pagination";
import RoomGrid from "./room-grid";
import RoomTray from "./room-tray";
import { EmptyData } from "@/components/common/empty-data";
import { RefreshCwIcon } from "lucide-react";

const PAGE_SIZE = 6;

// 방 목록의 방 다건
export default function Rooms() {
  const [currentPage, setCurrentPage] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [isPageLoading, startTransition] = useTransition();

  const { data, refetch } = useRooms({
    page: currentPage,
    size: PAGE_SIZE,
  });

  const handlePageChange = (page: number) => {
    // 다음 페이지를 받는 동안 스켈레톤으로 바뀌지 않고 지금 목록을 유지한다
    startTransition(() => setCurrentPage(page));
  };

  const handleRefresh = () => {
    setIsSpinning(true);
    refetch();
  };

  const { totalPages, rooms } = data;
  const isEmpty = totalPages === 0 && rooms.length === 0;

  return (
    <div className="flex flex-1 flex-col justify-between gap-2">
      <section
        aria-busy={isPageLoading}
        className="wide:my-auto transition-opacity aria-busy:opacity-50"
      >
        <RoomGrid>
          {rooms.map(room => (
            <RoomItem key={room.roomId} {...room} />
          ))}
        </RoomGrid>
      </section>

      {isEmpty && (
        <EmptyData
          image={
            <RoomTray
              playerCount={0}
              className="wide:w-[min(18rem,133cqh-8rem)] w-[min(18rem,60cqh)]"
            />
          }
          title="방이 없습니다"
          buttonText="새로고침"
          buttonIcon={
            <span
              className={isSpinning ? "animate-[spin_0.6s_linear]" : ""}
              onAnimationEnd={() => setIsSpinning(false)}
            >
              <RefreshCwIcon />
            </span>
          }
          onButtonClick={handleRefresh}
        />
      )}

      {isEmpty && (
        // 바로 아래에 있는 방 생성 버튼을 가리킨다
        <p className="bg-card shadow-soft after:bg-card wide:self-center wide:after:hidden relative mb-3 self-end rounded-2xl px-4 py-2.5 text-sm break-keep after:absolute after:right-1/4 after:-bottom-1 after:size-3 after:rotate-45">
          봇을 추가해 혼자서도 할 수 있어요!
        </p>
      )}

      {totalPages > 1 && (
        <RoomListPagination
          totalPages={totalPages}
          currentPage={currentPage}
          handlePageChange={handlePageChange}
        />
      )}
    </div>
  );
}
